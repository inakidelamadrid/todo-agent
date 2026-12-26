"""Generate the committed Make contracts from the API's Pydantic models."""

import argparse
import json
from pathlib import Path

from app.inbox.schemas import ParseDumpRequest, ParseDumpResult
from app.make.model_schema import to_claude_schema

SCHEMA_DIR = Path(__file__).resolve().parents[2] / "integrations" / "make" / "schemas"


def render_schemas() -> dict[str, str]:
    """Return filenames and deterministic file contents, without writing."""
    response = ParseDumpResult.model_json_schema()
    documents = {
        "parse_dump.request.schema.json": ParseDumpRequest.model_json_schema(),
        "parse_dump.response.schema.json": response,
        "parse_dump.model.schema.json": to_claude_schema(response),
    }
    return {
        name: json.dumps(document, indent=2, ensure_ascii=False) + "\n"
        for name, document in documents.items()
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--check",
        action="store_true",
        help="fail when committed schemas are stale; do not write files",
    )
    args = parser.parse_args(argv)
    if args.check:
        stale = [
            name
            for name, expected in render_schemas().items()
            if not (SCHEMA_DIR / name).is_file()
            or (SCHEMA_DIR / name).read_text(encoding="utf-8") != expected
        ]
        if stale:
            print(f"Stale or missing schemas: {', '.join(stale)}")
            print("Run: make make-schemas")
            return 1
        print("Make schemas are up to date.")
        return 0

    SCHEMA_DIR.mkdir(parents=True, exist_ok=True)
    for name, content in render_schemas().items():
        path = SCHEMA_DIR / name
        path.write_text(content, encoding="utf-8")
        print(f"Wrote {path.relative_to(SCHEMA_DIR.parents[2])}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
