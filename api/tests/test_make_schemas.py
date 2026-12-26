"""Generated Make schemas and exported-blueprint safety (BE-041)."""

import copy
import json
import re
from pathlib import Path
from typing import Any

import pytest

from app.make.model_schema import to_claude_schema
from scripts.export_make_schemas import SCHEMA_DIR, main, render_schemas

BLUEPRINT_DIR = SCHEMA_DIR.parent / "blueprints"
SECRET = re.compile(
    r"hook\.[\w-]+\.make\.com|sk-ant-|['\"]x-make-apikey['\"]\s*:\s*['\"][^'\"]+",
    re.IGNORECASE,
)


def _walk(value: Any):
    if isinstance(value, dict):
        yield value
        for item in value.values():
            yield from _walk(item)
    elif isinstance(value, list):
        for item in value:
            yield from _walk(item)


def _model_schema() -> dict[str, Any]:
    return json.loads(render_schemas()["parse_dump.model.schema.json"])


def test_committed_schemas_match_models() -> None:
    for name, expected in render_schemas().items():
        assert (SCHEMA_DIR / name).read_text(encoding="utf-8") == expected


def test_check_reports_stale_without_writing(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr("scripts.export_make_schemas.SCHEMA_DIR", tmp_path)
    stale = tmp_path / "parse_dump.response.schema.json"
    stale.write_text("stale", encoding="utf-8")

    assert main(["--check"]) == 1
    assert stale.read_text(encoding="utf-8") == "stale"
    assert not (tmp_path / "parse_dump.request.schema.json").exists()

    assert main([]) == 0
    assert main(["--check"]) == 0


def test_model_schema_has_no_unsupported_keywords() -> None:
    for node in _walk(_model_schema()):
        assert not {"oneOf", "discriminator", "minimum", "maximum", "minLength", "maxLength"} & node.keys()


def test_every_object_forbids_extra_and_requires_all_properties() -> None:
    objects = [node for node in _walk(_model_schema()) if node.get("type") == "object"]
    assert objects
    for node in objects:
        assert node["additionalProperties"] is False
        assert node["required"] == list(node.get("properties", {}))


def test_to_claude_schema_does_not_mutate_input() -> None:
    original = {
        "type": "object",
        "properties": {"name": {"type": "string", "minLength": 1}},
        "oneOf": [{"type": "string", "maximum": 2}],
        "discriminator": {"propertyName": "type"},
    }
    before = copy.deepcopy(original)
    converted = to_claude_schema(original)
    assert original == before
    assert converted["anyOf"] == [{"type": "string"}]
    assert converted["required"] == ["name"]


def test_no_blueprint_contains_secrets(tmp_path: Path) -> None:
    assert not [path for path in BLUEPRINT_DIR.glob("*.json") if SECRET.search(path.read_text())]
    for planted in (
        '{"url":"https://hook.us1.make.com/private"}',
        '{"key":"sk-ant-private"}',
        '{"x-make-apikey":"private"}',
    ):
        path = tmp_path / "planted.json"
        path.write_text(planted)
        assert SECRET.search(path.read_text())
