---
name: bug-kill
description: Take a bug from report to archive, in the Mantis bug tracker on Google Drive and in tickets/bugs. Modes - "report" writes the Drive bug report and the BUG ticket, "verify" checks in a browser that the bug is gone, "close" archives a closed ticket and its Drive report. Use for /bug-kill, and whenever the user asks to report, file or log a bug, check that a bug is fixed, or close or archive a BUG ticket.
argument-hint: report <what is wrong> | verify BUG-000 | close BUG-000
---

# bug-kill

The first argument is the mode: `report`, `verify` or `close`. If it is missing and the request doesn't make it clear, ask which one.

**Only `verify` may use browser tools.** `report` and `close` work from the code, the tests, git and the Drive and Docs connectors. If one of them seems to need a browser, say so and suggest `verify`.

| Drive item | ID |
|---|---|
| Folder "Mantis (Bug tracker)" | `136tpTXnqvlArmbrT23bRQhinJcG-LoTt` |
| "Archived", inside it | `1FZvMAMWjIFlGrDUTBzCjaq2S5Xgbq13G` |
| "Bug Tracking and Resolution Template" | `1q-l9cwhkyTrlBr60KFR0T0evbAQ1f95QdJiF3Zkhbng` |
| "styleguide" | `1q9oIt5sXtwpg8fNCwyHBNfWOLPXDcSTJVdwv1mha8cs` |

**Approval.** Calling a mode approves the Drive changes it describes, for that bug only. Commits, pushes and pull requests always need their own yes. Never change the template or the styleguide.

**Repository changes** start from a clean tree and a fresh `origin/main`, on a branch: `idelamadrid/BUG-000-report` for `report`, `idelamadrid/BUG-000-close` for `verify` and `close`, which share it. If the tree has other work in it, stop and say so.

## report

1. **Gather.** What happens, what should happen, how to reproduce it, where (environment, commit), and the evidence. Read the code to find the cause and the workspace (`frontend` or `backend`). Ask only for what you can't find. Mark a cause you haven't proved as a hypothesis. Priority (5 to 1) belongs to the user: if they didn't give one, ask.
2. **Look for a duplicate** in `tickets/bugs/`, `tickets/archived/bugs/` and the Drive folder. If there is one, stop and show it.
3. **Pick the number:** the highest `BUG-` number plus one, counting both ticket folders on `origin/main`, remote branches, open pull requests (`gh pr list`) and titles in the Drive folder and "Archived". A number that is only on a branch is taken.
4. **Write the Drive report.**
   - Read the template and the styleguide each time, because the user may edit them. If they disagree with this file, they win.
   - Copy the template with `copy_file` into the Mantis folder, titled `BUG-000: <title>`. A copy keeps the fonts and heading styles, and lets this connector move the file later.
   - Fill it in (see below).
5. **Write the ticket** `tickets/bugs/BUG-000-short-title.md`, in the format below.
6. **Hand over:** the doc link, the ticket path, and what is still unknown. Then ask to publish.

### Filling in the report

The template is a finished example about BUG-006, not a blank form. Anything left over becomes a false statement about the new bug, including four "Passed" checks and a sign-off.

- Replace the title, the subtitle and every value. Keep the headings, their order, the table labels and the bold labels in lists.
- Put one line under the subtitle: `Author: … | Last updated: YYYY-MM-DD | Version: 1.0`.
- **Priority:** ticket 5 is `P1 - Urgent`, 4 `P2 - High`, 3 `P3 - Normal`, 2 `P4 - Low`, 1 `P5 - On hold`. **Status:** `Open`.
- Empty chips (person, date, file) read as a private-use character. Replace them with plain text. Write `Unassigned`, `Not set` or `Not known yet` rather than guess.
- **Section 5:** the cause, or `Hypothesis: …`. **Section 6:** the proposed fix, `No pull request yet`, and how to retest. Write the retest steps so that `verify` can follow them.
- **Section 7:** one row per acceptance criterion, status `Not verified`, no name and no date. Replace the "Passed" dropdowns with text, because "Passed" is their only option. A row you add copies the dropdown and chips of the row above it, so replace those too. Final status `Not verified`; sign-off fields `Pending`.
- Never paste a key, token, webhook address or personal data from a log. Write `[removed]`.

Edits need positions, so generate the requests with a script from a fresh `read_doc`, from the bottom of the document up, and send them with `requiredRevisionId`. The command log is a code block whose end marker sits at the start of the next heading: read the document again after editing it.

Then run the bundled script on fresh `read_doc` results saved as JSON files in the scratchpad:

