"""Development-only deterministic dump parser (BE-113)."""

import re
from datetime import date
from decimal import Decimal

from app.inbox.parser import DumpParser
from app.inbox.schemas import (
    Confidence,
    ExpenseCandidate,
    ParseDumpResult,
    ReminderCandidate,
    TaskCandidate,
)

_SPLIT = re.compile(r"\n|;|, also| and also |, y también", re.IGNORECASE)
_MONEY_WORD = re.compile(r"\b(?:pay|paid|pagar)\b|\$", re.IGNORECASE)
_NUMBER = re.compile(r"\b\d+(?:\.\d{1,2})?\b")
_ISO_DATE = re.compile(r"\b\d{4}-\d{2}-\d{2}\b")


def _candidate(part: str) -> TaskCandidate | ReminderCandidate | ExpenseCandidate:
    number = _NUMBER.search(part)
    if number and _MONEY_WORD.search(part):
        description = " ".join(_NUMBER.sub("", part, count=1).split())
        return ExpenseCandidate(
            summary=description,
            amount_cents=int(Decimal(number.group()) * 100),
            currency="MXN",
            confidence=Confidence.HIGH,
        )

    if part.lower().startswith(("remember", "recordar")):
        iso_date = _ISO_DATE.search(part)
        if iso_date:
            try:
                return ReminderCandidate(
                    summary=part,
                    do_date=date.fromisoformat(iso_date.group()),
                    confidence=Confidence.HIGH,
                )
            except ValueError:
                pass

    return TaskCandidate(summary=part, confidence=Confidence.HIGH)


def dev_split_parser() -> DumpParser:
    """Split a dump into at most 20 obvious tasks, reminders, or expenses."""

    async def _parse(raw_text: str, today: date) -> ParseDumpResult:
        parts = [part.strip() for part in _SPLIT.split(raw_text) if part.strip()]
        return ParseDumpResult(items=tuple(_candidate(part) for part in parts[:20]))

    return _parse
