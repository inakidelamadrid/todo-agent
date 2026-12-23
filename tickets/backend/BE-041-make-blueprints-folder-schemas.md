# BE-041: integrations/make: exported schemas and blueprint folder

- **Status:** blocked (Make run book not complete)
- **Workspace:** backend
- **Epic:** [EPIC-008: Telegram integration](../../Epics/EPIC-008-telegram-integration.md) §5.4 · [EPIC-003: Brain-dump inbox + "What now?"](../../Epics/EPIC-003-brain-dump-inbox-what-now.md) §5.2
- **Assigned agent / harness / model:**
- **Depends on:** none (BE-090 is merged)
- **Can run in parallel with:** BE-038
- **Public endpoint?** no
- **Review size:** ~120 lines + README, 6 files, ~12 min

> **⛔ Do not start this ticket until the run book is complete.**
> The [Make run book](https://docs.google.com/document/d/1Cz1HYFp9CR3d-_2G2cZE1G6QpDTNHF5aK0SGBGfb-lU/edit) is the "Run book" section of the plan. Every item must be checked, and its last line must read `Run book status: COMPLETE`.
> Only Nacho checks items off or changes that line. If you can't open the run book, or can't see the boxes, treat it as unchecked: stop and ask Nacho. The full rule is in the root `CLAUDE.md`, "Make gate".

## Goal

The repository holds the JSON Schemas for the dump parser, in the form the API checks and in the form Claude accepts, and a place, with instructions, for exported Make scenarios.

## Why this ticket exists

The contract with Make has two sides. The API side is tested Python; the Make side is a visual scenario that lives outside the repo unless it is exported. Generated schema files give the scenario something exact to target, and a test keeps them in step with the Pydantic models.

A second file is needed because Claude's structured outputs reject parts of what Pydantic generates.

## Read first

- `api/app/inbox/schemas.py`: `ParseDumpResult`.
- https://platform.claude.com/docs/en/build-with-claude/structured-outputs/schema-rules

## Design

- **Pattern:** Generated artefact guarded by a test (the test fails when the committed file is stale). `to_claude_schema` is a pure function.
- **Data flow:** `ParseDumpResult` → `parse_dump.response.schema.json` → `to_claude_schema` → `parse_dump.model.schema.json`.

## Packages

None new.

## Details

**Files**

- `api/app/make/__init__.py` (new, empty, unless BE-038 added it), `api/app/make/model_schema.py` (new): `to_claude_schema`.
- `api/scripts/export_make_schemas.py` (new) and a `make-schemas` target in the `Makefile`.
- `integrations/make/README.md` (new), `integrations/make/schemas/` (generated), `integrations/make/blueprints/.gitkeep`, `integrations/make/prompts/.gitkeep`.
- `api/tests/test_make_schemas.py` (new).

**`to_claude_schema(schema: dict) -> dict`** returns a new schema and never changes its input:

| Pydantic writes | Claude needs |
|---|---|
| `oneOf` with `discriminator` | `anyOf`, no `discriminator` |
| `minimum`, `maximum` | removed (a 400 otherwise) |
| `minLength`, `maxLength` | removed (not enforced) |
| the root object without `additionalProperties` | `"additionalProperties": false` on every object |
| fields with a default left out of `required` | every property in `required`, so `type` is always present |

The API still enforces every removed rule when it validates the answer. The prompt (BE-112) states the limits in words.

**README contents**

- The contract: request body, the `x-make-apikey` header, the JSON response, and `502` for any failure inside the scenario.
- Make never writes to the API's database; it only answers the request.
- How to export a blueprint to `blueprints/<name>.json`, and the rule: **no keys and no webhook addresses in the file**.
- A link to the run book for account setup.

## Steps

1. `to_claude_schema` with tests.
2. The export script and make target; generate and commit the two files.
3. The staleness and secrets tests.
4. The README.

## Tests

- `test_committed_schemas_match_models`: regenerate in memory and compare with the files.
- `test_model_schema_has_no_unsupported_keywords`: walks the result for `oneOf`, `discriminator`, `minimum`, `maximum`.
- `test_every_object_forbids_extra_and_requires_all_properties`
- `test_to_claude_schema_does_not_mutate_input`
- `test_no_blueprint_contains_secrets`: scans `blueprints/*.json` for webhook addresses (`hook.<zone>.make.com`), Anthropic keys (`sk-ant-`) and an `x-make-apikey` value; passes on an empty folder and fails on a planted example.

## Acceptance criteria

- [ ] Changing a model without re-running `make make-schemas` fails the test suite
- [ ] A committed blueprint with a key or webhook address fails the test suite
- [ ] Tests pass (`make api-test`)
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

```bash
make make-schemas && git status --short integrations/   # clean
```

## Review guide

Read the diff in this order, and check:

1. `to_claude_schema` against the table.
2. The generated model schema: `anyOf` with four item types.
3. The secrets test really fails on the planted example.

Things that should *not* be in the diff: a real blueprint (BE-112); transcribe or OCR schemas (BE-036).

## Out of scope

- `parse_expense`, `extract_document` contracts → EPIC-002, EPIC-006.

## Notes / log

The agent adds progress notes, decisions and open questions here.

- 2026-12-23: rewritten for Make. The n8n version is in the git history.
