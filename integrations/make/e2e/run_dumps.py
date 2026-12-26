"""Send the made-up dumps in cases.json to parse_dump and check each answer.

Run from api/:  uv run python ../integrations/make/e2e/run_dumps.py
"""

import json
import os
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "api"))

from app.inbox.schemas import ParseDumpResult  # noqa: E402


def send(url: str, key: str, payload: dict) -> tuple[int, bytes]:
    request = urllib.request.Request(
        url,
        data=json.dumps(payload).encode(),
        headers={
            "x-make-apikey": key,
            "content-type": "application/json",
            "user-agent": "parse-dump-e2e",
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=25) as response:
            return response.status, response.read()
    except urllib.error.HTTPError as error:
        return error.code, b""
    except OSError:
        return 0, b""  # no details: they can contain the webhook address


def mismatches(expected: list, actual: list) -> list[str]:
    if len(expected) != len(actual):
        return [f"expected {len(expected)} items, got {len(actual)}"]
    return [
        f"item {number} {field}: expected {want!r}, got {got.get(field)!r}"
        for number, (wanted, got) in enumerate(zip(expected, actual), 1)
        for field, want in wanted.items()
        if not (got.get(field) in want if isinstance(want, list) else got.get(field) == want)
    ]


def check(status: int, body: bytes, expected: list) -> tuple[bool, list[str]]:
    """Return (passes the API schema, problems)."""
    if status != 200:
        return False, [f"HTTP {status}"]
    try:
        result = ParseDumpResult.model_validate_json(body)
    except ValueError as error:
        return False, [f"invalid: {error}"]
    return True, mismatches(expected, result.model_dump(mode="json", by_alias=True)["items"])


def main() -> int:
    url, key = os.environ.get("MAKE_PARSE_DUMP_URL"), os.environ.get("MAKE_WEBHOOK_KEY")
    if not url or not key:
        print("Set MAKE_PARSE_DUMP_URL and MAKE_WEBHOOK_KEY.")
        return 2
    data = json.loads(Path(__file__).with_name("cases.json").read_text())
    outcomes = []
    for number, case in enumerate(data["cases"], 1):
        payload = {
            "rawText": case["rawText"],
            "today": data["today"],
            "timezone": "America/Mexico_City",
            "languages": ["es", "en"],
        }
        started = time.monotonic()
        status, body = send(url, key, payload)
        seconds = time.monotonic() - started
        valid, problems = check(status, body, case["items"])
        outcomes.append((valid, not problems, seconds))
        print(f"{number:>2} {'ok  ' if not problems else 'FAIL'} {seconds:4.1f}s  {case['rawText']!r}")
        for problem in problems:
            print(f"      {problem}")
    total = len(outcomes)
    print(
        f"\nvalid {sum(v for v, _, _ in outcomes)}/{total}, "
        f"as expected {sum(m for _, m, _ in outcomes)}/{total}, "
        f"slowest {max(s for *_, s in outcomes):.1f}s"
    )
    return 0 if all(m for _, m, _ in outcomes) else 1


if __name__ == "__main__":
    sys.exit(main())
