#!/usr/bin/env python3
"""Set tickets to done, move them to tickets/archived/ and repair links.

Usage: archive_tickets.py --note "Reviewed in the sweep up to abc1234." BE-103 BE-104
Run from anywhere inside the repository. Nothing is committed.
"""

import argparse
import os
import re
import subprocess
from pathlib import Path

LINK = re.compile(r"\]\(([^)\s#]+)(#[^)\s]*)?\)")


def git(root: Path, *args: str) -> str:
    return subprocess.run(
        ["git", "-C", str(root), *args], check=True, capture_output=True, text=True
    ).stdout


def find_ticket(root: Path, ticket: str) -> Path:
    side = {"BE": "backend", "FE": "frontend", "BUG": "bugs"}.get(ticket.split("-")[0])
    found = sorted((root / "tickets" / str(side)).glob(f"{ticket}-*.md"))
    if len(found) != 1:
        raise SystemExit(f"{ticket}: expected one open ticket, found {len(found)}")
    return found[0]


def relink(text: str, old_file: Path, new_file: Path, moves: dict) -> str:
    """Return text with relative links still pointing at the same targets."""

    def replace(match: re.Match) -> str:
        link, anchor = match[1], match[2] or ""
        if "://" in link or link.startswith(("mailto:", "/")):
            return match[0]
        target = Path(os.path.normpath(old_file.parent / link))
        if target not in moves and old_file == new_file:
            return match[0]
        moved = moves.get(target, target)
        return f"]({os.path.relpath(moved, new_file.parent)}{anchor})"

    return LINK.sub(replace, text)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("tickets", nargs="+")
    parser.add_argument("--note", required=True)
    parser.add_argument("--date", required=True, help="YYYY-MM-DD")
    args = parser.parse_args()

    root = Path(git(Path.cwd(), "rev-parse", "--show-toplevel").strip())
    moves = {}
    for ticket in args.tickets:
        old = find_ticket(root, ticket)
        moves[old] = root / "tickets" / "archived" / old.parent.name / old.name

    # Every ticket is checked before the first one changes.
    updated = {}
    for old in moves:
        text, count = re.subn(
            r"(\*\*Status:\*\*).*", r"\1 done", old.read_text(), count=1
        )
        if not count:
            raise SystemExit(f"{old.name}: no Status line")
        updated[old] = f"{text.rstrip()}\n- {args.date}: {args.note}\n"

    for name in git(root, "ls-files", "-z", "*.md").split("\0"):
        if not name:
            continue
        old_file = root / name
        new_file = moves.get(old_file, old_file)
        before = updated.get(old_file) or old_file.read_text()
        after = relink(before, old_file, new_file, moves)
        for old, new in moves.items():
            after = after.replace(
                str(old.relative_to(root)), str(new.relative_to(root))
            )
        if old_file in moves or after != before:
            old_file.write_text(after)
            print("updated", name)

    for old, new in moves.items():
        new.parent.mkdir(parents=True, exist_ok=True)
        git(root, "mv", str(old), str(new))
        print("archived", new.relative_to(root))


if __name__ == "__main__":
    main()
