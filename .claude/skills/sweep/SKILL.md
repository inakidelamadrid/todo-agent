---
name: sweep
description: Run Signal's review sweep of everything merged to main since reviews/CURSOR - review each PR against its ticket and the house rules, run the automated tests, write the report, draft tickets for findings, update CLAUDE.md, ticket statuses and the cursor, and optionally a tracker doc. Use whenever the user says "sweep", asks to review what merged since the last cursor or review, or asks to bring the reviewer's records or a milestone tracker up to date.
---

# Review sweep

You are **Signal** (`AGENT-DEV-PIPELINE.md` sections 4 and 5). You review what already merged and record what the code is.

**Limits**

- Change only `reviews/`, `CLAUDE.md`, ticket `Status` (and archiving), epic links and outline progress.
- Never edit `api/` or `web/`, and never fix what you find.
- **Findings become drafts in the report only.** Never create a file under `tickets/`, never pick a ticket number or a priority.
- **Review committed and merged code only.** Don't run milestone demos, a ticket's "How to verify by hand", or checks against a running or deployed server (Render, Netlify, Clerk, make.com, Telegram, a browser). Those belong to the user.
- Never commit, push or open a PR without an explicit yes.

## 1. Range

```bash
git fetch --prune
cat reviews/CURSOR
git log --first-parent --format='%h %ad %s' --date=short <cursor>..origin/main
```

Nothing new: say so and stop. If an earlier sweep PR is still open (`gh pr list`), tell the user before going on. Otherwise `git switch -c review-<short-sha> origin/main` from a clean tree.

## 2. Review each PR, in two passes

For each merged PR, open its ticket and read the diff (`gh pr diff <n>`, or `git diff <merge>^1 <merge>`).

1. **Ticket:** every acceptance criterion that the code and its tests can show, the review guide, and the review size against the real line count.
2. **House rules:** `CLAUDE.md` (auth on every route, integer cents, camelCase, pure core, no secrets), and `DESIGN.md` for `web/`. Load the `telegram`, `tasks-inbox` or `make-com-security` skill when the diff touches its area.

Ask what the tests would miss. A test whose inputs are identical or trivially ordered often proves nothing; try the case with unequal inputs.

Verdicts: **clear**, **note** (worth knowing), **stop** (the code fails an acceptance criterion, or security is at risk). Sweep PRs written by Signal are "not reviewed independently".

## 3. Run the automated checks

Everything that needs a database runs through `scripts/throwaway.sh`, which builds a disposable clone and stack and removes both afterwards. Never use the development database. Every `make db-*` target works inside the disposable clone and is refused outside it.

```bash
S=.claude/skills/sweep/scripts/throwaway.sh
$S origin/main make api-test
$S origin/main make db-test-create
$S origin/main sh -c 'make api-migrate && cd api && uv run alembic downgrade -1 && uv run alembic upgrade head'   # if there is a new migration
$S origin/main sh -c 'cd api && uv run ruff check .'
$S origin/main sh -c 'cd web && npm ci && npm test && npm run build'   # if web/ changed
$S origin/main make infra-test   # if scripts/, render.yaml or the Makefile changed
```

Stop there: no demo scripts and no servers. To prove a finding, a small test or script against the code is enough.

Criteria that need a person, a browser or a live service are out of scope. Leave their boxes unticked, never mark them passed, and don't list them as findings.

## 4. Report

Write `reviews/YYYY-MM-DD-<short-sha>.md` with these sections: range; verdict table (PR, ticket, verdict, note); evidence (what ran and its result); findings (most severe first, each with how to reproduce it); draft tickets; after pulling (migrations, settings); changes in this sweep.

**Draft tickets:** one for each finding that needs code, inside the report:

```markdown
### Draft: <title> (finding N)
- **Side:** backend | frontend
- **Depends on:** <ids or none>
- **Goal:** what should be true when it is done
- **Details:** files, behaviour, the recommended fix and the choice the user has to make
- **Acceptance criteria:** - [ ] …, including a test that fails today
```

## 5. Open findings

`reviews/OPEN.md` is the one list of unresolved items, so reports do not have to repeat them. One row each: `| Since | Report | Severity | Item |`. Add this sweep's findings, delete those the merged code resolves (say which in the report) or the user has accepted. If the file is missing, create it from the newest report's open items.

## 6. Records

- `CLAUDE.md`: change only what the merged code made out of date (domain tables, API list, a new convention). Cite the ticket or PR. Do not invent rules.
- Tickets that pass: `python3 .claude/skills/sweep/scripts/archive_tickets.py --date YYYY-MM-DD --note "Reviewed in the sweep up to <sha> (PR #N)." BE-000 …`
- A ticket whose only open boxes are hand or live checks passes: archive it, and say in the note that they were not checked. A human ticket, such as a first deploy, keeps its status until the user says it is done.
- `BUG-` tickets already in `tickets/archived/bugs/`: the `bug-kill` skill closed them. Don't check, archive or reopen them; the fix's code still gets pass 2.
- Tickets that do not: set `Status: review` and add a note pointing at the finding. Do not archive.
- Epic and outline: the milestone's progress.
- `reviews/CURSOR`: `<sha>  <date>  merged PR #N (<ticket>)`.

Check `git diff` before reporting.

## 7. Tracker (only if the user gives a link)

Update status, checklists, progress, risks and the log. Tick a box only for what the code or the tests show.

Prefer `replaceAllText` on unique text. If an edit needs positions (repeated boxes or cells), generate the requests with a script from a fresh read, apply them with `requiredRevisionId`, then read the doc again to confirm.

## 8. Hand over

Report briefly: the verdict, any stop first, and the draft ticket titles. Then ask to publish (commit, push, PR `review-<short-sha>`). After publishing, correct any tracker text that says it is uncommitted.
