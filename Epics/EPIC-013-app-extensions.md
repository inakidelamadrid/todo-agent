# EPIC-013: App Extensions

- **Status:** in-tickets
- **Type:** infrastructure (building blocks other epics use)
- **Owner:** Ignacio
- **Split from:** [EPIC-008: Telegram integration](EPIC-008-telegram-integration.md) §5.4 on 2026-12-26, when EPIC-003 milestone M8 closed. M8 covers text dumps only and never needed these tickets.
- **Depends on:** the make.com client (BE-038) and the exported schemas (BE-041), both merged
- **Used by:** voice notes and photos in EPIC-002 (expenses) and EPIC-003 (brain dump)
- **On hold since 2026-12-27:** Telegram messages now reach make.com before the API ([EPIC-015](EPIC-015-telegram-capture-make-com.md)), so make.com could turn media into text by itself. Question 3 decides

## 1. Summary

Optional abilities added around the app's core. The first is **media to text**: the app can transcribe a voice note and read the text in a photo. make.com does the AI work, and feature code never learns that.

## 2. Goals

- A feature can ask for "the text in this audio" or "the text in this image" with one call.
- The AI provider can change without changing feature code.
- The app starts and works normally when an extension isn't configured.

## 3. Rules for every extension

- **It sits behind a port.** Features call the port, never make.com. Tests use a fake.
- **It is off until configured.** Missing settings never stop the app from starting.
- **It treats AI output as untrusted.** Every answer is checked against a strict schema: unknown fields are rejected and lengths are bounded.
- **It fails in one way.** Callers catch a single error type, and nothing the owner sent is lost.
- **It keeps secrets and content out of logs.** This covers keys, webhook addresses, audio, images and the text taken from them.

## 4. Domain model

| Concept | Fields | Stored? |
|---|---|---|
| `TranscribeResult` | `text`, `language`, `durationSeconds` | No, returned to the feature that asked |
| `OcrResult` | `text`, `confidence` | No, returned to the feature that asked |
| `MediaAi` (port) | `transcribe(content, mimeType)`, `ocr(content, mimeType)` | — |

BE-036 holds the exact limits.

## 5. Scope

### 5.1 Media to text

- Strict schemas for both answers (BE-036).
- The port, a fake for tests, and the make.com adapter (BE-037).
- **Size limit:** content over 3.5 MB is refused before anything is sent, because a make.com webhook accepts at most 5 MB per request and base64 adds a third.

### 5.2 Later extensions

None chosen yet. Add each one here as its own section before it gets a ticket.

### Out of scope

- Downloading media from Telegram. make.com does it (BE-035 is cancelled).
- Sending voice notes and photos from a feature: EPIC-002 and EPIC-003.

## 6. Acceptance criteria

- [ ] Both operations return a typed result, or the one shared error.
- [ ] The app starts with neither address configured.
- [ ] Content over the limit never leaves the API.
- [ ] A real voice note and a real photo each come back as text through make.com.

## 7. Ticket breakdown

Moved from EPIC-008 (IDs kept):

- [BE-036](../tickets/backend/BE-036-make-response-schemas.md): Strict schemas for the transcribe and OCR responses. Depends on: BE-041 (merged)
- [BE-037](../tickets/backend/BE-037-make-media-port.md): Transcribe and OCR port, fake and make.com adapter. Depends on: BE-036, BE-038 (merged)

Not ticketed yet: the transcribe and OCR scenarios in make.com. The last acceptance criterion needs them.

## 8. Open questions

1. Which model or service does the transcription? The brain-dump scenario uses Claude Haiku 5.5 on text, and audio may need a different one.
   - Answer:
2. Which other extensions belong in this epic?
   - Answer:
3. Where does a Telegram voice note or photo become text: inside the `telegram_capture` scenario, or through the API's port (BE-036, BE-037)?
   - Recommended: inside the scenario. The file never has to pass through our API. Keep the port only if the web app will record or upload media.
   - Answer:
