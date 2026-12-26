"""Translate Pydantic JSON Schema to Claude's structured-output subset."""

from typing import Any

_UNSUPPORTED = {"discriminator", "minimum", "maximum", "minLength", "maxLength"}


def to_claude_schema(schema: dict[str, Any]) -> dict[str, Any]:
    """Return a converted schema without mutating the input."""

    def convert(value: Any) -> Any:
        if isinstance(value, list):
            return [convert(item) for item in value]
        if not isinstance(value, dict):
            return value

        result = {
            ("anyOf" if key == "oneOf" else key): convert(item)
            for key, item in value.items()
            if key not in _UNSUPPORTED
        }
        if result.get("type") == "object":
            result["additionalProperties"] = False
            result["required"] = list(result.get("properties", {}))
        return result

    return convert(schema)
