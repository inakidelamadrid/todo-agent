"""Release check (BE-125): every suite in 30 seconds, then a proof record.

``make release-check`` runs this. It runs ``make api-test``, ``make
web-test`` and ``make web-build`` in order, each with the time left from a
shared 30-second budget, and only if all pass writes a record to
``.deployreqs`` through ``scripts/release-records.sh`` (BE-124). The record
is the only way to prove a version was tested; BE-127's push gate reads it.

Functional core, imperative shell: the parsers and the pass decision are
pure functions over each suite's output; process running and the record
write are at the edge.

The steps run with ``POSTGRES_DB=todo_agent_release`` so a builder's test
run and this run never delete each other's databases (conftest names them
``<POSTGRES_DB>_test_<worker>``).
"""

from __future__ import annotations

import os
import re
import shlex
import signal
import subprocess
import time
from dataclasses import dataclass
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
RECORDS_SCRIPT = REPO_ROOT / "scripts" / "release-records.sh"
LIMIT_SECONDS = 30.0
RELEASE_DB = "todo_agent_release"
TAIL_LINES = 40

STEPS: tuple[tuple[str, str, str | None], ...] = (
    ("api-test", "make api-test", "pytest"),
    ("web-test", "make web-test", "vitest"),
    ("web-build", "make web-build", None),
)


@dataclass(frozen=True)
class SuiteResult:
    passed: int
    not_passed: int


_PYTEST_SUMMARY = re.compile(r"=+\s*(.*?)\s*in\s+([\d.]+)s\s*=+\s*$")
_PYTEST_COUNTS = re.compile(r"(\d+)\s+(passed|failed|error|errors|skipped)")
_VITEST_TESTS = re.compile(r"^\s*Tests\s+(.+?)\s*$", re.MULTILINE)
_VITEST_COUNTS = re.compile(r"(\d+)\s+(passed|failed|skipped|todo)")


def parse_pytest(output: str) -> SuiteResult | None:
    """The last pytest summary line, e.g. ``628 passed in 15.20s``."""
    for line in reversed(output.splitlines()):
        match = _PYTEST_SUMMARY.search(line)
        if match is None:
            continue
        counts = {kind: int(n) for n, kind in _PYTEST_COUNTS.findall(match[1])}
        if "passed" not in counts:
            continue
        return SuiteResult(
            passed=counts["passed"],
            not_passed=sum(counts.get(k, 0) for k in ("failed", "error", "errors", "skipped")),
        )
    return None


def parse_vitest(output: str) -> SuiteResult | None:
    """The ``Tests  248 passed (248)`` line, not ``Test Files``."""
    lines = _VITEST_TESTS.findall(output)
    if not lines:
        return None
    counts = {kind: int(n) for n, kind in _VITEST_COUNTS.findall(lines[-1])}
    if "passed" not in counts:
        return None
    return SuiteResult(
        passed=counts["passed"],
        not_passed=sum(counts.get(k, 0) for k in ("failed", "skipped", "todo")),
    )


def is_clean_pass(result: SuiteResult | None) -> bool:
    """Skipped or failed tests, or no summary at all, are not a pass."""
    return result is not None and result.passed > 0 and result.not_passed == 0


# --- Imperative shell ------------------------------------------------------


def _git(*args: str) -> str:
    return subprocess.run(
        ("git", *args), cwd=REPO_ROOT, capture_output=True, text=True, check=True
    ).stdout.strip()


def _start_time() -> float:
    return time.monotonic()


def _run_step(command: str, timeout: float) -> tuple[int, str, float]:
    """Run one step in its own process group; on timeout kill the group, so
    no pytest worker or npm child keeps running."""
    before = time.monotonic()
    process = subprocess.Popen(
        shlex.split(command),
        cwd=REPO_ROOT,
        env={**os.environ, "POSTGRES_DB": RELEASE_DB, "NO_COLOR": "1"},
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        start_new_session=True,
    )
    try:
        output, _ = process.communicate(timeout=timeout)
        code = process.returncode
    except subprocess.TimeoutExpired:
        os.killpg(process.pid, signal.SIGKILL)
        output, _ = process.communicate()
        code = -signal.SIGKILL
    return code, output or "", time.monotonic() - before


def _tail(text: str) -> str:
    return "\n".join(text.splitlines()[-TAIL_LINES:])


def _npm_ci_needed() -> bool:
    lock = REPO_ROOT / "web" / "package-lock.json"
    installed = REPO_ROOT / "web" / "node_modules" / ".package-lock.json"
    return not installed.exists() or installed.stat().st_mtime < lock.stat().st_mtime


def _record_pass(tree: str, head: str, api_count: int, web_count: int, total: float) -> None:
    """The one write at the edge, through BE-124's shell store."""
    subprocess.run(
        (
            str(RECORDS_SCRIPT), "add", tree, head,
            time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            f"{total:.1f}", str(api_count), str(web_count),
        ),
        cwd=REPO_ROOT,
        check=True,
        capture_output=True,
        text=True,
    )


def main() -> int:
    start = _start_time()
    head = _git("rev-parse", "HEAD")
    if _git("status", "--porcelain"):
        print("✗ Working tree is dirty: commit or stash first.")
        return 1
    if _npm_ci_needed():
        print("✗ web/node_modules is missing or stale — run: cd web && npm ci")
        return 1

    totals: dict[str, int] = {}
    for name, command, parser_name in STEPS:
        remaining = LIMIT_SECONDS - (_start_time() - start)
        if remaining <= 0:
            print(f"✗ {name}: the 30 s budget is already spent.")
            return 1
        code, output, elapsed = _run_step(command, remaining)
        print(f"{name}: {elapsed:.1f}s")
        if code != 0:
            print(f"✗ {name} failed (exit {code}):\n{_tail(output)}")
            return 1
        if parser_name is not None:
            parsed = (parse_pytest if parser_name == "pytest" else parse_vitest)(output)
            if not is_clean_pass(parsed):
                print(f"✗ {name}: not a clean pass.\n{_tail(output)}")
                return 1
            if parser_name == "pytest":
                totals["api"] = parsed.passed
            else:
                totals["web"] = parsed.passed
        if _start_time() - start > LIMIT_SECONDS:
            print(f"✗ {name}: finished after the 30 s budget.")
            return 1

    # Nothing may have changed while the suites ran: the proof is for this
    # exact tree, not for a commit that landed mid-run.
    if _git("status", "--porcelain") or _git("rev-parse", "HEAD") != head:
        print("✗ Tree or HEAD changed during the run — no record written.")
        return 1

    tree = _git("rev-parse", "HEAD^{tree}")
    total = _start_time() - start
    _record_pass(tree, head, totals["api"], totals["web"], total)
    print(f"✓ Recorded {head[:7]}: {totals['api']} API tests, {totals['web']} web tests, {total:.1f} s")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
