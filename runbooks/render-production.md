# Render Production Runbook

How to deploy the API to Render, release a new version, and change a secret
(EPIC-014). The steps live in one place, a private Google Doc that only Nacho
can open:

**[How to deploy the API to Render](https://docs.google.com/document/d/1rYr531_D3YxnKx1IC0KH9qG0zqrHX3jmIbO4hmyJwgg/edit)**

| Part | Use it to |
|---|---|
| A. First deploy | create the make.com scenario, the `production` branch and the Render services, then check them (BE-132) |
| B. Every release | release `main` with a push to `production`, and know when Render skips a deploy |
| C. Secrets and problems | add or replace a key, act on a leak, and fix common errors |

Change the steps there, not here. When `render.yaml` gains or loses a setting,
update the document too.

## Rules

- Only a person handles production values. They go from the password manager
  straight into Render, never into a chat, a ticket, a document or a file.
- An agent never asks for, prints or reads one.
- Production keys are always new, never copied from `api/.env`. The Clerk
  values are the same while production uses the current Clerk instance.
- Never push to `production` without a passing `make release-check`. The push
  hook doesn't ask for that record on `production`.
