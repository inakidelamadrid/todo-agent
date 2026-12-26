#!/usr/bin/env python3
"""Check make.com code for leaked addresses, secrets and personal labels.

  check_make_com.py                 check the branch and integrations/make/
  check_make_com.py --fix           also rewrite blueprint labels to generic ones
  check_make_com.py --hook          Claude Code PreToolUse hook (JSON on stdin)

Reports the file, line and kind of a finding, NEVER the value. Standard library only.
Exit codes: 0 clean, 1 findings, 2 could not check (or, with --hook, blocked).
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

FOLDER = "integrations/make/"
ZONE = r"hook\.(?:[\w-]+\.)*(?:make|integromat|celonis)\.com"

# Searched everywhere in the branch. Long tokens only, so test placeholders pass.
LEAKS = [
    ("webhook address", re.compile(ZONE + r"/[A-Za-z0-9_-]{20,}", re.I)),
    ("Claude key", re.compile(r"sk-ant-[A-Za-z0-9_-]{16,}")),
    ("API key or token", re.compile(r"\b(?:sk|pk|rk)[-_](?:live|proj|test)[-_][A-Za-z0-9_-]{16,}|\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_\w{30,}|\bAKIA[0-9A-Z]{16}\b|\bxox[abprs]-[\w-]{10,}|\bAIza[\w-]{30,}")),
    ("private key", re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----")),
    ("x-make-apikey value", re.compile(r"x-make-apikey[\"']?\s*[:=]\s*[\"']?[A-Za-z0-9_+/=-]{16,}", re.I)),
    ("make.com setting with a value", re.compile(r"\bMAKE_(?:WEBHOOK_KEY|PARSE_DUMP_URL|[A-Z_]*(?:KEY|URL|TOKEN|SECRET))[\"']?\s*[:=]\s*[\"']?(?:https?://|[A-Za-z0-9_+/=-]{32,})")),
]
# Searched only inside integrations/make/, where even a placeholder is a mistake.
STRICT = [
    ("webhook address", re.compile(ZONE, re.I)),
    ("Claude key", re.compile(r"sk-ant-", re.I)),
    ("bearer token", re.compile(r"\bbearer\s+[A-Za-z0-9._~+/=-]{16,}", re.I)),
    ("64-character hex value (looks like the webhook key)", re.compile(r"(?<![0-9a-f])[0-9a-f]{64}(?![0-9a-f])", re.I)),
    ("email address", re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")),
]
SECRET_NAME = re.compile(r"authorization|cookie|password|passwd|secret|token$|api[-_]?key", re.I)
ABSOLUTE_URL = re.compile(r"https?://", re.I)
EMAIL_OR_OWNER = re.compile(r"@|\b\w+['\u2019]s\b", re.I)
PUBLISHES = re.compile(r"\bgit\b[^\n;|&]*\bpush\b|\bgh\b[^\n;|&]*\bpr\s+create\b")


def git(*args: str) -> str:
    done = subprocess.run(["git", *args], capture_output=True, text=True, errors="replace")
    if done.returncode:
        raise RuntimeError(f"git {args[0]} failed")
    return done.stdout


# --- pure checks: each returns [(place, kind)] and never the matched text ---


def scan_line(path: str, line: str) -> list[str]:
    patterns = LEAKS + (STRICT if path.startswith(FOLDER) else [])
    return list(dict.fromkeys(kind for kind, pattern in patterns if pattern.search(line)))


def scan_text(path: str, text: str) -> list[tuple[str, str]]:
    return [
        (f"{path}:{number}", kind)
        for number, line in enumerate(text.splitlines(), 1)
        for kind in scan_line(path, line)
    ]


def scan_patch(patch: str, origin: str) -> list[tuple[str, str]]:
    """Scan the added lines of a ``git log -p`` or ``git diff`` output."""
    found, path, in_header, commit = [], "", False, origin
    for line in patch.splitlines():
        if line.startswith("commit "):
            commit = line[7:14]
        elif line.startswith("diff --git "):
            in_header = True
        elif in_header and line.startswith("+++ "):
            path = line[6:].strip('"') if line.startswith("+++ b/") else ""
        elif line.startswith("@@"):
            in_header = False
        elif line.startswith("+") and not in_header:
            found += [(f"{path} ({commit})", kind) for kind in scan_line(path, line[1:])]
        elif commit != origin and line.startswith("    "):  # commit message
            found += [(f"message of {commit}", kind) for kind in scan_line("", line)]
    return list(dict.fromkeys(found))


def is_literal(value: object) -> bool:
    return isinstance(value, str) and bool(re.sub(r"\{\{.*?\}\}", "", value).strip(" \t"))


def scan_blueprint(node: object, where: str = "") -> list[tuple[str, str]]:
    """Find literal secrets and absolute addresses by structure, not by pattern."""
    found: list[tuple[str, str]] = []
    if isinstance(node, dict):
        header = node.get("key", node.get("name"))
        if isinstance(header, str) and SECRET_NAME.search(header) and is_literal(node.get("value")):
            found.append((where, "secret header or field with a literal value"))
        for key, value in node.items():
            place = f"{where}.{key}" if where else key
            if SECRET_NAME.search(key) and is_literal(value):
                found.append((place, "secret field with a literal value"))
            if isinstance(value, str) and ABSOLUTE_URL.search(value):
                found.append((place, "absolute web address"))
            found += scan_blueprint(value, place)
    elif isinstance(node, list):
        for index, value in enumerate(node):
            if isinstance(value, str) and ABSOLUTE_URL.search(value):
                found.append((f"{where}[{index}]", "absolute web address"))
            found += scan_blueprint(value, f"{where}[{index}]")
    return found


# --- labels ---


def slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def modules(node: object):
    if isinstance(node, dict):
        if isinstance(node.get("module"), str):
            yield node
        for value in node.values():
            yield from modules(value)
    elif isinstance(node, list):
        for value in node:
            yield from modules(value)


def expected_labels(blueprint: dict):
    """Yield (holder, key, generic label) for each account-specific label."""
    scenario = slug(str(blueprint.get("name", "scenario")))
    env = re.search(r"-(dev|stage|prod)$", scenario)
    suffix = env.group(0) if env else ""
    for module in modules(blueprint):
        app = slug(module["module"].split(":")[0])
        restored = (module.get("metadata") or {}).get("restore") or {}
        for name, holder in (restored.get("parameters") or {}).items():
            if not isinstance(holder, dict) or "label" not in holder:
                continue
            if name == "hook":
                yield holder, "label", f"{scenario}-webhook"
            elif name.startswith("__IMT"):
                service = slug(str((holder.get("data") or {}).get("connection") or app))
                yield holder, "label", f"{service}{suffix}"


def personal(text: str, people: set[str]) -> bool:
    words = {word.lower() for word in re.findall(r"\w+", text)}
    return bool(EMAIL_OR_OWNER.search(text) or words & people)


def scan_labels(blueprint: dict, people: set[str]) -> list[tuple[str, str]]:
    found = [
        ("connection or webhook label", f"not generic; should be '{want}'")
        for holder, key, want in expected_labels(blueprint)
        if holder[key] != want
    ]
    if personal(str(blueprint.get("name", "")), people):
        found.append(("scenario name", "names a person"))
    for module in modules(blueprint):
        title = ((module.get("metadata") or {}).get("designer") or {}).get("name", "")
        if personal(str(title), people):
            found.append((f"module {module.get('id')} name", "names a person"))
    return found


def with_generic_labels(text: str) -> str:
    blueprint = json.loads(text)
    for holder, key, want in expected_labels(blueprint):
        holder[key] = want
    end = "\n" if text.endswith("\n") else ""
    return json.dumps(blueprint, indent=4, ensure_ascii=False) + end


# --- edges: git, files, output ---


def known_people() -> set[str]:
    names = git("log", "-n", "500", "--format=%an").splitlines()
    words = {word.lower() for name in names for word in re.findall(r"\w+", name) if len(word) > 3}
    return words - {"claude", "code", "github", "actions", "dependabot"}


def check(base: str, fix: bool) -> tuple[list[tuple[str, str]], bool, list[str]]:
    """Return (findings, branch touches the make.com folder, images to look at)."""
    fork = git("merge-base", base, "HEAD").strip()
    loose = git("ls-files", "--others", "--exclude-standard").splitlines()
    touched = git("diff", "--name-only", fork).splitlines() + loose
    in_folder = any(path.startswith(FOLDER) for path in touched)

    found = scan_patch(git("log", "-p", "--no-color", "--no-ext-diff", "-U0", f"{fork}..HEAD"), "branch")
    found += scan_patch(git("diff", "--no-color", "--no-ext-diff", "-U0", "HEAD"), "not committed")
    for path in loose:
        if not path.startswith(FOLDER):
            found += scan_text(path, Path(path).read_text(errors="replace"))

    images, people = [], known_people()
    listed = set(git("ls-files", "--cached", "--others", "--exclude-standard", FOLDER).splitlines())
    for path in sorted(p for p in listed if Path(p).is_file()):
        file = Path(path)
        if file.suffix.lower() in {".png", ".jpg", ".jpeg", ".gif", ".webp", ".pdf"}:
            if path in touched:
                images.append(path)
            continue
        text = file.read_text(errors="replace")
        if path.startswith(FOLDER + "blueprints/") and file.suffix == ".json":
            try:
                blueprint = json.loads(text)
            except ValueError:
                found.append((path, "not valid JSON"))
            else:
                if fix and with_generic_labels(text) != text:
                    text = with_generic_labels(text)
                    file.write_text(text)
                    blueprint = json.loads(text)
                    print(f"Labels rewritten: {path}")
                found += [(f"{path} {where}", kind) for where, kind in scan_blueprint(blueprint)]
                if in_folder or fix:
                    found += [(f"{path} {where}", kind) for where, kind in scan_labels(blueprint, people)]
        found += scan_text(path, text)
    return list(dict.fromkeys(found)), in_folder, images


def report(found: list[tuple[str, str]]) -> str:
    lines = [f"  {place}: {kind}" for place, kind in found]
    return "\n".join([f"make.com security: {len(found)} finding(s). Values are hidden on purpose.", *lines])


def hook() -> int:
    """Block a push or PR with findings; otherwise ask for the skill's review."""
    try:
        command = json.load(sys.stdin).get("tool_input", {}).get("command", "")
        if not PUBLISHES.search(command):
            return 0
        found, in_folder, _ = check("origin/main", fix=False)
        found += [("the command itself", kind) for kind in scan_line("", command)]
    except Exception as error:  # fail closed: an unchecked push could leak
        print(f"make.com security check could not run ({type(error).__name__}); not publishing.", file=sys.stderr)
        return 2
    if found:
        print(report(found) + "\nBlocked. Load the make-com-security skill and follow it.", file=sys.stderr)
        return 2
    if in_folder:
        note = (
            "This branch changes integrations/make/ and the automatic check passed. "
            "If you have not done so for these changes, load the make-com-security skill and "
            "finish its manual review before opening the pull request."
        )
        print(json.dumps({"hookSpecificOutput": {"hookEventName": "PreToolUse", "additionalContext": note}}))
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Check make.com code for leaks and personal labels.")
    parser.add_argument("--base", default="origin/main")
    parser.add_argument("--fix", action="store_true", help="rewrite blueprint labels")
    parser.add_argument("--all", action="store_true", help="check labels even when the folder is unchanged")
    parser.add_argument("--hook", action="store_true")
    args = parser.parse_args()
    if args.hook:
        return hook()
    try:
        found, in_folder, images = check(args.base, args.fix)
        if args.all and not in_folder and not args.fix:
            people = known_people()
            for file in sorted(Path(FOLDER, "blueprints").glob("*.json")):
                found += [(f"{file} {w}", k) for w, k in scan_labels(json.loads(file.read_text()), people)]
    except (RuntimeError, OSError, ValueError) as error:
        print(f"Could not check: {type(error).__name__}", file=sys.stderr)
        return 2
    for path in images:
        print(f"Look at this image yourself, the script can't read it: {path}")
    print(report(found) if found else "make.com security: clean.")
    return 1 if found else 0


if __name__ == "__main__":
    import os

    try:
        os.chdir(git("rev-parse", "--show-toplevel").strip())
    except RuntimeError:
        sys.exit("Not inside a git repository.")
    sys.exit(main())
