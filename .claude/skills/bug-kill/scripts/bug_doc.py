#!/usr/bin/env python3
"""Check and style a Mantis bug report, from saved Google Docs `read_doc` results.

Usage:
  bug_doc.py style COPY.json                    print update_doc requests (styleguide)
  bug_doc.py leftovers TEMPLATE.json COPY.json  list example text left in the copy
Nothing is sent: the requests go through the Docs connector.
"""

import json
import sys
from pathlib import Path

CHIP = "\ue907"  # how read_doc shows a person, date or file chip
TEAL, MINT, APRICOT, LINE = "77AF9C", "8CD790", "FAD4C0", "E0E8E4"
GOOD = ("resolved", "passed", "completed", "closed")
ACTIVE = ("in progress", "fix in progress", "under review")
ALERT = ("high", "critical", "blocked", "failed", "p1", "p2")


def body(path: str) -> list:
    raw = json.loads(Path(path).read_text())
    doc = raw.get("content", raw)
    doc = json.loads(doc) if isinstance(doc, str) else doc
    return doc["tabs"][0]["documentTab"]["body"]["content"]


def text_of(block: dict) -> str:
    def part(element: dict) -> str:
        if "textRun" in element:
            return element["textRun"]["content"]
        if "dropdown" in element:
            return element["dropdown"]["dropdownProperties"]["displayValue"]
        return CHIP

    return "".join(part(e) for e in block["paragraph"]["elements"]).strip()


def cell_text(cell: dict) -> str:
    return "\n".join(text_of(b) for b in cell["content"] if "paragraph" in b)


def tables(content: list) -> list:
    return [(b["startIndex"], b["table"]["tableRows"]) for b in content if "table" in b]


def examples(content: list) -> list:
    """Every text that belongs to one bug: not headings, header rows or labels."""
    prose = [
        text_of(b)
        for b in content
        if "paragraph" in b
        and not b["paragraph"]["paragraphStyle"]["namedStyleType"].startswith("HEADING")
    ]
    cells = [
        cell_text(cell)
        for number, (_, rows) in enumerate(tables(content))
        for row in rows[1:]
        for cell in row["tableCells"][1 if number == 0 else 0 :]
    ]
    return [t for t in prose + cells if t]


def leftovers(template: list, copy: list) -> list:
    old = set(examples(template))
    # A marker before other text opens the code block; anywhere else it is an empty chip.
    return [t for t in examples(copy) if t in old or t == CHIP or CHIP in t[1:]]


def color(value: str) -> dict:
    red, green, blue = (int(value[i : i + 2], 16) / 255 for i in (0, 2, 4))
    return {"color": {"rgbColor": {"red": red, "green": green, "blue": blue}}}


def border(width: int) -> dict:
    return {
        "color": color(LINE),
        "width": {"magnitude": width, "unit": "PT"},
        "dashStyle": "SOLID",
    }


def cell_style(start: int, at: tuple, span: tuple, style: dict) -> dict:
    return {
        "updateTableCellStyle": {
            "tableRange": {
                "tableCellLocation": {
                    "tableStartLocation": {"index": start},
                    "rowIndex": at[0],
                    "columnIndex": at[1],
                },
                "rowSpan": span[0],
                "columnSpan": span[1],
            },
            "tableCellStyle": style,
            "fields": ",".join(style),
        }
    }


def text_style(cell: dict, style: dict, fields: str) -> list:
    start, end = cell["content"][0]["startIndex"], cell["content"][-1]["endIndex"] - 1
    if end <= start:
        return []
    where = {"startIndex": start, "endIndex": end}
    return [{"updateTextStyle": {"range": where, "textStyle": style, "fields": fields}}]


def badge(start: int, row: int, column: int, cell: dict) -> list:
    value = cell_text(cell).lower()
    fill = (
        MINT if value.startswith(GOOD) else APRICOT if value.startswith(ALERT) else None
    )
    style = {"foregroundColor": color(TEAL)} if value.startswith(ACTIVE) else {}
    # An empty style clears the badge of an earlier status.
    background = {"backgroundColor": color(fill) if fill else {}}
    return [
        cell_style(start, (row, column), (1, 1), background),
        *text_style(
            cell, {**style, "bold": bool(fill or style)}, "foregroundColor,bold"
        ),
    ]


def table_requests(start: int, rows: list) -> list:
    header = rows[0]["tableCells"]
    size = (len(rows), len(header))
    borders = {
        "borderLeft": border(0),
        "borderRight": border(0),
        "borderTop": border(1),
        "borderBottom": border(1),
    }
    white = {
        "bold": True,
        "foregroundColor": color("FFFFFF"),
        "weightedFontFamily": {"fontFamily": "Roboto", "weight": 400},
    }
    names = [cell_text(c) for c in header]
    badges = [
        badge(start, r, c, cell)
        for r, row in enumerate(rows)
        for c, cell in enumerate(row["tableCells"])
        if r > 0
        and (
            names[c] == "Status"
            or (
                c == 1
                and cell_text(row["tableCells"][0])
                in ("Severity", "Priority", "Status")
            )
        )
    ]
    return [
        cell_style(start, (0, 0), size, borders),
        cell_style(start, (0, 0), (1, size[1]), {"backgroundColor": color(TEAL)}),
        *(r for c in header for r in text_style(c, white, ",".join(white))),
        *(r for group in badges for r in group),
    ]


def style_requests(content: list) -> list:
    paragraphs = [b for b in content if "paragraph" in b]
    kinds = [b["paragraph"]["paragraphStyle"]["namedStyleType"] for b in paragraphs]
    after_title = kinds.index("TITLE") + 1
    subtitle = paragraphs[after_title]
    if kinds[after_title].startswith("HEADING"):
        raise SystemExit("No subtitle under the title")
    return [
        {
            "updateParagraphStyle": {
                "range": {
                    "startIndex": subtitle["startIndex"],
                    "endIndex": subtitle["endIndex"],
                },
                "paragraphStyle": {"namedStyleType": "SUBTITLE"},
                "fields": "namedStyleType",
            }
        },
        *(r for start, rows in tables(content) for r in table_requests(start, rows)),
    ]


def main(args: list) -> int:
    if len(args) == 2 and args[0] == "style":
        print(json.dumps(style_requests(body(args[1])), separators=(",", ":")))
        return 0
    if len(args) == 3 and args[0] == "leftovers":
        found = leftovers(body(args[1]), body(args[2]))
        print("\n".join(f"- {t}" for t in found) or "No example text left.")
        return 1 if found else 0
    raise SystemExit(__doc__)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
