# BE-162: Prove that Netlify forwards our requests

- **Status:** done
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-016: Deploy the frontend to Netlify](../../../Epics/EPIC-016-deploy-frontend-netlify.md) §5.1, §5.4, §9
- **Assigned agent / harness / model:**
- **Depends on:** [BE-132-launch-production-on-render](BE-132-launch-production-on-render.md)
- **Can run in parallel with:** every ticket up to [BE-167-write-netlify-run-book](BE-167-write-netlify-run-book.md)
- **Public endpoint?** no (no endpoints)
- **Review size:** no code; ~30 min of human steps, 20 of them waiting

## Goal

We know, from a throwaway site, that Netlify passes on credentials, every method and the body, and what it answers when the API is too slow.

**This is a human ticket.** It uses a production API key. An agent never sees it.

## Why this ticket exists

The whole epic rests on Netlify forwarding `/api/*`. Its docs don't say whether it passes the `Authorization` header, or methods other than `GET`. Finding out takes a folder with two files. **Do it early:** if it fails, [BE-163-write-netlify-build-script](BE-163-write-netlify-build-script.md) and [BE-168-launch-web-app-on-netlify](../../backend/BE-168-launch-web-app-on-netlify.md) change to calling Render directly (epic question 2).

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
   - No consumer outside Render holds a production key, so rotation can wait: make.com only receives `x-make-apikey` (`MAKE_WEBHOOK_KEY`, a separate secret) and never calls the API, the hourly check only touches public routes, and the web app signs in with Clerk.
3. Make a folder outside the repo with two files:
   - `index.html`, with the word `test`;
   - `_redirects`, with one line: `/api/*  https://<the API's address>/:splat  200`
4. In Netlify, create a site by dropping the folder in. It costs 15 of the 300 monthly credits.
5. In a terminal: `SITE=https://harmonious-bubblegum-400074.netlify.app`, then `read -rs KEY` and paste the temporary key. It doesn't show, and it stays out of the shell history.
6. Run the checks and write each result in the log. Never write an address or the key.
7. Delete the test site, the folder and the temporary key. The next Render save or deploy reboots the API with the key list as it was.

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
- [ ] No API address or key was written in this ticket (the throwaway site's address dies with the site)

## Out of scope

- The real site → [BE-168-launch-web-app-on-netlify](../../backend/BE-168-launch-web-app-on-netlify.md).

## Notes / log

- 2026-12-30: steps 1–4 done (2FA on, temporary key added, probe site live at `harmonious-bubblegum-400074`).
- 2026-12-30: **Checks 1–9 pass** (reported by Nacho; header outputs only — no API address or key shown anywhere).
- 2026-12-30: **Finding for BE-163/BE-168:** the first drag-and-drop published before `_redirects` existed, so `/api/*` answered a 404 served by the Netlify edge. Re-dropping the folder with `_redirects` present fixed it; the build script must write `_redirects` before publishing.
- 2026-12-30: cleanup done — test site deleted, temporary key removed from `API_KEYS`, API rebooted with its key list as it was.
- Check 10 was not run: Nacho chose to close without it. The 26-second forwarding limit stays documented in EPIC-016 §5.4; a real dump that nears it resurfaces there.

### Preparation (2026-12-30, agent)

Run from a terminal; every placeholder is filled at run time, never stored.

**1. The throwaway site** (folder outside this repo, e.g. `~/netlify-probe`):

```sh
dir=${TMPDIR:-/tmp}/netlify-probe && rm -rf "$dir" && mkdir -p "$dir"
echo test > "$dir/index.html"
printf '/api/*  https://RENDER-API-HOST.onrender.com/:splat  200\n' > "$dir/_redirects"
# Replace RENDER-API-HOST with the service's subdomain from the Render dashboard (not written anywhere).
```

**2. Credentials** (paste when asked, nothing echoes into history):

```sh
SITE=https://harmonious-bubblegum-400074.netlify.app
read -rs KEY                                        # the temporary key from step 2
ID=00000000-0000-0000-0000-000000000000             # matches nothing
```

**3. The checks**, one at a time, each result written into this log by hand:

```sh
curl -si "$SITE/api/ping"                                                        # 1
curl -si -H "X-API-Key: $KEY" "$SITE/api/bills"                                  # 2
curl -si -H "X-API-Key: $KEY" -H "Authorization: Bearer nonsense" "$SITE/api/bills"   # 3 → 401
curl -si -X DELETE -H "X-API-Key: $KEY" "$SITE/api/bills/$ID"                    # 4 → 404 JSON
curl -si -X PATCH -H "X-API-Key: $KEY" -H 'Content-Type: application/json' \
     -d '{"dueDay":99}' "$SITE/api/bills/$ID"                                   # 5 → 422 names dueDay
curl -si -X PUT -H "X-API-Key: $KEY" -H 'Content-Type: application/json' \
     -d '{}' "$SITE/api/bills/$ID/payments/2026-01"                             # 6 → 422 JSON
curl -si -X POST -H "X-API-Key: $KEY" -H 'Content-Type: application/json' \
     -d '{}' "$SITE/api/bills"                                                  # 7 → 422 JSON
curl -si -H "X-API-Key: $KEY" "$SITE/api/bills" | head -15                       # 8 → twice, watch age/cache-status
curl -si "$SITE/_redirects"                                                     # 9 → 404
curl -si -m 90 -w '%{time_total}\n' "$SITE/api/ping"                            # 10 → after 20 idle minutes
```

Check 10: leave the API untouched for 20 minutes first; note status, content type, seconds (Netlify gives up at ~26 s). Any HTML answer in checks 2–7 means the request never reached the API.

- [x] Check 1 → pass: `200` `{"ping":"pong"}` — after the re-drop, see log
- [x] Check 2 → pass: `200` + JSON list
- [x] Check 3 → pass: `401` — a bogus bearer wins over a valid key, so the header is forwarded and checked first
- [x] Check 4 → pass: `404` with a JSON `detail`
- [x] Check 5 → pass: `422` naming `dueDay`, so the body arrived
- [x] Check 6 → pass: `422` with a JSON `detail`
- [x] Check 7 → pass: `422` with a JSON `detail`
- [x] Check 8 → pass: both answers came fresh (no cache in the way)
- [x] Check 9 → pass: `404` from the Netlify edge; the file and the address aren't public
- [ ] Check 10 → not run (closed without it, see log)
- [x] Test site deleted (2026-12-30)
- [x] Temporary key removed from `API_KEYS` (2026-12-30)
- Deferred: rotating the weak production key (decided 2026-12-30, Nacho — no external consumer, no leak)
- 2026-12-31: Reviewed in the sweep up to a06557e (PR #142). Its hand or live checks were not verified: the hourly/scheduled runs (BE-133), the curl -i answer (BE-161), check 10 skipped on Nacho's decision in the ticket log (BE-162), the real-key hand check kept for BE-168 (BE-163, BE-165), and BE-167's guide read on the docs alone.
