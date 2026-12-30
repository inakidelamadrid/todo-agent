# Render Production Runbook

How to deploy the API to Render, release a new version, change a secret, and
recover when production breaks (EPIC-014).

**Something is broken now?** Go to [Recovery](#recovery).

The everyday steps live in private Google Docs that only Nacho can open:

| Guide | Use it to |
|---|---|
| **[How to release](https://docs.google.com/document/d/1VVNacOmkRFrV0o3jWdsTfnhRXXDaDys4UNbNHFIlrmE/edit)** | release `main` with a pull request to `production`, know when Render skips a deploy, and act when a deploy fails |
| **[How to protect production on GitHub](https://docs.google.com/document/d/1Clu8Yj0OP31Ty4A79kHydN3WnF7mv00f0KS5S-h0gOc/edit)** | set up the GitHub ruleset that refuses a direct push, and check that it works |
| **[How to deploy the API to Render](https://docs.google.com/document/d/1rYr531_D3YxnKx1IC0KH9qG0zqrHX3jmIbO4hmyJwgg/edit)**, Part A: First deploy | create the make.com scenario, the `production` branch and the Render services, check them (BE-132), and use production from the local web app with `make web-prod` |
| The same guide, Part B: Secrets and problems | add or replace a key, act on a leak, and fix common errors |
| **[How to practise a rollback and a restore](https://docs.google.com/document/d/1zY4i_KrVmjuJCemvq6kdkQmS1EEDubUyPGS9cLt-bkI/edit)** | rehearse sections 2 and 3 below, with no real data at risk |
| **[Netlify production](netlify-production.md)** | the web app's half of a release, its settings, and undoing a deploy |

The web app talks to this API through Netlify: the site's exact origin belongs
in `CLERK_AUTHORIZED_PARTIES` (comma-separated, no trailing slash, keep
`http://localhost:5173`). That step is in the Netlify guide's first deploy.

Change those steps there, not here. The recovery steps are the opposite: this
file is the original, so fix them here first. When `render.yaml` gains or loses a setting,
update the deployment guide too.

## Rules

- Only a person handles production values. They go from the password manager
  straight into Render, never into a chat, a ticket, a document or a file.
- An agent never asks for, prints or reads one.
- Production keys are always new, never copied from `api/.env`. The Clerk
  values are the same while production uses the current Clerk instance.
- Release only with a pull request from `main` to `production`. GitHub and the
  push hook refuse a direct push.
- Run `make release-check` on the commit you release, and merge with
  `gh pr merge <number> --merge --match-head-commit <commit>`. GitHub doesn't
  check that the tests passed; this command only refuses if `main` has moved.

## Recovery

| What you see | Go to |
|---|---|
| An email that the hourly check failed, or the app doesn't load | [1. The hourly check failed](#1-the-hourly-check-failed) |
| It broke right after a release | [2. Bad deploy](#2-bad-deploy) |
| Records are missing or wrong | [3. Bad data](#3-bad-data) |
| Dumps fail or arrive as one item | [4. make.com is down](#4-makecom-is-down) |

Checked against Render's documentation on 2026-12-30. The steps marked
**(not tried yet)** depend on something the documentation doesn't settle.

To check production at any time, run the first line by itself and paste the
API's address, with no slash at the end:

```bash
read -r PRODUCTION_API_URL
export PRODUCTION_API_URL
make health-check
```

**You should see:** `production healthy (version …)`. A sleeping API needs about
a minute.

### 1. The hourly check failed

1. On GitHub, open **Actions → production health** and the failed run. The last
   `try` line names each route that was wrong.
2. Run it again with **Run workflow**. **You should see** it pass if the problem
   was short. If it fails again:

| Wrong routes | Meaning | Do this |
|---|---|---|
| All three | The API is down or didn't wake up | Look at [Render's status page](https://status.render.com), then **todo-agent-api → Events** and **Logs**. Broken since a release: section 2. Suspended: the 750 free hours are used up, so wait for next month or move to the paid plan (section 5) |
| Only `/ready` | The API runs but can't reach the database | Open **todo-agent-db**. **You should see** it as available. If it is suspended, the reason is on its page |
| `PRODUCTION_API_URL is not set`, or `must start with https://` | The check is misconfigured, not production | Correct the secret under **Settings → Secrets and variables → Actions** |

**No runs at all?** GitHub turns schedules off after 60 days without activity in
the repository. Open **Actions → production health** and click **Enable
workflow**. If the runs are there but skipped, set the variable
`PRODUCTION_HEALTH_ENABLED` to `true`.

### 2. Bad deploy

If the new deploy **failed**, the previous version is still answering: fix the
code and release again. Roll back only when the bad version is **live**.

**First, did the release add a migration?** The deploy list shows both commits:

```bash
git diff --stat <good commit> <bad commit> -- api/migrations/versions
```

- **No output:** roll back, below.
- **Any file: don't roll back, it can't work.** The start command runs the
  migrations, and the older version stops at `Can't locate revision`, because
  the database is ahead of it. Go to "Undo a release that had a migration".

**Roll back**

1. Open **todo-agent-api → Deploys**. Find the last good deploy and click
   **Rollback**, then **Rollback to this deploy**. **You should see** a new
   deploy that ends as live, without a build.
2. Run `make health-check`. **You should see** `production healthy`.

What to know about it:

- **It turns automatic deploys off.** The next release won't deploy by itself.
- **It brings back that deploy's settings too,** including old keys and the old
  database. Don't roll back to a deploy from before a replaced key or a restore.
- **No Rollback button?** On the free plan, Render keeps an old build for 7 days.
  Use **Manual Deploy → Deploy a specific commit** with the good commit. It
  builds again, uses today's settings, and also turns automatic deploys off.

**Go back to normal**

1. Fix the problem with a pull request, and release it.
2. Choose **Manual Deploy → Deploy latest commit**. **You should see** the new
   commit go live.
3. Only then, under **Settings**, set **Auto-Deploy** to **On Commit**. In the
   other order, Render might deploy the bad version again.

**Undo a release that had a migration**

Take the code back but keep the migration file, then release forward:

```bash
git switch main && git pull --ff-only && git switch -c undo-bad-release
git revert --no-commit -m 1 <merge commit of the bad pull request>
git restore --source=HEAD --staged --worktree api/migrations/versions
git status --short
```

**You should see** the reverted files, and none in `api/migrations/versions`.
Commit, open a pull request and release. The old code works with the new tables,
because every migration must work with the previous version.

Do it soon, also when the deploy failed *after* its migrations ran. The version
still answering can't start again once it sleeps or restarts.

### 3. Bad data

Render can restore the database to any moment in the last **3 days**, except the
last 10 minutes. It restores into a **new** database and leaves the old one
alone. The new one costs about $6 a month while both exist.

**Never delete the old database before step 7.** Until then you can always go back.

1. **Stop using the app.** Write down the last moment when the data was right, in
   UTC (`date -u`; Mexico City is UTC−6). Copy anything you added after it: the
   restored database won't have it.
2. Open **todo-agent-db → Recovery** and click **Restore database**. Name it
   `todo-agent-db-2` (then `-3`, and so on), choose the moment, set **Copy
   Existing Settings** to **Yes** and click **Start Recovery**. Check whether the
   form shows UTC or local time. **You should see** the new database become
   **Available**.
3. On the new database's **Info** page, compare it with the old one. **You should
   see** the same region, PostgreSQL version, database name and user
   (`todo_agent`), and no allowed addresses. **If the database name or user is
   different, stop:** `render.yaml` must say the same, and neither can change
   later. **(not tried yet)**
4. Point the API at it in `render.yaml`. Don't edit `POSTGRES_*` in Render: the
   next sync would undo it, and you would be copying a password.

   ```bash
   git switch main && git pull --ff-only && git switch -c use-restored-database
   OLD_DB=todo-agent-db NEW_DB=todo-agent-db-2
   sed -i '' "s/name: $OLD_DB\$/name: $NEW_DB/" render.yaml
   grep -c "name: $NEW_DB\$" render.yaml
   make infra-test
   ```

   **You should see** `6` (five settings and the database), and the tests pass.
   Open a pull request, merge it and release.
5. Open the Blueprint in Render. **You should see** a successful sync, and
   **exactly two** databases in the dashboard. Render says it applies the file to
   an existing database with that name. **(not tried yet)** If there is a third
   one, it is empty: go to "Go back to the old database".
   Then open **todo-agent-api → Events**. **You should see** a new deploy go live.
   If there is none, choose **Manual Deploy → Deploy latest commit**.
6. Check all of these:
   - `make health-check` says `production healthy`.
   - `POSTGRES_HOST` under **todo-agent-api → Environment** is the host name on
     the **new** database's Info page.
   - The app (`make web-prod`) shows the lost records, and the newest ones from
     before the chosen moment.
7. **Delete the old database,** only when everything in step 6 is true. After a
   real incident, use the app for a day first. **Deleting also deletes its
   backups.** Open the **old** database, read its name again, and click **Delete
   Database** at the bottom of its **Info** page.
8. Click **Manual sync** on the Blueprint's page. **You should see** one database
   left, and `make health-check` still passes.

**Wrong moment?** Before step 4, delete the *new* database and restore again.

**Go back to the old database** (any time before step 7): revert the pull request
from step 4 and release. `render.yaml` names the old database again, and the API
returns to it.

### 4. make.com is down

1. In **todo-agent-api → Environment**, set `DUMP_PARSER` to `off` and choose
   **Save and deploy**.
2. Send a dump with two things in it. **You should see** one item with the whole
   text. Nothing is lost, but you split it yourself.
3. When make.com works again, set it back to `make`, choose **Save and deploy**
   and send the dump again. **You should see** two items.

`render.yaml` also sets `DUMP_PARSER`, and the next sync puts `make` back. If it
must stay off for longer, change the file too.

### 5. Moving to the paid plan

**When:** the wait for a sleeping API gets in the way, or Telegram goes live. The
cheapest plan was $7 a month on 2026-12-30: check
[Render's prices](https://render.com/pricing) first.

Change `todo-agent-api` in `render.yaml`, all in one pull request:

```yaml
    plan: 0.5c-512mb # was: free
    preDeployCommand: uv run --no-sync alembic upgrade head
    startCommand: uv run --no-sync uvicorn app.main:app --host 0.0.0.0 --port $PORT
```

- **Take the migrations out of `startCommand`** when you add `preDeployCommand`,
  so they run once per deploy and not again at every start. Update the comment
  above it too.
- After the release, **you should see** the migrations in the log before the start
  command, and not after it. After 20 idle minutes, the API answers at once.
- The hourly check stays. The rule about migrations in section 2 stays too,
  because a rollback runs the old version's `preDeployCommand`.