```bash
S=.claude/skills/bug-kill/scripts/bug_doc.py
python3 $S style copy.json                    # prints the requests for the styleguide's tables, badges and subtitle
python3 $S leftovers template.json copy.json  # lists example text still in the copy; exits 1 if there is any
```

Send the `style` requests with `update_doc`. Text that replaces a chip or a dropdown can come out black: clear its `foregroundColor` with an empty `textStyle`. Fix every leftover, except a line that is really true of this bug.

Finish by exporting the document as a PDF (`download_file_content`) and reading it from top to bottom. `read_doc` doesn't show the header rows' colours even when they are there, so only the PDF shows how it really looks.

If a Drive step fails, keep the ticket, say what is missing in the document, and give its link. Don't make a second copy.

### Ticket format

```markdown
# BUG-000: <what is wrong, as a statement>

- **Status:** todo
- **Priority:** N (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend | frontend
- **Epic:** [EPIC-000: …](../../Epics/….md), or none
- **Assigned agent / harness / model:**
- **Depends on:** none
- **Bug report:** [BUG-000 in Mantis](<doc link>)
- **Public endpoint?** no
- **Review size:** ~N lines, N files, ~N min

## What is wrong

## Goal

## Details

## Acceptance criteria

- [ ] A test that … (fails today)
- [ ] Tests pass (`make api-test`, or `make web-test` and `make web-build`)

## How to verify by hand

## Notes / log
```

The `Bug report` line is how `verify` and `close` find the document. Keep the ticket short and leave the long evidence in the report.

## verify

Checks that the bug is gone, in a browser. Calling `verify` is the user's permission to use one, for this bug only.

1. **Read** the ticket's "How to verify by hand" and the report's retest steps. Check that the fix is merged into `origin/main` and that the app you are about to test includes it. If it isn't merged, stop.
2. **Choose the tool:** `claude-in-chrome` (load its skill first) or the Google webdev MCP (Chrome DevTools), whichever is connected. If neither is, say so and stop. Reading the code doesn't count as verifying.
3. **Choose the target.** Use the local app: `make api-dev db=test` and `make web-dev`. Only use production, or `make web-prod`, if the user says so, because everything changed there is real data. If a sign-in is needed, ask the user to do it. Stop any server you started.
4. **Follow the steps** that used to show the bug, then the expected behaviour, then one nearby case. Keep the evidence: what you did, what you saw, console errors. For a bug with nothing to see in a browser, run the retest commands instead and say that no browser was used.
5. **Record the result.**
   - **Gone:** tick the criteria you saw pass, set the ticket to `Status: done`, and log the date, commit, tool and result. In the report, set Status to `Resolved`, fill in the pull request, and in Section 7 mark only the rows you checked as `Passed`, with who and when. Run `style` again.
   - **Still there:** change no status. Log what you saw in the ticket and the report, tell the user, and don't close.
   - **Partly checked:** log it, leave the status alone, and list what is left.
6. **When it is gone,** go straight on to `close` for the same ticket, unless the user asked only to verify.

## close

1. **Check that it is closed.** Both must be true, otherwise stop, say which one isn't, and change nothing:
   - The ticket says `Status: done`.
   - The pull request with the fix is merged into `origin/main`. Read its diff: a pull request that only wrote the ticket also has the number in its title.

   `review` with a merged fix is not closed yet. Offer `verify`, or ask the user to confirm that it is done. Never set `done` just to get past this check.
2. **Archive the ticket.** This moves it to `tickets/archived/bugs/`, repairs links and adds the note:

   ```bash
   python3 .claude/skills/sweep/scripts/archive_tickets.py --date YYYY-MM-DD --note "Closed with bug-kill (fix: PR #N)." BUG-000
   ```

   If it is already archived, skip this step and go on to the document. Check `git diff` and `git status` afterwards.
3. **Archive the report.** Take the document from the ticket's `Bug report` line, or else search the Mantis folder for `BUG-000`. Check with `get_file_metadata` that its title has this number and that its parent is the Mantis folder, then move it with `update_file` and `parentId` set to "Archived".
   - Already in "Archived": nothing to do.
   - No document (tickets up to BUG-006 don't have one): say so. It doesn't block the close.
   - `canMoveItemWithinDrive` is false: this connector usually moves only files it made. Give the user the link and ask them to move it.
4. **Hand over:** the archived path, the document link, and anything that didn't move. Then ask to publish.

The sweep doesn't check these tickets again: it skips every `BUG-` ticket that is already in `tickets/archived/bugs/`.
