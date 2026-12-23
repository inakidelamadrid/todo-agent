# BE-037: Transcribe and OCR port, fake and Make adapter

- **Status:** blocked (Make run book not complete)
- **Workspace:** backend
- **Epic:** [EPIC-008: Telegram integration](../../Epics/EPIC-008-telegram-integration.md) §5.4, §2
- **Assigned agent / harness / model:**
- **Depends on:** BE-036, BE-038
- **Can run in parallel with:** BE-091, BE-112
- **Public endpoint?** no
- **Review size:** ~110 lines, 6 files, ~12 min

> **⛔ Do not start this ticket until the run book is complete.**
> The [Make run book](https://docs.google.com/document/d/1Cz1HYFp9CR3d-_2G2cZE1G6QpDTNHF5aK0SGBGfb-lU/edit) is the "Run book" section of the plan. Every item must be checked, and its last line must read `Run book status: COMPLETE`.
> Only Nacho checks items off or changes that line. If you can't open the run book, or can't see the boxes, treat it as unchecked: stop and ask Nacho. The full rule is in the root `CLAUDE.md`, "Make gate".

## Goal

The app has one agreed shape for "transcribe this audio" and "read this image", a fake for tests, and an adapter that sends both to Make.

## Why this ticket exists

The epic's goal is that AI parsing can move without changing feature code. That is what a port gives: features call `ai.transcribe(...)` and never learn that Make is behind it. Milestone M8 (text dumps) does not need this ticket; voice notes and photos do.

## Read first

- `api/app/telegram/sender.py` (BE-018): the same port style.
- `api/app/make/client.py` (BE-038): `post_to_make` and `MakeError`.

## Design

- **Pattern:** Port + fake + adapter.
- **Data flow:** feature → `MediaAi.transcribe(bytes, mime)` → `post_to_make` → `TranscribeResult`.

## Packages

None new.

## Details

**Files**

- `api/app/ai/media.py` (new): the port and `unconfigured_media_ai`.
- `api/app/ai/make_media.py` (new): the adapter.
- `api/app/settings.py`, `api/.env.example` (changed): `make_transcribe_url`, `make_ocr_url`, optional, with the same rules as `make_parse_dump_url` in BE-038.
- `api/tests/fakes.py` (changed): `fake_media_ai(transcribe_text="…", ocr_text="…", fail=False)`.
- `api/tests/test_media_ai.py` (new).

**Types**

```python
class MediaAiError(Exception): ...                # any failure: network, status, bad JSON, schema, too large

@dataclass(frozen=True)
class MediaAi:
    transcribe: Callable[[bytes, str], Awaitable[TranscribeResult]]   # content, mime type
    ocr: Callable[[bytes, str], Awaitable[OcrResult]]
```

- `unconfigured_media_ai() -> MediaAi`: both operations raise `MediaAiError("media AI is not configured")`, so the app starts without Make.
- Request body: `{"mimeType": "audio/ogg", "contentBase64": "…"}`. Timeout 30 s, no retries.
- **Size limit:** a Make webhook accepts at most 5 MB per request, and base64 adds a third. Refuse content over 3.5 MB with `MediaAiError` before sending anything. Telegram allows up to 20 MB, so the feature that uses this must tell the user.

## Steps

1. Define the port and the error.
2. Write the fake and `unconfigured_media_ai`.
3. Write the adapter over `post_to_make`, with `MockTransport` tests.
4. Settings and lifespan selection.

## Tests

- `test_fake_returns_configured_results`
- `test_fake_can_fail`
- `test_unconfigured_raises_media_ai_error`
- `test_make_error_becomes_media_ai_error`
- `test_extra_field_in_response_raises_media_ai_error`
- `test_content_over_limit_is_refused_without_a_request`

## Acceptance criteria

- [ ] `media.py` has no HTTP imports
- [ ] Callers only ever need to catch `MediaAiError`
- [ ] Content over the limit never leaves the API
- [ ] Tests pass (`make api-test`)
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

```bash
make api-test
```

## Review guide

Read the diff in this order, and check:

1. The two operations and the single error type.
2. The size check runs before encoding.

Things that should *not* be in the diff: the Make scenarios; calls from a handler.

## Out of scope

- The transcribe and OCR scenarios in Make → a ticket under the voice capture phase.
- Using it for voice notes → EPIC-003.

## Notes / log

The agent adds progress notes, decisions and open questions here.

- 2026-12-23: rewritten for Make. The n8n version is in the git history.
