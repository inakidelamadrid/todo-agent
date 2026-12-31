# EPIC-016: Deploy the frontend to Netlify (infra)

- **Status:** in-tickets
- **Type:** infrastructure
- **Owner:** Ignacio
- **Depends on:**
  - EPIC-014: the API running on Render (BE-132)
  - BUG-006: releases reach `production` only through a pull request
- **Used by:** using the app from any device, including my phone

## 1. Summary

Today the web app runs only on my machine, even when it uses the production API (`make web-prod`). This epic puts it on [Netlify](https://www.netlify.com), next to the API on Render. Together they are **Production**.

1. **Deploy:** one Netlify site, described in a `netlify.toml` file in the repo and built from the `production` branch.
2. **Connect:** the site forwards `/api/*` to Render, as the local Vite proxy does today. The app's API calls keep their addresses.
3. **Wake up:** the free API sleeps, and Netlify gives up on a forwarded request after 26 seconds. The app learns to wake the API first.
4. **Protect:** security headers, no preview sites, and only my account gets in.

## 2. Goals

- I can open the app over HTTPS on my phone or any computer and sign in.
- One release updates the API and the web app, and a bad build doesn't replace a good one.
- A sleeping API looks like a short, calm wait, never an error or a lost entry.
- No secret reaches Netlify, git or the browser.

## 3. Non-goals

- Server-side rendering, Netlify Functions or Edge Functions. The site is static files plus one forwarding rule.
- An installable or offline app (PWA).
- Preview sites for pull requests, or a staging environment.
- Analytics or error tracking.
- Moving the API to the paid plan. EPIC-014 §5.8 covers it.

## 4. Decisions

Approved by Nacho on 2026-12-29.

| Topic | Decision | Why |
|---|---|---|
| Reaching the API | Netlify forwards `/api/*` to Render | The browser sees one origin, so the API needs no CORS rules, and Render's address stays out of the public bundle |
| Sleeping API | The app wakes it with `/ping` before sending anything else | A wake-up takes about a minute, but Netlify stops waiting after 26 seconds |
| Deploy branch | `production`, the same branch as Render | One release for both sides, behind the same check |
| Site settings | `netlify.toml` and one shell script in the repo; values in Netlify's dashboard | Same approach as `render.yaml`, and it follows the infra rule in `CLAUDE.md` |
| Preview sites | Off | The repo is public, and a preview would point unreviewed code at the production API |
| Plan | Free | It is enough for one person (see Cost) |
| Address | The free `*.netlify.app` address at first | No domain to buy. Question 1 |
| Sign-in | The current Clerk development instance at first | A Clerk production instance needs a domain I own. Question 1 |

**Cost:** $0. The free plan has 300 credits a month and stops at that limit:

| Use | Credits |
|---|---|
| One production deploy | 15 |
| 1 GB of traffic | 20 |
| 10,000 requests | 2 |

That is at most 20 deploys a month, before any traffic. **When the credits run out, Netlify pauses the site.** The local web app (`make web-prod`) still works.

Netlify, Clerk and Render facts in this epic were read from their docs on 2026-12-29. Confirm the prices on the first deploy.

## 5. Requirements

### 5.1 The Netlify site

```
Pull request main → production (BUG-006)
   ├──▶ Render:  build ──▶ migrate ──▶ API
   └──▶ Netlify: scripts/netlify-build.sh ──▶ web/dist ──▶ site

Browser ──▶ Netlify ── files ──▶ web app
                    └─ /api/* ─▶ Render API
Browser ──▶ Clerk (sign-in)
```

`netlify.toml` sits at the repo root and defines:

| Part | Setting |
|---|---|
| Base directory | The repo root, because Netlify looks there for `.nvmrc` |
| Build command | `scripts/netlify-build.sh` |
| Publish directory | `web/dist` |
| Node | From `.nvmrc`. Don't also set `NODE_VERSION`: two sources can disagree |
| Skip rule | `scripts/netlify-ignore.sh` (5.3) |

There is no "send every path to `index.html`" rule. The app uses `#` addresses, so the browser only ever asks for `/`, and an unknown path should answer `404`.

### 5.2 The build script

`scripts/netlify-build.sh` runs on Netlify and can be run locally by its tests. It:

1. Stops if `CONTEXT` isn't `production`, so a preview turned on by mistake has nothing to publish.
2. Stops if a required setting is missing or wrong, naming the setting and never the value. `API_URL` must be `https://` and a host. The Clerk key must start with `pk_`, because everything named `VITE_…` ends up in the public bundle.
3. Runs `npm ci`, then `npm run build`, which includes the type check.
4. Writes `web/dist/_redirects` with the forwarding rule: `/api/*` to `API_URL`, without the `/api` prefix, status `200`.
5. Writes `web/dist/_headers` (5.6).

The address goes in at build time because the repo is public and `netlify.toml` can't read environment variables in its redirects.

### 5.3 Deploys

- Netlify builds `production`, never `main`. A build that fails publishes nothing, and the current site stays up.
- **Skip rule:** build only when `web/`, `.nvmrc`, `netlify.toml` or the two Netlify scripts changed. This saves credits on releases that change only the API.
- **When in doubt, build.** Netlify skips on exit code `0`. Without a build cache, its "previous commit" equals the current one, so a plain `git diff` finds no change and would skip the first deploy. The script must treat that case, and any git error, as "build".
- **Order:** both sides deploy from the same release, and either can finish first. For a few minutes a new web app may talk to the old API, or the reverse. So:
  - An API change must keep working with the web app that is already live.
  - A web change that needs a new route ships in a *later* release than the route.
- Turn off in the dashboard, since the docs show no way to do it in `netlify.toml`: Deploy Previews and branch deploys.

### 5.4 Waking the API

On the free plan the API sleeps after 15 minutes without traffic and takes about a minute to wake. Netlify stops waiting after 26 seconds. While the API wakes, Render can also answer with its own loading page instead of JSON.

**Rules**

- If the API hasn't answered in the last 10 minutes, the app calls `/ping` before anything else and repeats it until the answer is exactly `{"ping": "pong"}`. This applies on opening the app and on returning to an old tab.
- All other requests wait for that. Several requests share one wake-up.
- **The wait comes before asking Clerk for a session token.** A token lasts about a minute, so one fetched before the wake-up could expire during it, and the API would answer `401`.
- It gives up after 3 minutes and shows an error with a **Try again** button.
- **A write is never repeated automatically.** A request that timed out may still have been saved, and repeating a dump would create its items twice.
- If a write does time out, the text I typed stays on screen, and the message says it may have been saved.
- A successful answer that isn't JSON counts as an error. Today `web/src/lib/api.ts` turns it into an empty result.

**What I see:** a quiet message that the server is waking and it takes about a minute. It follows `DESIGN.md`, respects reduced motion, and appears only after a second or two, so an awake API never flashes it.

A dump through make.com can take up to 20 seconds, which fits within the 26 only when the API is already awake.

This is written in the web app, not in Netlify, so `make web-prod` benefits too. On the paid Render plan it simply never triggers.

### 5.5 Settings and where they live

| Setting | Kind | Where the value comes from |
|---|---|---|
| `VITE_CLERK_PUBLISHABLE_KEY` | Public, part of the bundle | Clerk dashboard |
| `API_URL` | Not secret, kept out of git and logs | Render dashboard, the service's address |
| `CLERK_AUTHORIZED_PARTIES` (on **Render**) | Not secret, kept out of git | Add the site's exact origin, with no trailing slash |

- **Netlify holds no secret:** no `API_KEYS`, no Clerk secret key, no make.com key.
- Don't mark `API_URL` as secret in Netlify. Its scanner fails a build when a secret's value appears in the output, and `_redirects` contains it.
- Only a person enters the values, as in EPIC-014 §5.6.
- `http://localhost:5173` stays an allowed origin while I use `make web-prod`. Question 3.
- The site's address isn't written in the repo.

### 5.6 Security headers and caching

The build script writes these for the site's own files:

| Header | Value |
|---|---|
| `Content-Security-Policy` | `default-src 'self'`, plus only what Clerk needs (below) |
| `Strict-Transport-Security` | One year |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `no-referrer`, unless Clerk sign-in needs more |
| `Permissions-Policy` | Camera, microphone and location off |
| `X-Robots-Tag` | `noindex` |

**Content policy**

- Clerk needs its own host (which the publishable key contains), `challenges.cloudflare.com`, `*.protect.clerk.com`, `img.clerk.com`, `blob:` workers and inline styles. Take the exact list from Clerk's docs when writing the ticket.
- `frame-ancestors 'none'`: no other site can embed the app.
- No `'unsafe-inline'` or `'unsafe-eval'` for scripts.
- Start with `Content-Security-Policy-Report-Only`. Enforce it once sign-in, sign-out and every screen work with no violation in the browser console.

**Caching**

- Files in `/assets/` have a hash in their name, so browsers keep them for a year. `index.html` is always checked again, so a release shows up on the next load.
- **Netlify may cache forwarded answers**, and its header rules don't apply to them. The API must therefore send `Cache-Control: no-store` itself. Today only `/ready` does. This is a small change in the API, applied once for every route.

### 5.7 Sign-in

The site uses the current Clerk development instance. Clerk's docs allow it on a `*.netlify.app` address, with limits:

- Clerk calls development instances "more relaxed" in security and "not suitable for production workloads". One example is that part of the session travels in the address bar.
- Google's consent screen shows a Clerk development domain.
- There is a limit of 100 users. Sign-up is restricted, so this doesn't matter.

What still protects the data: the API accepts only my user ID, only from the listed origins, and checks each token's signature.

**Moving to a Clerk production instance later** needs a domain I own, DNS records and my own Google sign-in credentials. No user is copied, so I get a new user ID. On Render, `CLERK_JWT_PUBLIC_KEY`, `CLERK_ALLOWED_USER_IDS`, `ADMIN_USER_IDS` and `CLERK_AUTHORIZED_PARTIES` all change, together with the key in Netlify. It gets its own ticket.

### 5.8 Health check

The hourly check from EPIC-014 (BE-133) gains two steps, after the API passes:

1. The site's `/` answers `200` with the app's page.
2. The site's `/api/ping` answers `{"ping": "pong"}`, which proves the forwarding works.

The same rules apply: no key, the site's address is an Actions secret, and it never appears in the log.

### 5.9 Recovery

- **Bad deploy:** publish an earlier deploy in Netlify. It is immediate and uses no credits.
- **Then stop it coming back:** the next release replaces the rolled-back version, so lock the deploy until the fix is ready.
- A rollback restores the API address and headers from that build too. If `API_URL` changed since then, build again instead.
- Netlify's free plan deletes old deploys after 30 days.
- **Netlify is down or out of credits:** use `make web-prod`.

### 5.10 Run book

`runbooks/netlify-production.md` covers the first deploy, changing a setting, a failed build, rolling back, a paused site, and what to check when sign-in fails. The Render run book links to it, and "How to release" gains the Netlify half.

## 6. Security and privacy

- Every endpoint still needs credentials. This epic adds no public route.
- **The site itself is public.** Anyone who finds the address can load the sign-in screen and the app's code, but no data. They can also wake the API and use up its free hours, so the address isn't shared.
- **Netlify can see my traffic.** Forwarded requests carry my session token and my data through its servers. Tokens are short-lived, but this is one more company to trust. The alternative is question 2.
- Turn on two-factor sign-in for Netlify first: whoever controls the site can change the code that runs in my browser.
- Netlify's GitHub access is limited to this one repository.
- Build logs never contain the API's address. Check in Netlify who can see them, because the repo is public.
- Every deploy keeps its own permanent address. Those origins aren't in `CLERK_AUTHORIZED_PARTIES`, so the API answers them with `401`.

## 7. Epic acceptance criteria

**Deploys**

- [ ] Merging into `main` deploys nothing; a release to `production` deploys the site.
- [ ] The first deploy builds, even though there is no earlier commit to compare with.
- [ ] A release that changes only `api/` doesn't build the site, and one that also changes `web/` does.
- [ ] A type error or a missing setting fails the build, and the previous site stays up.
- [ ] The build uses the exact Node version in `.nvmrc`.
- [ ] A pull request creates no preview site.

**Using it**

- [ ] I can sign in on my phone and on a computer, and every screen loads.
- [ ] Reading, creating, editing and deleting all work through the site (`GET`, `POST`, `PATCH`, `PUT`, `DELETE`).
- [ ] After 20 idle minutes, opening the app shows the waking message and then my data, with no error.
- [ ] After 20 idle minutes in an open tab, sending a dump creates its items exactly once.
- [ ] With the API stopped, the app gives up after 3 minutes and offers **Try again**.

**Security**

- [ ] `/api/bills` through the site answers `401` without credentials.
- [ ] A Google account that isn't mine can't get in.
- [ ] Signing in on a deploy's permanent address gets `401` from the API.
- [ ] The API's address and any secret are absent from the bundle, the build log and the git history. `/_redirects` and `/_headers` aren't served.
- [ ] The content policy is enforced, and using every screen reports no violation.
- [ ] API answers carry `Cache-Control: no-store`, and Netlify never serves one from its cache.

**Operating it**

- [ ] The hourly check covers the site and fails when forwarding is broken.
- [ ] One rollback has been rehearsed with the run book.

## 8. Ticket breakdown

Unfolded on 2026-12-29. The Netlify scripts are backend tickets, like the rest of the infra.

| # | Ticket | What it does | Depends on |
|---|---|---|---|
| 1 | [BE-161-stop-caching-api-answers](../tickets/archived/backend/BE-161-stop-caching-api-answers.md) | Every API answer says `Cache-Control: no-store` | none |
| 2 | [BE-162-prove-netlify-forwards-requests](../tickets/archived/backend/BE-162-prove-netlify-forwards-requests.md) | You test forwarding with a throwaway site (**human**) | BE-132-launch-production-on-render |
| 3 | [FE-072-reject-non-json-answers](../tickets/archived/frontend/FE-072-reject-non-json-answers.md) | A successful answer that isn't JSON becomes an error | none |
| 4 | [FE-073-build-api-wake-gate](../tickets/archived/frontend/FE-073-build-api-wake-gate.md) | Repeats `/ping` until the API answers, shares one wake-up, gives up after 3 minutes | none |
| 5 | [FE-074-wake-api-before-requests](../tickets/archived/frontend/FE-074-wake-api-before-requests.md) | Every API call waits for the gate before asking for a token | FE-072-reject-non-json-answers, FE-073-build-api-wake-gate |
| 6 | [FE-075-design-waking-notice](../tickets/archived/frontend/FE-075-design-waking-notice.md) | The waking and gave-up messages, from props only | none |
| 7 | [FE-076-show-waking-notice](../tickets/archived/frontend/FE-076-show-waking-notice.md) | Connects the notice; **Try again** loads what failed | FE-074-wake-api-before-requests, FE-075-design-waking-notice |
| 8 | [FE-077-warn-entry-may-be-saved](../tickets/archived/frontend/FE-077-warn-entry-may-be-saved.md) | A dump or new bill without a clear answer says it may be saved | FE-074-wake-api-before-requests |
| 9 | [BE-163-write-netlify-build-script](../tickets/archived/backend/BE-163-write-netlify-build-script.md) | Checks the settings, builds, writes the forwarding rule | none |
| 10 | [BE-164-skip-api-only-web-builds](../tickets/archived/backend/BE-164-skip-api-only-web-builds.md) | Builds only when the web app may have changed | none |
| 11 | [BE-165-add-web-security-headers](../tickets/archived/backend/BE-165-add-web-security-headers.md) | Security headers, with the content policy only reporting | BE-163-write-netlify-build-script |
| 12 | [BE-166-describe-netlify-site-in-code](../tickets/archived/backend/BE-166-describe-netlify-site-in-code.md) | `netlify.toml`, and a test that it holds no address or secret | BE-163-write-netlify-build-script, BE-164-skip-api-only-web-builds |
| 13 | [BE-167-write-netlify-run-book](../tickets/archived/backend/BE-167-write-netlify-run-book.md) | Run book: first deploy, settings, undoing, a paused site | BE-165-add-web-security-headers, BE-166-describe-netlify-site-in-code |
| 14 | [BE-168-launch-web-app-on-netlify](../tickets/backend/BE-168-launch-web-app-on-netlify.md) | You do the first deploy and check it (**human**) | BE-132-launch-production-on-render, BUG-006-production-accepts-direct-pushes, BE-161-stop-caching-api-answers, BE-162-prove-netlify-forwards-requests, BE-167-write-netlify-run-book, FE-076-show-waking-notice, FE-077-warn-entry-may-be-saved |
| 15 | [BE-169-enforce-content-policy](../tickets/backend/BE-169-enforce-content-policy.md) | The content policy blocks instead of reporting | BE-168-launch-web-app-on-netlify |
| 16 | [BE-170-check-site-every-hour](../tickets/backend/BE-170-check-site-every-hour.md) | The hourly check covers the site and its forwarding | BE-133-check-production-every-hour, BE-168-launch-web-app-on-netlify |
| 17 | [BE-171-practice-web-rollback](../tickets/backend/BE-171-practice-web-rollback.md) | You undo a deploy with the guide (**human**) | BE-168-launch-web-app-on-netlify |

- **Can start now, in parallel:** BE-161, BE-163, BE-164, FE-072, FE-073 and FE-075.
- **Do BE-162 early.** It needs only the running API. If forwarding fails, BE-163 and BE-168 change to calling Render directly (question 2).
- **Useful even without Netlify:** FE-072 to FE-077 also fix `make web-prod` against a sleeping API.
- **Not ticketed on purpose:** my own domain and the Clerk production instance (needed before storing sensitive records), the paid Render plan, and preview sites.

## 9. Risks

- **Forwarding doesn't behave as assumed.** Netlify's docs don't say that it passes the `Authorization` header or methods other than `GET`. The first deploy checks this before anything else. If it fails, use the alternative in question 2.
- **A request takes longer than 26 seconds.** Only a slow dump comes close today. A longer job would need to run in the background.
- **Credits run out and the site is paused.** Mitigation: the skip rule, and grouping changes into fewer releases.
- **Clerk changes the hosts it needs, and the content policy blocks sign-in.** The run book says how to go back to report-only.
- **The web app and the API get out of step during a release.** Mitigation: the order rules in 5.3.
- **Netlify doesn't offer the exact Node version yet.** The build fails and the old site stays up. Change the version in its own ticket, as `CLAUDE.md` says.

## 10. Open questions (answer in place)

1. Which address, and therefore which Clerk instance?
   - Recommended: start on `*.netlify.app` with the current Clerk instance, then move to my own domain and a Clerk production instance before trusting the site with sensitive records.
   - Alternative: buy or use a domain now and do it once. It adds DNS, Google credentials and a new user ID to the first deploy.
   - Answer: Start on `*.netlify.app` with the current Clerk development instance. Move to my own domain and a Clerk production instance before storing sensitive records. (answered)
2. Should Netlify forward API calls, or should the browser call Render directly?
   - Recommended: forward. No CORS, and Render's address stays private.
   - Alternative: call Render directly. There is no 26-second limit and Netlify never sees my data, but the API needs CORS rules and its address becomes public in the bundle.
   - Answer: Forward through Netlify. (answered)
3. Once the site works, should `http://localhost:5173` stay an allowed origin in production?
   - Recommended: yes, because `make web-prod` is the fallback when Netlify is down. The risk is small: a token still has to be mine.
   - Answer: Yes, it stays, so `make web-prod` keeps working. (answered)
4. Is the wake-up wait acceptable on a phone, or should the API move to the paid plan ($7 a month) when the site goes live?
   - Recommended: start free and decide after two weeks of real use. The waking code is worth having either way, for restarts and slow deploys.
   - Answer: Start on the free plan and decide after two weeks of real use. (answered)
5. Are Deploy Previews off for good?
   - Recommended: yes. Turning them on safely needs a separate API and database.
   - Answer: Yes, off for good. (answered)
