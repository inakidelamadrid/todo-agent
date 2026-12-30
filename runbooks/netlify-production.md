# Netlify Production Runbook

How the web app reaches Netlify, and how the site's address and settings are
handled (EPIC-016).

The everyday steps live in a private Google Doc that only Nacho can open:

**[How to deploy the web app to Netlify](https://docs.google.com/document/d/1SFEemskYGJqdxtDhVgSeC_UA7_4hSJskFkSaIkA4C-M/edit)**

Every release, API and web app together, follows "How to release", linked from
the [Render run book](render-production.md). Change the steps in the guides,
not here, and ask Nacho first.

The guide covers, in order:

1. Before you start: two-factor sign-in on Netlify, the 300 monthly credits,
   what uses them, and what a paused site means.
2. First deploy: connect GitHub to this repository only; production branch
   `production`; Deploy Previews off; branch deploys off; the two settings
   the build script reads; who can see the deploy logs; the site's origin
   added on Render.
3. Releasing: the same release as the API, and a skipped build can be right.
4. Changing a setting: it takes effect only after a new build.
5. A failed build: the reason is in its log; the old site is still up.
6. Undoing a deploy: publish an earlier one, then lock it so the next release
   doesn't replace it; unlock after the fix.
7. A paused site, or Netlify down: `make web-prod`.
8. Sign-in fails: what the browser shows, mapped to its cause.

## Rules

- Only a person handles production values. They go from the password manager
  or the vendor's dashboard straight into Netlify's dashboard, never into a
  chat, a ticket, a document or a file.
- An agent never asks for, prints or reads one.
- **The site's address never appears in the repo, the build log or the app
  bundle.** Anyone who finds the address can wake the API and use its free
  hours, so the address isn't shared either.
- `API_URL` is not marked secret in Netlify: Netlify fails a build when a
  secret's value appears in the output, and `_redirects` contains it.
- `netlify.toml` is the build's source of truth; settings in it win over the
  dashboard. Branch settings (the production branch, Deploy Previews, branch
  deploys) live only in the dashboard.
- Changes to the site's settings take effect only after a new build.
- Netlify deletes deploys older than 30 days; the currently published one and
  the most recent successful ones survive.

## Files

| File | What it does |
|---|---|
| `netlify.toml` | The one `[build]` section: command, publish, ignore. Tested by `scripts/tests/netlify-site.test.sh` |
| `scripts/netlify-build.sh` | Checks the settings, builds, writes `web/dist/_redirects` and `web/dist/_headers` |
| `scripts/netlify-ignore.sh` | Skips a build only when the web app certainly didn't change |
| `scripts/netlify-headers.sh` | The security headers; the content policy is report-only until BE-169 |

When the build script gains or loses a setting it checks, update the guide
too. The forwarding was proven in BE-162, before any of this was written.
