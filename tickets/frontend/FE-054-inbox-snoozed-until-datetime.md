# FE-054: Inbox `snoozedUntil` is a datetime

- **Status:** todo
- **Workspace:** frontend
- **Assigned agent / harness / model:**
- **Depends on:** the backend inbox snooze timestamp change reaching `main`

## Goal

Keep the inbox API DTO aligned with `InboxItemOut`: `snoozedUntil` is an ISO datetime string or `null`, not a `DateKey`.

## Details

- In `web/src/features/inbox/api/client.ts`, change `InboxItemDto.snoozedUntil` to `string | null`.
- Update the snoozed-item fixture in `web/src/features/inbox/api/client.test.ts` to use a datetime such as `2026-12-04T14:00:00Z`.
- No inbox screen changes: it currently drops and does not read this value.

## Acceptance criteria

- [ ] The DTO matches the backend timestamp response.
- [ ] Tests pass (`npm --prefix web test`) and the build passes (`npm --prefix web run build`).

## Notes / log
