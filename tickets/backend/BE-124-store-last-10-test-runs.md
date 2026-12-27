# BE-124: Store the last 10 test runs in `.deployreqs`

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-014: Deploy the backend to Render](../../Epics/EPIC-014-deploy-backend-render.md) §5.3
- **Assigned agent / harness / model:**
- **Depends on:** none
- **Can run in parallel with:** [BE-123-pass-all-tests-in-main](BE-123-pass-all-tests-in-main.md), [BE-126-decide-who-can-push](BE-126-decide-who-can-push.md), [BE-128-add-ready-database-check](BE-128-add-ready-database-check.md), [BE-129-hide-api-docs-in-production](BE-129-hide-api-docs-in-production.md)
- **Public endpoint?** no (no endpoints)
- **Review size:** ~70 lines, 2 files plus tests, ~8 min

## Goal

A small module reads and writes `.deployreqs`: one JSON record per passing test run, newest last, never more than 10.

## Why this ticket exists

The push gate needs proof that a given version of the code was tested. This ticket builds only the store. [BE-125-run-release-check-in-30s](BE-125-run-release-check-in-30s.md) writes to it and [BE-127-block-untested-pushes](BE-127-block-untested-pushes.md) reads from it.

## Read first

- `api/scripts/clerk_jwks.py`: the house shape for a script, a pure core with a thin edge.
- **A git *tree* hash** identifies the exact contents of every file in a commit. Two commits with the same files have the same tree, even if their messages differ. That makes it the right key for "was this code tested?". See [Git objects](https://git-scm.com/book/en/v2/Git-Internals-Git-Objects).

## Design

- **Pattern:** functional core, imperative shell. Parsing, adding and finding are pure functions over text and tuples. Two small functions touch the disk.
- **Data flow:** file text → `parse_records` → `add_record` → `format_records` → file text.

## Packages

None new. Standard library only, because the git hook runs this file with the system `python3`, outside the project's environment.

## Details

- **Files:**
  - `api/scripts/release_records.py` (new)
  - `.gitignore` (changed): add `.deployreqs`
  - `api/tests/test_release_records.py` (new)
- **Python version:** the file must run on **Python 3.9** (macOS's `/usr/bin/python3`). Start with `from __future__ import annotations`; no `match` and no `dataclass(slots=True)`.
- **Data:** `RunRecord`, a frozen dataclass. JSON keys are camelCase.

| Field | JSON key | Type |
|---|---|---|
| `tree` | `tree` | 40 lowercase hex characters |
| `commit` | `commit` | 40 lowercase hex characters |
| `tested_at` | `testedAt` | UTC, `YYYY-MM-DDTHH:MM:SSZ` |
| `duration_seconds` | `durationSeconds` | number, one decimal |
| `api_tests` | `apiTests` | int, above 0 |
| `web_tests` | `webTests` | int, above 0 |

- **Functions:**
  - `MAX_RECORDS = 10`
  - `parse_records(text: str) -> tuple[RunRecord, ...]` (pure). Skips blank and malformed lines: a damaged line must never count as proof.
  - `format_records(records) -> str` (pure). One compact JSON object per line, ending in a newline.
  - `add_record(records, new) -> tuple[RunRecord, ...]` (pure). Drops an older record with the same `tree`, appends the new one, keeps the newest 10.
  - `find_by_tree(records, tree: str) -> RunRecord | None` (pure).
  - `load_records(path: Path)`: returns `()` when the file doesn't exist.
  - `save_records(path: Path, records)`: writes a temporary file beside it, then `os.replace`, so an interrupted write can't leave half a file.

Example line:

```json
{"tree":"<40 hex>","commit":"<40 hex>","testedAt":"2026-12-28T18:04:11Z","durationSeconds":21.4,"apiTests":628,"webTests":248}
```

## Steps

1. `RunRecord`, `parse_records` and `format_records`, with tests.
2. `add_record` and `find_by_tree`, with tests.
3. `load_records`, `save_records` and the `.gitignore` line.

## Tests

- `test_round_trip`: format then parse returns the same records.
- `test_malformed_lines_are_skipped`: broken JSON, a missing field, a short hash and a zero count each give no record.
- `test_eleventh_record_drops_the_oldest`
- `test_same_tree_replaces_the_older_record`
- `test_find_by_tree_returns_none_when_absent`
- `test_missing_file_loads_as_empty`

## Acceptance criteria

- [ ] The store never holds more than 10 records
- [ ] A malformed line is never treated as a record
- [ ] `.deployreqs` doesn't appear in `git status`
- [ ] `/usr/bin/python3 api/scripts/release_records.py` exits without an error (Python 3.9 can load it)
- [ ] Tests pass (`make api-test`)

## How to verify by hand

`touch .deployreqs && git status --short` lists nothing new. Then `rm .deployreqs`.

## Review guide

1. `parse_records`: could any damaged line come out as a valid record?
2. `add_record`: which record is dropped at 11?
3. `save_records`: is the write atomic?

Should *not* be in the diff: git commands, running tests, a `make` target.

## Out of scope

- Running the tests and writing a record → [BE-125-run-release-check-in-30s](BE-125-run-release-check-in-30s.md).
- Reading the store in a hook → [BE-127-block-untested-pushes](BE-127-block-untested-pushes.md).

## Notes / log

2026-12-27 (first pass, superseded): built `api/scripts/release_records.py`
as a Python module; that was the wrong layer. Reworked below: the store is
infra, not business app, so it is `scripts/release-records.sh` (bash + jq,
no virtualenv), reached through `make deployreqs-list` and
`make deployreqs-add tree=… commit=… seconds=… api=… web=…`. The Python
files and their tests are removed. Contract unchanged: same-tree replace,
newest 10, malformed lines never count, atomic temp-file + mv write.
