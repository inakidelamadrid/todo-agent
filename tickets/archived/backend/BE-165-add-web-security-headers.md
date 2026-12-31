# BE-165: Add security headers to the web app

- **Status:** done
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-016: Deploy the frontend to Netlify](../../../Epics/EPIC-016-deploy-frontend-netlify.md) §5.6
- **Assigned agent / harness / model:**
- **Depends on:** [BE-163-write-netlify-build-script](BE-163-write-netlify-build-script.md)
- **Can run in parallel with:** [BE-164-skip-api-only-web-builds](BE-164-skip-api-only-web-builds.md)
- **Public endpoint?** no (no endpoints)
- **Review size:** ~60 lines, 2 scripts and a test, ~15 min

## Goal

The site tells the browser what it may load and who may embed it. The content policy only reports for now; it blocks nothing.

## Why this ticket exists

The page holds my session, so a foreign script in it could read everything. A content policy limits what can run. A wrong one also breaks sign-in, so it starts in report-only mode, and [BE-169-enforce-content-policy](../../backend/BE-169-enforce-content-policy.md) enforces it once real use shows no violation.

## Read first

- [Clerk: CSP headers](https://clerk.com/docs/guides/secure/best-practices/csp-headers): the hosts Clerk needs. Read it again when starting; the list changes.
- [Netlify: custom headers](https://docs.netlify.com/manage/routing/headers/): the `_headers` file. It applies to our files, not to forwarded answers.
- **Clerk's own host** is inside the publishable key: after `pk_test_` or `pk_live_` comes the host in base64, ending in `$`. Confirm this with the development key; neither the key nor the host is secret.

## Design

- **Pattern:** none. A function from the key to the text of a file.

## Packages

None. `base64 --decode` works on macOS and Linux.

## Details

**`scripts/netlify-headers.sh`** (new): prints the `_headers` file. It takes the key from `VITE_CLERK_PUBLISHABLE_KEY`, gets the host from it, and refuses anything that isn't a plain host name (`a-z`, `0-9`, `.` and `-`). A bad host could otherwise add its own rules to the policy.

**`scripts/netlify-build.sh`** (changed): after the build, write its output to `web/dist/_headers`. If it fails, the build fails.

**For `/*`:**

| Header | Value |
|---|---|
| `Strict-Transport-Security` | `max-age=31536000` |
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `DENY`. `frame-ancestors` does nothing in report-only mode |
| `Referrer-Policy` | `no-referrer` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` |
| `X-Robots-Tag` | `noindex` |
| `Content-Security-Policy-Report-Only` | Below, on one line |

**For `/assets/*`:** `Cache-Control: public, max-age=31536000, immutable`. Don't set `Cache-Control` for `/*` too: Netlify joins the values when two rules match. Its default already checks `index.html` every time.

| Directive | Sources |
|---|---|
| `default-src` | `'self'` |
| `script-src` | `'self'`, the Clerk host, `https://challenges.cloudflare.com`, `https://*.protect.clerk.com` |
| `connect-src` | `'self'`, the Clerk host, `https://*.protect.clerk.com:*` |
| `img-src` | `'self' data: https://img.clerk.com` |
| `style-src` | `'self' 'unsafe-inline'`. Clerk needs inline styles |
| `font-src` | `'self' data:`. The fonts are ours; Vite may inline small ones |
| `worker-src` | `'self' blob:` |
| `frame-src` | `https://challenges.cloudflare.com https://*.protect.clerk.com` |
| `form-action`, `base-uri` | `'self'` |
| `object-src`, `frame-ancestors` | `'none'` |

`script-src` never contains `'unsafe-inline'` or `'unsafe-eval'`.

## Tests

`scripts/tests/netlify-headers.test.sh` (new), with a made-up key:

- the Clerk host in the policy matches the one in the key
- a key without a host, or with a space, `;` or a new line in it → refused
- `script-src` has no `'unsafe-inline'` and no `'unsafe-eval'`
- the policy is on one line, and its name is the report-only one
- `Cache-Control` appears once, under `/assets/*`
- the build test also finds `web/dist/_headers`

## Acceptance criteria

- [x] Every case above is tested
- [x] The host list was compared with Clerk's page, and the log has the date
- [x] The repo contains no real Clerk host (the tests use `test.host.example`)
- [x] `make infra-test` passes, and `make release-check` still finishes within its limit
- [x] Nothing is added under `api/`
- [x] The diff stays within the review size above

## How to verify by hand

Run the script with the development key and read the output beside the tables. The real check is in [BE-168-launch-web-app-on-netlify](../../backend/BE-168-launch-web-app-on-netlify.md).

## Review guide

1. `script-src`: the shortest list that works?
2. The key: is what comes out of it checked before it is used?

Should *not* be in the diff: `*` or `https:` as a source, or an enforced policy.

## Out of scope

- Enforcing the policy → [BE-169-enforce-content-policy](../../backend/BE-169-enforce-content-policy.md).
- Collecting reports. The browser console is enough for one user.

## Notes / log

- 2026-12-30: `scripts/netlify-headers.sh` (key → host → `_headers` text), called by the build after `_redirects`; the text is staged outside `web/dist`, so a failed step never truncates the published file. `scripts/tests/netlify-headers.test.sh` (12 cases) and three new build-test cases; `make infra-test` passes.
- 2026-12-30: Clerk's CSP page read and compared: last updated 2026-12-18, its required directives match the table above — FAPI host, `challenges.cloudflare.com`, `*.protect.clerk.com` (with the required `:*` port in connect-src), `img.clerk.com`, `blob:` workers, inline styles. No `frame-src 'self'` and no Stripe or telemetry hosts: the React SDK and the shortest list.
- 2026-12-30: learned: macOS collation interleaves case, so a `case *\[!a-z…]*` range let `T` through; the scripts now run under `LC_ALL=C`.
- Pending for Nacho: the hand check with the real development key (the agent never holds it), before BE-168.
- 2026-12-31: Reviewed in the sweep up to a06557e (PR #142). Its hand or live checks were not verified: the hourly/scheduled runs (BE-133), the curl -i answer (BE-161), check 10 skipped on Nacho's decision in the ticket log (BE-162), the real-key hand check kept for BE-168 (BE-163, BE-165), and BE-167's guide read on the docs alone.
