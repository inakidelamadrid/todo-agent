# Render Production Runbook

How to deploy the API to Render, release a new version, and change a secret
(EPIC-014). The steps live in two private Google Docs that only Nacho can open:

| Guide | Use it to |
|---|---|
| **[How to release](https://docs.google.com/document/d/1VVNacOmkRFrV0o3jWdsTfnhRXXDaDys4UNbNHFIlrmE/edit)** | release `main` with a push to `production`, know when Render skips a deploy, and act when a deploy fails |
| **[How to deploy the API to Render](https://docs.google.com/document/d/1rYr531_D3YxnKx1IC0KH9qG0zqrHX3jmIbO4hmyJwgg/edit)**, Part A: First deploy | create the make.com scenario, the `production` branch and the Render services, check them (BE-132), and use production from the local web app with `make web-prod` |
| The same guide, Part B: Secrets and problems | add or replace a key, act on a leak, and fix common errors |

Change the steps there, not here. When `render.yaml` gains or loses a setting,
update the deployment guide too.

## Rules

- Only a person handles production values. They go from the password manager
  straight into Render, never into a chat, a ticket, a document or a file.
- An agent never asks for, prints or reads one.
- Production keys are always new, never copied from `api/.env`. The Clerk
  values are the same while production uses the current Clerk instance.
- Never push to `production` without a passing `make release-check`. The push
  hook doesn't ask for that record on `production`.
