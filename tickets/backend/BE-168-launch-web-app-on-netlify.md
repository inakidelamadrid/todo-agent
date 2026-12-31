# BE-168: Launch the web app on Netlify

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-016: Deploy the frontend to Netlify](../../Epics/EPIC-016-deploy-frontend-netlify.md) §5.5, §5.7, §7
- **Assigned agent / harness / model:**
- **Depends on:** [BE-132-launch-production-on-render](../archived/backend/BE-132-launch-production-on-render.md), [BUG-006-production-accepts-direct-pushes](../archived/bugs/BUG-006-production-accepts-direct-pushes.md), [BE-161-stop-caching-api-answers](../archived/backend/BE-161-stop-caching-api-answers.md), [BE-162-prove-netlify-forwards-requests](../archived/backend/BE-162-prove-netlify-forwards-requests.md), [BE-167-write-netlify-run-book](../archived/backend/BE-167-write-netlify-run-book.md), [FE-076-show-waking-notice](../archived/frontend/FE-076-show-waking-notice.md), [FE-077-warn-entry-may-be-saved](../archived/frontend/FE-077-warn-entry-may-be-saved.md)
- **Can run in parallel with:** none
- **Public endpoint?** no (no endpoints)
- **Review size:** no code; ~60 min of human steps

## Goal

I can use the app from my phone, and each promise in the epic has been checked against the real site.

**This is a human ticket.** An agent may help read an error message that contains no address or key.

## Why this ticket exists

Everything before this was prepared without a real site. Sign-in, the headers and the wake-up can only be confirmed there.

## Read first

- `runbooks/netlify-production.md` and the guide it links to, from [BE-167-write-netlify-run-book](../archived/backend/BE-167-write-netlify-run-book.md).

## Design

- **Pattern:** none.

## Packages

None.

## Steps

1. Release what is on `main` with a pull request to `production`, and check that the API deployed.
2. Follow "First deploy" in the guide.
3. Run the checks below and write each result in the log. Never write the site's address.

## Checks

| # | Do | Expect |
|---|---|---|
| 1 | Read the build log | It ran, although there was no earlier build; the Node version matches `.nvmrc`; the API's address isn't there |
| 2 | `/api/ping`, then `/api/bills` without signing in | `pong`, then `401` with `Cache-Control: no-store` |
| 3 | `/_redirects`, `/_headers` and `/nothing-here` | `404` each |
| 4 | Search the page's script files for the API's address | Not found |
| 5 | Sign in on a computer and on the phone | Every screen loads |
| 6 | Add, edit, pay, undo and delete a test bill | All work |
| 7 | Send a dump with two things in it | Two inbox items |
| 8 | Try another Google account | It can't get in |
| 9 | Open this deploy's permanent address and sign in | The API refuses it, and the app signs out |
| 10 | Wait 20 minutes, then open the app | The waking notice, then the data. No error |
| 11 | Wait 20 minutes with the app open, then send a dump | Its items appear **once** |
| 12 | Suspend the API in Render and open the app | It gives up after 3 minutes. Resume the API, press **Try again** → it loads |
| 13 | Read the response headers of `/` and of one file in `/assets/` | They match [BE-165-add-web-security-headers](../archived/backend/BE-165-add-web-security-headers.md); `/` is checked again on every load |
| 14 | Use every screen, and sign out and in, with the console open | Note every content policy report for [BE-169-enforce-content-policy](BE-169-enforce-content-policy.md) |
| 15 | Open a pull request | No preview site |
| 16 | Release a change that touches only `api/`, then one that touches `web/` | Skipped, then built |
| 17 | Remove `API_URL` in Netlify and force a build | It fails, and the site still works. Put it back |

## Acceptance criteria

- [ ] All 17 checks have a result in the log
- [ ] Netlify can reach only this repository
- [ ] Two-factor sign-in is on for Netlify
- [ ] `make web-prod` still works
- [ ] The credits used so far are written in the log
- [ ] No address, key or user ID was written in this ticket

## If something goes wrong

- **Check 2 shows a web page:** the forwarding rule is missing or wrong. Look at the end of the build log.
- **Signed out right after signing in:** the origin in `CLERK_AUTHORIZED_PARTIES` isn't exactly the site's.
- **To take the site down:** delete it in Netlify and remove its origin on Render. There is no data in it.

## Out of scope

- My own domain and a Clerk production instance. **Do both before storing sensitive records.** They aren't ticketed yet.
- Enforcing the content policy → [BE-169-enforce-content-policy](BE-169-enforce-content-policy.md).

## Notes / log
