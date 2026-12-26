"""Run: python3 .claude/skills/make-com-security/scripts/test_check_make_com.py

Fake secrets are assembled at run time, so this file never contains one.
"""

import json
import unittest

import check_make_com as cm

IN = cm.FOLDER + "README.md"
TOKEN = "a1b2" * 8
URL = "https://hook.us2." + "make.com/" + TOKEN


def blueprint(label="Someone's Claude connection", hook="my hook", header="{{1.key}}"):
    return {
        "name": "parse_dump_dev",
        "flow": [
            {"id": 1, "module": "gateway:CustomWebHook", "metadata": {"restore": {"parameters": {"hook": {"label": hook}}}}},
            {
                "id": 4,
                "module": "anthropic-claude:makeAnApiCall",
                "mapper": {"url": "/v1/messages", "headers": [{"key": "x-api-key", "value": header}]},
                "metadata": {
                    "designer": {"name": "Ask Claude"},
                    "restore": {
                        "expect": {"method": {"label": "POST"}},
                        "parameters": {"__IMTCONN__": {"label": label, "data": {"connection": "anthropic-claude"}}},
                    },
                },
            },
        ],
    }


class Leaks(unittest.TestCase):
    def test_real_looking_values_are_found_anywhere(self):
        for line in (URL, "sk-" + "ant-" + TOKEN, "x-make-" + "apikey: " + TOKEN, "MAKE_WEBHOOK_" + "KEY=" + TOKEN):
            self.assertTrue(cm.scan_line("tickets/x.md", line), line[:12])

    def test_placeholders_pass_outside_the_folder_but_not_inside(self):
        line = "https://hook.us1." + "make.com/private"
        self.assertFalse(cm.scan_line("api/tests/x.py", line))
        self.assertTrue(cm.scan_line(IN, line))

    def test_folder_rules(self):
        for line in ("ab" * 32, "me@" + "example.com", "Bearer " + TOKEN):
            self.assertTrue(cm.scan_line(IN, line))
        for line in ("MAKE_WEBHOOK_KEY=", "--header 'x-make-apikey: not-the-key'", '"x-make-apikey": key,'):
            self.assertFalse(cm.scan_line(IN, line))

    def test_patch_reports_added_lines_and_messages_but_not_removed_ones(self):
        patch = f"commit abcdef1234\n\n    see {URL}\n\ndiff --git a/x b/x\n--- a/x\n+++ b/x\n@@ -1 +1 @@\n-{URL}\n+{URL}\n"
        self.assertEqual([p for p, _ in cm.scan_patch(patch, "branch")], ["message of abcdef1", "x (abcdef1)"])

    def test_report_never_shows_the_value(self):
        self.assertNotIn(TOKEN, cm.report(cm.scan_text(IN, URL)))


class Blueprints(unittest.TestCase):
    def test_literal_secret_header_is_found_and_mapped_one_is_not(self):
        self.assertTrue(cm.scan_blueprint(blueprint(header="short")))
        self.assertFalse(cm.scan_blueprint(blueprint()))

    def test_absolute_address_is_found(self):
        self.assertTrue(cm.scan_blueprint({"mapper": {"url": "https://example.com/x"}}))

    def test_labels_are_reported_then_fixed(self):
        self.assertEqual(len(cm.scan_labels(blueprint(), set())), 2)
        fixed = json.loads(cm.with_generic_labels(json.dumps(blueprint())))
        self.assertEqual(cm.scan_labels(fixed, set()), [])
        restore = [m["metadata"]["restore"] for m in cm.modules(fixed)]
        self.assertEqual(restore[0]["parameters"]["hook"]["label"], "parse-dump-dev-webhook")
        self.assertEqual(restore[1]["parameters"]["__IMTCONN__"]["label"], "anthropic-claude-dev")
        self.assertEqual(restore[1]["expect"]["method"]["label"], "POST")

    def test_personal_names(self):
        self.assertTrue(cm.personal("Ana's hook", set()))
        self.assertTrue(cm.personal("ana scenario", {"ana"}))
        self.assertFalse(cm.personal("502: Claude failed", {"ana"}))


class Hook(unittest.TestCase):
    def test_which_commands_publish(self):
        for command in ("git push", "git add . && git push -u origin x", "rtk gh pr create --fill"):
            self.assertTrue(cm.PUBLISHES.search(command), command)
        for command in ("git status", "gh pr view 3", "git pull"):
            self.assertFalse(cm.PUBLISHES.search(command), command)


if __name__ == "__main__":
    unittest.main()
