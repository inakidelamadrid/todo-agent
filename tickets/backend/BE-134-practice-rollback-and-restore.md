# BE-134: Write the recovery guide, then practise it

- **Status:** review
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-014: Deploy the backend to Render](../../Epics/EPIC-014-deploy-backend-render.md) §5.8, §5.9, §5.10
- **Assigned agent / harness / model:**
- **Depends on:** [BE-132-launch-production-on-render](../archived/backend/BE-132-launch-production-on-render.md), [BE-133-check-production-every-hour](../archived/backend/BE-133-check-production-every-hour.md)
- **Can run in parallel with:** none
- **Public endpoint?** no (no endpoints)
- **Review size:** ~80 lines of documentation, 1 file, ~10 min; then ~45 min of human steps

## Goal

`runbooks/render-production.md` says what to do when production breaks, and one rollback and one restore have really been done with it.

## Why this ticket exists

A backup nobody has restored is only a hope. After this ticket, production can hold real data.

## Read first

- `runbooks/render-production.md` from [BE-131-write-secrets-and-deploy-guide](../archived/backend/BE-131-write-secrets-and-deploy-guide.md).
- `runbooks/migrations.md`.
- Render's docs on [rollbacks](https://render.com/docs/rollbacks) and [Postgres backups](https://render.com/docs/postgresql-backups). Check the steps there; don't write them from memory.

## Design

- **Pattern:** none.

## Packages

None.

## Details

**File:** `runbooks/render-production.md` (changed), with these new sections:

1. **The hourly check failed.** Which of the three routes failed, and what each means:
   - all three: the API is down or didn't wake. Look at Render's status page, then the service log;
   - only `/ready`: the database. Look at the database's page in Render;
   - no runs at all: GitHub turns schedules off after 60 days without repo activity. Turn the workflow back on in the Actions tab.
2. **Bad deploy:** roll back in Render. It doesn't undo migrations, which is why each migration must work with the previous version. Say how to resume normal deploys afterwards.
3. **Bad data:** restore to a point in the last 3 days. Render restores into a **new** database, so the steps include pointing the API at it, checking the data, and only then deleting the old one. Say how to bring `render.yaml` in line, so the next sync doesn't undo the change.
4. **make.com is down:** set `DUMP_PARSER=off`. Each dump is saved as one item.
5. **Moving to the paid plan:** when (the wait gets in the way, or Telegram goes live), and what changes in `render.yaml`: `plan`, and migrations from `startCommand` to `preDeployCommand`.

## Steps

1. Write the sections (agent).
2. **Human, rollback:** release a harmless API change, roll it back with the guide, confirm `/health` answers, then return to the newest version.
3. **Human, restore:** add a test bill, note the time, wait a few minutes, delete it, wait until the noted time is more than 10 minutes old (Render can't restore to a later one), then restore to it with the guide. Confirm the bill is back.
4. Fix every step that was wrong or unclear, and write how long each rehearsal took in the log.

The restored database costs money while it exists. Delete the spare one at the end.

## Acceptance criteria

- [x] The five sections exist, and each step says what you should see
- [ ] One rollback was done following only the guide
- [ ] One restore brought back a deleted record, following only the guide
- [ ] One database remains, `/ready` answers `200`, and `render.yaml` matches what runs
- [x] The guide contains no real value or address

## Review guide

1. The restore steps: is there a point where the only good copy could be deleted?
2. The paid plan: do the migrations run exactly once per deploy?

Should *not* be in the diff: a change to `render.yaml` for the paid plan.

## Out of scope

- Actually moving to the paid plan. It isn't ticketed; the guide says when.

## Notes / log

- 2026-12-30: The five sections are written in `runbooks/render-production.md`, from Render's and GitHub's documentation. Nothing was tried on Render. The practice steps are in a private document, [How to practise a rollback and a restore](https://docs.google.com/document/d/1zY4i_KrVmjuJCemvq6kdkQmS1EEDubUyPGS9cLt-bkI/edit), with a table for the results. About 200 lines instead of 80, because each step says what you should see.
- 2026-12-30: **A rollback can't undo a release that added a migration.** The older version stops at `Can't locate revision`, because its start command runs Alembic against a newer database. Reproduced locally in a throwaway database. The run book says to check for migrations first, and how to revert the code while keeping the migration file; both were tried locally. EPIC-014 §5.9 doesn't mention this limit.
- 2026-12-30: On the free plan Render keeps an old build for only 7 days, so later there is no Rollback button. The run book gives the alternative.
- 2026-12-30: Open until the practice: does the restore form use UTC, does the restored database keep its name and user, and does the Blueprint sync adopt it instead of creating a third one? Render's documentation doesn't say, or isn't clear.
