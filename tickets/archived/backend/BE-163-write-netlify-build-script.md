# BE-163: Write the Netlify build script

- **Status:** done
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-016: Deploy the frontend to Netlify](../../../Epics/EPIC-016-deploy-frontend-netlify.md) §5.2, §5.5
- **Assigned agent / harness / model:**
- **Depends on:** none
- **Can run in parallel with:** [BE-161-stop-caching-api-answers](BE-161-stop-caching-api-answers.md), [BE-164-skip-api-only-web-builds](BE-164-skip-api-only-web-builds.md)
- **Public endpoint?** no (no endpoints)
- **Review size:** ~70 lines, 1 script and a test, ~12 min

## Goal

One script turns the repo into the folder Netlify publishes, and refuses to publish anything if a setting is missing or wrong.

## Why this ticket exists

The API's address can't be in the repo, which is public, and `netlify.toml` can't read environment variables in its redirects. So the build writes the forwarding rule. If [BE-162-prove-netlify-forwards-requests](BE-162-prove-netlify-forwards-requests.md) shows that forwarding doesn't work, stop and tell Nacho.

## Read first

- `scripts/web-prod.sh` and `scripts/tests/web-prod.test.sh`: the same address check, and the same way to test with a stand-in for `npm`.
- `CLAUDE.md`, "Infra code: shell, not Python".
- [Netlify: redirects](https://docs.netlify.com/manage/routing/redirects/overview/): a `_redirects` file in the published folder.

## Design

- **Pattern:** fail closed. Every check comes before the build, and any doubt stops it. Netlify then keeps the current site.
- **Data flow:** settings → checks → `npm ci` → `npm run build` → `web/dist/_redirects`.

## Packages

None. `bash` 3.2, `node` and `npm`.

## Details

**`scripts/netlify-build.sh`** (new), with `set -euo pipefail`. It moves to the repo root first, like `web-prod.sh`.

1. **Checks**, in order. Each failure exits `1` and names the setting, never its value:

| Setting | Must be |
|---|---|
| `CONTEXT` (set by Netlify) | `production` |
| Node | `node -v` equals `.nvmrc` |
| `API_URL` | `https://` and a host. No path, user or password. One trailing slash is removed |
| `VITE_CLERK_PUBLISHABLE_KEY` | Starts with `pk_test_` or `pk_live_` |
| Any other `VITE_…` name | Not present. Everything with that prefix ends up in the public bundle |

2. **Build:** in `web/`, `npm ci --include=dev`, then `npm run build`. The build tools are development packages, so they must be installed whatever `NODE_ENV` says.
3. **Forwarding rule:** write `web/dist/_redirects` with exactly one line:

```
/api/*  <API_URL>/:splat  200
```

Rules:

- Never use `set -x`, and never print the address. The logs of a public repo may be public.
- `API_URL` isn't passed on to `npm`: unset it for the build.

**`scripts/tests/netlify-build.test.sh`** (new): plain bash. It copies the script to a temporary folder and puts stand-ins for `node` and `npm` first on the `PATH`, so nothing is installed.

## Tests

- all good → the file has the one expected line
- `CONTEXT` missing, `deploy-preview` or `branch-deploy` → refused, and `npm` never ran
- `API_URL` missing, `http://`, with a path, or with a user → refused
- a Clerk key that is missing, or starts with `sk_` → refused
- an extra `VITE_API_KEY` → refused, and the message names it
- another Node version → refused
- `npm run build` fails → the script fails and writes no `_redirects`
- no output, in any case, contains the address or the key

## Acceptance criteria

- [x] Every case above is tested
- [x] The test needs no network and no real setting
- [x] A failure names the setting and never shows a value
- [x] `make infra-test` passes, and `make release-check` still finishes within its limit
- [x] Nothing is added under `api/`
- [x] The diff stays within the review size above (script in budget; the test is longer than the estimate, one file as planned)

## How to verify by hand

`scripts/netlify-build.sh` without settings → it refuses and names `CONTEXT`.

## Review guide

1. The checks: do they all run before `npm`?
2. Everything printed: could the address slip out, also when a command fails?

Should *not* be in the diff: a real address, `netlify.toml`, or a rule that sends every path to `index.html`.

## Out of scope

- Security headers → [BE-165-add-web-security-headers](BE-165-add-web-security-headers.md).
- When to skip a build → [BE-164-skip-api-only-web-builds](BE-164-skip-api-only-web-builds.md).

## Notes / log

- 2026-12-30: `scripts/netlify-build.sh` and `scripts/tests/netlify-build.test.sh` written, 16 test cases, `make infra-test` passes. Hand checks pass: no settings names `CONTEXT`.
- 2026-12-30: encodes BE-162's finding — the forwarding rule is written only after `npm run build` succeeds, and the rule file never appears in a failed build (tested).
- 2026-12-31: Reviewed in the sweep up to a06557e (PR #142). Its hand or live checks were not verified: the hourly/scheduled runs (BE-133), the curl -i answer (BE-161), check 10 skipped on Nacho's decision in the ticket log (BE-162), the real-key hand check kept for BE-168 (BE-163, BE-165), and BE-167's guide read on the docs alone.
