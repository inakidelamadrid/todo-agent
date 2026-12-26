---
name: make-com-security
description: Keep webhook addresses, keys and personal labels out of the make.com code in integrations/make, and give its connections, webhooks and modules generic names. Load before opening or reviewing any pull request that touches integrations/make, after exporting or editing a make.com blueprint, and whenever the user asks whether something from make.com is safe to publish.
---

# make.com security

The repository is public. Once a secret is pushed it has leaked, even if the pull request is never merged. Check **before** the push.

## Rules

1. **Never** commit or publish a webhook address, a webhook key, a Claude key or any other credential. This covers code, blueprints, tickets, commit messages, pull request text, screenshots and comments.
2. **Never** print a secret you find: not in chat, not in a report, not in a command. Say the file, the line and the kind only.
3. **Never** weaken the check to get a push through (no skipping the hook, no loosened pattern). If a finding is wrong, show Nacho the place and the kind, and let Nacho decide.

## Steps

1. Run the check from the repository root:

   ```bash
   python3 .claude/skills/make-com-security/scripts/check_make_com.py --all
   ```

   It reads every commit on the branch, uncommitted changes and all of `integrations/make/`. Exit code 0 is clean, 1 means findings, 2 means it could not check: treat 2 as a failure.
2. Fix the labels, if any are reported, by adding `--fix`. It changes only labels in `blueprints/*.json`.
3. Do the manual review below.
4. Run the check again, then `make api-test` (it has its own blueprint test).
5. Report: clean or not, labels changed, and what Nacho must rename in make.com.

## Generic labels

| What | Label | Example |
|---|---|---|
| Connection or key | `<service>-<env>` | `anthropic-claude-dev` |
| Webhook | `<scenario>-webhook` | `parse-dump-dev-webhook` |
| Scenario | `<operation>_<env>` | `parse_dump_dev` |
| Module | what it does, with no person, company or account | `Escape for content` |

The script sets the first two. Name modules yourself: give each one without a name a short one that says its role.

A label fixed only in the repository comes back with the next export. Ask Nacho to rename the connection and the webhook in make.com too. Don't change anything in make.com without a yes.

Webhook and connection **ids** (plain numbers) may stay. They give no access without the make.com account.

## Manual review

The script can't judge these:

- **Images:** open every image the branch adds or changes. Look for an address, a key, an email, an account name or a real dump.
- **Data:** prompts, examples and test dumps are made up. No real names, amounts or messages.
- **Scenario settings:** `metadata.scenario.confidential` is `true`, and the only connections are the ones the ticket names.
- **Pull request text:** the title, the description and any body file contain no address, key or run link.

## If a secret was found

- **Not pushed yet:** remove it from the file **and** from the commit that added it. A later commit that deletes it is not enough, because the branch history still has it. Ask Nacho before rewriting commits.
- **Already pushed:** treat it as leaked. Tell Nacho at once to replace it in make.com or the Claude Console: a new webhook address, a new webhook key or a new Claude key. Deleting the branch or rewriting history does not undo a leak.

## What runs by itself

- **Claude Code hook** (`.claude/settings.json`): runs the check before every `git push` and `gh pr create`, blocks on a finding, and asks for this skill when the branch touches `integrations/make/`.
- **GitHub Action** (`.github/workflows/make-com-security.yml`): runs the check on every pull request that touches `integrations/make/`, whoever opened it. By then the branch is already public, so a failure there means "replace the secret".
- Other tools (pi, Gemini, a plain terminal) don't run the hook. Run step 1 by hand there before pushing.

After changing the script, run `python3 .claude/skills/make-com-security/scripts/test_check_make_com.py`.
