# BE-124: Store the last 10 test runs in `.deployreqs`

- **Status:** done
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-014: Deploy the backend to Render](../../../Epics/EPIC-014-deploy-backend-render.md) §5.3
- **Assigned agent / harness / model:**
- **Depends on:** none
- **Can run in parallel with:** [BE-123-pass-all-tests-in-main](BE-123-pass-all-tests-in-main.md), [BE-126-decide-who-can-push](BE-126-decide-who-can-push.md), [BE-128-add-ready-database-check](../../backend/BE-128-add-ready-database-check.md), [BE-129-hide-api-docs-in-production](../../backend/BE-129-hide-api-docs-in-production.md)
- **Public endpoint?** no (no endpoints)
- **Review size:** ~85 lines, 1 script plus `Makefile` and `.gitignore`, ~8 min

## Goal

A small shell script reads and writes `.deployreqs`: one JSON record per passing test run, newest last, never more than 10.

## Why this ticket exists

The push gate needs proof that a given version of the code was tested. This ticket builds only the store. [BE-125-run-release-check-in-30s](../../backend/BE-125-run-release-check-in-30s.md) writes to it and [BE-127-block-untested-pushes](../../backend/BE-127-block-untested-pushes.md) reads from it.

## Read first

- Root `CLAUDE.md`, "Infra code: shell, not Python".
- **A git *tree* hash** identifies the exact contents of every file in a commit. Two commits with the same files have the same tree, even if their messages differ. That makes it the right key for "was this code tested?". See [Git objects](https://git-scm.com/book/en/v2/Git-Internals-Git-Objects).

## Design

- **Pattern:** one script with three commands. Every read goes through one filter, `VALID_RECORD`, so no command can see a damaged line as proof.
- **Data flow:** `add`: valid records → drop the same tree → append → keep the newest 10 → temporary file → `mv`.

## Packages

None in the project. The script needs `bash` 3.2 or later and `jq`, both part of macOS, and no virtualenv, so a git hook can run it.

## Details

- **Files:** `scripts/release-records.sh` (new), `Makefile` (changed: `deployreqs-list`, `deployreqs-add`), `.gitignore` (changed: `.deployreqs`).
- **A record**, one compact JSON object per line:

| Key | Type |
|---|---|
| `tree` | 40 lowercase hex characters |
| `commit` | 40 lowercase hex characters |
| `testedAt` | UTC, `YYYY-MM-DDTHH:MM:SSZ` |
| `durationSeconds` | number |
| `apiTests` | whole number, above 0 |
| `webTests` | whole number, above 0 |

- **Commands:**
  - `list [file]`: prints every valid record. Blank and damaged lines are skipped. A missing file prints nothing.
  - `get <tree> [file]`: prints the record for that tree. When there is none it prints nothing and **still exits 0**, so a caller must check the output, not only the exit code.
  - `add <tree> <commit> <testedAt> <durationSeconds> <apiTests> <webTests> [file]`: refuses an invalid record, replaces an older record with the same tree, and keeps the newest 10.
- **Default file:** `.deployreqs` in the folder above the script. A copy of the script somewhere else, such as `.git/hooks`, must be given the path.

Example line:

```json
{"tree":"<40 hex>","commit":"<40 hex>","testedAt":"2026-12-28T18:04:11Z","durationSeconds":21.4,"apiTests":628,"webTests":248}
```

## Steps

1. The record filter and `list`.
2. `get` and `add`.
3. The `make` targets and the `.gitignore` line.

## Tests

No pytest file: the script is infra, not part of the app. It was checked by hand in temporary files (see the log). [BUG-004-release-script-gaps](../bugs/BUG-004-release-script-gaps.md) adds `make infra-test`, the home for shell tests, and covers this script there.

## Acceptance criteria

- [x] The store never holds more than 10 records
- [x] A malformed line is never treated as a record
- [x] `.deployreqs` doesn't appear in `git status`
- [x] It runs with macOS's own `bash` and `jq`, without the project's virtualenv

## How to verify by hand

`make deployreqs-list` prints the valid records. `git status --short` doesn't list `.deployreqs`.

## Review guide

1. `VALID_RECORD`: could any damaged line come out as a valid record?
2. `add`: which record is dropped at 11, and is the write atomic?

Should *not* be in the diff: git commands, running tests, anything under `api/`.

## Out of scope

- Running the tests and writing a record → [BE-125-run-release-check-in-30s](../../backend/BE-125-run-release-check-in-30s.md).
- Reading the store in a hook → [BE-127-block-untested-pushes](../../backend/BE-127-block-untested-pushes.md).

## Notes / log

2026-12-27 (first pass, superseded): built `api/scripts/release_records.py`
as a Python module; that was the wrong layer. Reworked below: the store is
infra, not business app, so it is `scripts/release-records.sh` (bash + jq,
no virtualenv), reached through `make deployreqs-list` and
`make deployreqs-add tree=… commit=… seconds=… api=… web=…`. The Python
files and their tests are removed. Contract unchanged: same-tree replace,
newest 10, malformed lines never count, atomic temp-file + mv write.

2026-12-27: ticket text rewritten to describe the merged script (PR #105).
Checked again on `main` with temporary files: 12 adds leave 10 records, the
same tree is replaced, damaged lines are skipped, and a bad hash or a zero
count is refused. Two gaps found → [BUG-004-release-script-gaps](../bugs/BUG-004-release-script-gaps.md).
- 2026-12-27: Reviewed in the sweep up to 3c810e7 (PRs #104, #105, #108, #109).
