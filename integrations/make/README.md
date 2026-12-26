# Make integration

Exported Make scenarios and their API-checked contracts live here. Account and scenario setup follow the [Make run book](https://docs.google.com/document/d/1Cz1HYFp9CR3d-_2G2cZE1G6QpDTNHF5aK0SGBGfb-lU/edit).

## `parse_dump` contract

The API sends the scenario's webhook a JSON body matching `schemas/parse_dump.request.schema.json`:

```json
{
  "rawText": "call dentist, also buy cat food",
  "today": "2026-12-23",
  "timezone": "America/Mexico_City",
  "languages": ["es", "en"]
}
```

The request carries the secret `x-make-apikey` header. The scenario must answer synchronously with JSON matching `schemas/parse_dump.response.schema.json`; `schemas/parse_dump.model.schema.json` is the Claude-compatible structured-output form. Any failure inside the scenario must produce a `502` response, not a successful placeholder.

Make only answers the parsing request. It never connects to or writes to the API's database.

## Exported files

- Export scenarios to `blueprints/<name>.json`.
- Keep reusable prompts in `prompts/`.
- Never commit API keys, Claude keys, webhook addresses, or an `x-make-apikey` value. The blueprint safety test rejects them.
- After changing a Pydantic contract, run `make make-schemas` and commit all regenerated schema files. The API test suite fails when they are stale.
- Run `make make-schemas check=1` to verify the committed files without writing. It exits nonzero and names stale or missing files.

## `parse_dump` scenario

`parse_dump_dev` is: Custom webhook → JSON (escape) → Anthropic Claude "Make an API Call" → Webhook response. Export it to `blueprints/parse_dump.json`.

1. **Webhook:** require the API key; request structure from `schemas/parse_dump.request.schema.json`.
2. **Claude:** `POST /v1/messages` with `model` `claude-haiku-5-5`, `max_tokens` 4096, `output_config` = `{"effort": "low", "format": {"type": "json_schema", "schema": <parse_dump.model.schema.json>}}`, `system` = `prompts/parse_dump.md`, and one user message holding the request as a JSON string. No `temperature`, `top_p`, `top_k` or `thinking`.
3. **Escaping:** never map `rawText` into the body unescaped. Build the request with JSON "Transform to JSON", and escape that string again for `content`. Check with a dump containing quotes, a backslash and a line break.
4. **Response:** `200`, `Content-Type: application/json`, body = `text` of the content block whose `type` is `text` (not always the first).
5. **Failures:** if `stop_reason` is not `end_turn`, or the Claude step errors, answer `502` with an empty body and end the run without an error.
6. **Settings:** "Keep data confidential" on. Claude is the only connection.

Paste the prompt and schema again whenever either file changes. `api/tests/test_make_schemas.py` fails while the blueprint differs from either file: paste the file into make.com, then export the blueprint again.
