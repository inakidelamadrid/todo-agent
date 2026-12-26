# BE-120: Test that the blueprint matches the prompt and schema

- **Status:** done
- **Priority:** (for Nacho to set; see [../README.md](../../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-003: Brain-dump inbox + "What now?"](../../../Epics/EPIC-003-brain-dump-inbox-what-now.md) §5.2 · Milestone M8 ([outline](../../../outlines/Phase_1_outline_EPIC-003.md))
- **Assigned agent / harness / model:**
- **Depends on:** none (BE-112's blueprint is merged)
- **Can run in parallel with:** BE-112, BE-118, BE-119
- **Public endpoint?** no (no new endpoint)
- **Review size:** ~30 lines, 2 files, ~8 min

## Goal

The test suite fails when `blueprints/parse_dump.json` holds a different prompt or schema from the files in the repository.

## Why this ticket exists

The exported scenario contains its own copy of `prompts/parse_dump.md` and `schemas/parse_dump.model.schema.json`, pasted by hand in make.com. If someone changes a file and forgets to paste and export again, the repository describes a scenario that isn't the one running. The README asks for this step, but nothing checks it. They match today (review `47302e2`, finding 4).

## Read first

- `integrations/make/README.md`, "`parse_dump` scenario".
- `api/tests/test_make_schemas.py`: this test goes next to `test_no_blueprint_contains_secrets`.
- `integrations/make/blueprints/parse_dump.json`: the module `anthropic-claude:makeAnApiCall`, field `mapper.body`.

## Design

- **Pattern:** a pure helper reads the Claude request out of a blueprint; the tests compare it with the files.

## Packages

None new.

## Details

**Files**

- `api/tests/test_make_schemas.py` (changed).
- `integrations/make/README.md` (changed): one line saying the test exists and what to do when it fails.

**How to read the request**

- Find the one module in `flow` whose `module` is `anthropic-claude:makeAnApiCall`. Look it up by name, not by position or `id`: both can change in make.com.
- `mapper.body` is JSON text with a make.com expression, `{{7.json}}`, where the user message goes. Replace it with `""` before `json.loads`. Match `{{<number>.json}}`, since the number is a module id.
- `system` must equal the prompt file exactly. `output_config.format.schema` must equal the parsed schema file.
- On a mismatch, the message says which file differs and what to do: paste it into make.com, then export the blueprint again.

## Steps

1. The helper.
2. The tests.
3. The README line.

## Tests

- `test_blueprint_prompt_matches_file`
- `test_blueprint_schema_matches_file`
- `test_changed_prompt_or_schema_is_detected`: change a copy of the blueprint in memory and check that the comparison fails.

## Acceptance criteria

- [x] Changing `prompts/parse_dump.md` without a new export fails the suite
- [x] Changing `parse_dump.model.schema.json` without a new export fails the suite
- [x] The failure message names the file and the fix
- [x] The tests make no network calls
- [x] Tests pass (`make api-test`)

## How to verify by hand

Add a word to `integrations/make/prompts/parse_dump.md`, run the command, see it fail, then undo the change.

```bash
cd api && uv run pytest tests/test_make_schemas.py -v
```

## Review guide

1. The module is found by name.
2. The comparison is exact, with no trimming.

Things that should *not* be in the diff: changes to the blueprint, the prompt or the schemas.

## Out of scope

- Checking that the scenario running in make.com equals the committed blueprint: that needs make.com's API and a key.
- Exporting or updating the scenario automatically.

## Notes / log

The agent adds progress notes, decisions and open questions here.

- 2026-12-25: written by Signal in review `47302e2`, at Nacho's request. After this merges, a change to `ParseDumpResult` also needs a new export from make.com before the suite passes.
- 2026-12-25: merged in PR #74. Reviewed by Signal in sweep `ade4bb0`: changing either file in a scratch copy fails the matching test, and the message names the file and the fix.
