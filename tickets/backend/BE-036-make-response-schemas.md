# BE-036: Strict schemas for the Make transcribe and OCR responses

- **Status:** blocked (Make run book not complete)
- **Workspace:** backend
- **Epic:** [EPIC-008: Telegram integration](../../Epics/EPIC-008-telegram-integration.md) §5.4
- **Assigned agent / harness / model:**
- **Depends on:** BE-041
- **Can run in parallel with:** BE-038, BE-091
- **Public endpoint?** no
- **Review size:** ~80 lines, 4 files, ~8 min

> **⛔ Do not start this ticket until the run book is complete.**
> The [Make run book](https://docs.google.com/document/d/1Cz1HYFp9CR3d-_2G2cZE1G6QpDTNHF5aK0SGBGfb-lU/edit) is the "Run book" section of the plan. Every item must be checked, and its last line must read `Run book status: COMPLETE`.
> Only Nacho checks items off or changes that line. If you can't open the run book, or can't see the boxes, treat it as unchecked: stop and ask Nacho. The full rule is in the root `CLAUDE.md`, "Make gate".

## Goal

The JSON that Make returns for transcription and OCR is defined as strict, frozen Pydantic models, and their JSON Schemas are exported with the others.

## Why this ticket exists

The Make scenarios call an AI model, so their output is the least trustworthy data entering the API. A strict schema (unknown fields rejected, lengths bounded) turns "whatever the model said" into a typed value or a clean failure. Milestone M8 (text dumps) does not need this ticket; voice notes and photos do.

## Read first

- `api/app/bills/schemas.py`.
- `api/scripts/export_make_schemas.py` (BE-041).
- Pydantic `extra="forbid"`: a response with a field we did not define is rejected instead of silently accepted.

## Design

- **Pattern:** Parse, don't validate, at the trust boundary.
- **Data flow:** Make's JSON → `TranscribeResult.model_validate` / `OcrResult.model_validate` → typed value or `ValidationError`.

## Packages

None new.

## Details

**Files**

- `api/app/ai/__init__.py` (new, empty), `api/app/ai/schemas.py` (new). The folder is named after the job, not the vendor, so a later move away from Make renames nothing.
- `api/scripts/export_make_schemas.py` (changed): also writes `transcribe.response.schema.json` and `ocr.response.schema.json`.
- `integrations/make/schemas/` (regenerated).
- `api/tests/test_ai_schemas.py` (new).

**Models** (frozen, `extra="forbid"`, camelCase aliases)

| Model | Field | Rules |
|---|---|---|
| `TranscribeResult` | `text` | 0–10 000 characters, trimmed |
| | `language` | 2–8 characters, e.g. `es`, `en` |
| | `durationSeconds` | float, 0–3600 |
| `OcrResult` | `text` | 0–20 000 characters, trimmed |
| | `confidence` | float, 0–1 |

Example: `{"text": "comprar leche mañana", "language": "es", "durationSeconds": 3.2}`.

Only the two generic operations are defined here. `parse_expense` and `extract_document` return feature-shaped data and are defined by EPIC-002 and EPIC-006.

## Steps

1. Write the two models.
2. Tests: one valid example each, then each rule violated.
3. Add both to the export script and regenerate.

## Tests

- `test_valid_transcribe_result_parses`
- `test_valid_ocr_result_parses`
- `test_unknown_field_is_rejected`
- `test_overlong_text_is_rejected`
- `test_confidence_out_of_range_is_rejected`
- `test_models_are_frozen`
- `test_json_is_camel_case`

## Acceptance criteria

- [ ] Both models reject unknown fields
- [ ] Every bound in the table has a failing test
- [ ] `make make-schemas` produces no diff after the change
- [ ] No HTTP code in this ticket
- [ ] Tests pass (`make api-test`)
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

```bash
make api-test
make make-schemas && git status --short integrations/   # clean
```

## Review guide

Read the diff in this order, and check:

1. The table against the models.
2. `extra="forbid"` on both.

Things that should *not* be in the diff: the client, settings, feature-specific schemas.

## Out of scope

- Calling Make → BE-037, BE-038.

## Notes / log

The agent adds progress notes, decisions and open questions here.

- 2026-12-23: rewritten for Make. The n8n version is in the git history.
