"""Pure domain logic for the inbox.

Mapping from parser results to item drafts, and date helpers. No I/O.
"""

from datetime import date, datetime
from zoneinfo import ZoneInfo

from app.inbox.schemas import (
    SUMMARY_MAX,
    Confidence,
    ExpenseCandidate,
    ItemType,
    NoteCandidate,
    ParseDumpResult,
    ReminderCandidate,
    TaskCandidate,
)


def _collapse_newlines(text: str) -> str:
    return " ".join(text.split())


def shorten(text: str, limit: int = SUMMARY_MAX) -> str:
    """Return text at most ``limit`` characters, ending with `…` when cut.

    - Text at or under ``limit`` is returned unchanged.
    - Longer text is cut at the last whitespace at or before ``limit - 1``,
      and `…` is appended.
    - With no whitespace in that window, cut hard at ``limit - 1`` and add `…`.
    - Newlines are collapsed to single spaces first.
    """
    text = _collapse_newlines(text)
    if len(text) <= limit:
        return text

    window = text[: limit - 1]
    cut = window.rfind(" ")
    if cut == -1:
        return window + "…"
    return text[:cut] + "…"

def today_in(tz: str, now: datetime) -> date:
    """Calendar date in the given timezone for a UTC-aware moment."""
    return now.astimezone(ZoneInfo(tz)).date()


def fallback_result(raw_text: str) -> ParseDumpResult:
    """A single low-confidence task holding the raw text.

    Used when no parser is configured or parsing fails.
    """
    return ParseDumpResult(
        items=(
            TaskCandidate(
                type=ItemType.TASK,
                summary=shorten(raw_text),
                confidence=Confidence.LOW,
            ),
        )
    )


def drafts_from_result(
    dump_id,
    result: ParseDumpResult,
) -> list[dict]:
    """Turn a parse result into inbox item dicts ready for the repository."""
    rows: list[dict] = []
    for item in result.items:
        row: dict = {
            "dump_id": dump_id,
            "type": item.type.value,
            "status": "new",
            "summary": item.summary,
            "confidence": item.confidence.value,
        }
        match item:
            case TaskCandidate():
                row.update(
                    {
                        "size": item.size.value,
                        "energy": item.energy.value,
                        "context": item.context.value,
                        "do_date": item.do_date,
                        "due_date": item.due_date,
                        "first_step": item.first_step,
                    }
                )
            case ReminderCandidate():
                row.update({"do_date": item.do_date})
            case NoteCandidate():
                row.update({"body": item.body})
            case ExpenseCandidate():
                row.update(
                    {
                        "amount_cents": item.amount_cents,
                        "currency": item.currency,
                    }
                )
        rows.append(row)
    return rows
