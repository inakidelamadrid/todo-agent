# BE-162: Prove that Netlify forwards our requests

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-016: Deploy the frontend to Netlify](../../Epics/EPIC-016-deploy-frontend-netlify.md) §5.1, §5.4, §9
- **Assigned agent / harness / model:**
- **Depends on:** [BE-132-launch-production-on-render](../archived/backend/BE-132-launch-production-on-render.md)
- **Can run in parallel with:** every ticket up to [BE-167-write-netlify-run-book](BE-167-write-netlify-run-book.md)
- **Public endpoint?** no (no endpoints)
- **Review size:** no code; ~30 min of human steps, 20 of them waiting

## Goal

We know, from a throwaway site, that Netlify passes on credentials, every method and the body, and what it answers when the API is too slow.

**This is a human ticket.** It uses a production API key. An agent never sees it.

## Why this ticket exists

The whole epic rests on Netlify forwarding `/api/*`. Its docs don't say whether it passes the `Authorization` header, or methods other than `GET`. Finding out takes a folder with two files. **Do it early:** if it fails, [BE-163-write-netlify-build-script](BE-163-write-netlify-build-script.md) and [BE-168-launch-web-app-on-netlify](BE-168-launch-web-app-on-netlify.md) change to calling Render directly (epic question 2).

## Read first

- [Netlify: rewrites and proxies](https://docs.netlify.com/manage/routing/redirects/rewrites-proxies/).
- **Which credential wins:** when a request has both an API key and a bearer token, the API looks only at the token (`CLAUDE.md`, Authentication). Check 3 uses that.

## Design

- **Pattern:** none. An experiment before building on an assumption.

## Packages

None.

## Steps

1. Turn on two-factor sign-in for Netlify.
2. In Render, add a **temporary** key to `API_KEYS`, next to the real one. The key passes through Netlify, so don't use the real one.
3. Make a folder outside the repo with two files:
   - `index.html`, with the word `test`;
   - `_redirects`, with one line: `/api/*  https://<the API's address>/:splat  200`
4. In Netlify, create a site by dropping the folder in. It costs 15 of the 300 monthly credits.
5. In a terminal: `SITE=https://<the test site>`, then `read -rs KEY` and paste the temporary key. It doesn't show, and it stays out of the shell history.
6. Run the checks and write each result in the log. Never write an address or the key.
7. Delete the test site, the folder and the temporary key.

## Checks

`ID` is `00000000-0000-0000-0000-000000000000`, which matches nothing, so no data changes.

| # | Do | Expect |
|---|---|---|
| 1 | `curl -i $SITE/api/ping` | `{"ping":"pong"}` |
| 2 | `curl -i -H "X-API-Key: $KEY" $SITE/api/bills` | `200` and a JSON list |
| 3 | The same, plus `-H "Authorization: Bearer nonsense"` | **`401`**. A `200` means Netlify dropped the header |
| 4 | `-X DELETE` on `/api/bills/ID`, with the key | `404` with a JSON `detail` |
| 5 | `-X PATCH` on `/api/bills/ID` with `-H "Content-Type: application/json" -d '{"dueDay":99}'` | `422` that names `dueDay`, so the body arrived |
| 6 | `-X PUT` on `/api/bills/ID/payments/2026-01` with the body `{}` | `422` with a JSON `detail` |
| 7 | `-X POST` on `/api/bills` with the body `{}` | `422` with a JSON `detail` |
| 8 | Check 2 twice, reading the headers | Neither answer came from a cache (`age`, `cache-status`) |
| 9 | `curl -i $SITE/_redirects` | `404`: the file, and so the address, isn't public |
| 10 | Leave the API alone for 20 minutes, then `curl -i -m 90 -w '%{time_total}\n' $SITE/api/ping` | Note the status, the content type and the seconds. The docs say Netlify stops after 26 |

A Netlify page (HTML) in checks 2 to 7 means the request never reached the API.

## Acceptance criteria

- [ ] All 10 checks have a result in the log
- [ ] If check 3, 4, 5, 6 or 7 failed, the epic says so and [BE-163-write-netlify-build-script](BE-163-write-netlify-build-script.md) is stopped until question 2 is answered again
- [ ] The test site and the temporary key are gone
- [ ] No address or key was written in this ticket

## Out of scope

- The real site → [BE-168-launch-web-app-on-netlify](BE-168-launch-web-app-on-netlify.md).

## Notes / log
