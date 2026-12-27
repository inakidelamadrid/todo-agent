"""Tests for the release check (BE-125).

Parsers use real sample output. Runner tests use fake commands and a
temporary git repository: the suite must never run itself.
"""

import subprocess
import time

from scripts import release_check as rc

# --- Parsers (pure) --------------------------------------------------------

PYTEST_OK = """============================= test session starts ==============================
collected 628 items
........................................................................
============================== 628 passed in 12.70s =============================
"""


def test_parse_pytest_all_passed():
    result = rc.parse_pytest(PYTEST_OK)
    assert result == rc.SuiteResult(passed=628, not_passed=0)
    assert rc.is_clean_pass(result)


def test_parse_pytest_counts_errors_and_skips():
    for output in (
        "======== 1 failed, 2 skipped, 3 passed in 1.20s ========",
        "======== 2 errors, 3 passed in 1.20s ========",
        "======== 3 skipped, 3 passed in 1.20s ========",
    ):
        result = rc.parse_pytest(output)
        assert result is not None
        assert result.passed == 3
        assert not rc.is_clean_pass(result)


def test_parse_vitest_reads_tests_not_files():
    output = (
        " Test Files  41 passed (41)\n"
        "      Tests  248 passed (248)\n"
        "   Start at  16:46:19\n"
    )
    assert rc.parse_vitest(output) == rc.SuiteResult(passed=248, not_passed=0)

    failed = output.replace("Tests  248 passed (248)", "Tests  1 failed | 247 passed (248)")
    result = rc.parse_vitest(failed)
    assert result is not None
    assert result.passed == 247
    assert not rc.is_clean_pass(result)


def test_no_summary_is_not_a_pass():
    assert not rc.is_clean_pass(None)
    assert not rc.is_clean_pass(rc.SuiteResult(passed=0, not_passed=0))
    assert rc.parse_pytest("no summary here") is None
    assert rc.parse_vitest(" Test Files  41 passed (41)\n") is None


# --- Runner (fake commands) ------------------------------------------------


def test_step_over_the_limit_is_stopped():
    # A step that ignores the timeout dies with its process group; no
    # child keeps running after the limit.
    before = time.monotonic()
    code, _output, elapsed = rc._run_step("sleep 5", timeout=0.3)
    assert code != 0
    assert elapsed < 2.0
    assert time.monotonic() - before < 2.0
    listing = subprocess.run(
        ["ps", "-axo", "pid,command"], capture_output=True, text=True, check=True
    ).stdout
    survivors = [
        line for line in listing.splitlines()
        if "sleep 5" in line and "ps -axo" not in line
    ]
    assert survivors == []


def _scratch_repo(tmp_path) -> str:
    repo = tmp_path / "repo"
    repo.mkdir()
    subprocess.run(["git", "init", "-q", str(repo)], check=True)
    (repo / "tracked.txt").write_text("hello\n")
    subprocess.run(["git", "-C", str(repo), "add", "tracked.txt"], check=True)
    subprocess.run(
        ["git", "-C", str(repo), "-c", "user.email=t@t", "-c", "user.name=t",
         "commit", "-qm", "init"],
        check=True,
    )
    return str(repo)


def test_dirty_tree_refuses(tmp_path, monkeypatch):
    from pathlib import Path

    repo = _scratch_repo(tmp_path)
    monkeypatch.setattr(rc, "REPO_ROOT", Path(repo))
    monkeypatch.setattr(rc, "_npm_ci_needed", lambda: False)
    steps_called = []
    monkeypatch.setattr(rc, "_run_step", lambda *a: steps_called.append(1) or (0, "", 0.0))

    # A tracked-file edit refuses before any step runs.
    (Path(repo) / "tracked.txt").write_text("changed\n")
    assert rc.main() == 1
    assert steps_called == []

    # An untracked file refuses too.
    subprocess.run(["git", "-C", repo, "checkout", "--", "tracked.txt"], check=True)
    (Path(repo) / "untracked.txt").write_text("new\n")
    assert rc.main() == 1
    assert steps_called == []


def test_failed_step_writes_no_record(tmp_path, monkeypatch):
    from pathlib import Path

    repo = _scratch_repo(tmp_path)
    monkeypatch.setattr(rc, "REPO_ROOT", Path(repo))
    monkeypatch.setattr(rc, "_npm_ci_needed", lambda: False)

    calls = []

    def fake_run_step(command, timeout):
        calls.append(command)
        if "api-test" in command:
            return 0, "====== 628 passed in 1.00s ======", 0.5
        return 1, "Tests  1 failed | 247 passed (248)", 0.2

    monkeypatch.setattr(rc, "_run_step", fake_run_step)
    # Any attempt to run the records script would raise here.
    monkeypatch.setattr(rc, "_record_pass", lambda *a: (_ for _ in ()).throw(
        AssertionError("record must not be written when a step fails")))
    assert rc.main() == 1
    assert calls == ["make api-test", "make web-test"]
