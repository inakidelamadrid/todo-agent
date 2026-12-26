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
