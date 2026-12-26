# parse_dump end-to-end checks

They call the real scenario, so each dump uses Make credits and Claude tokens. Switch `parse_dump_dev` on first, and off again afterwards.

Load `MAKE_PARSE_DUMP_URL` and `MAKE_WEBHOOK_KEY` into your shell (from `api/.env`). Never paste them anywhere.

```bash
cd api
uv run python ../integrations/make/e2e/run_dumps.py   # 20 made-up dumps
../integrations/make/e2e/wrong_key.sh                 # must be refused, with no run in Make
```

`valid` means the API would accept the answer. `as expected` compares types, dates and amounts with `cases.json`; read any mismatch before calling it a model error.
