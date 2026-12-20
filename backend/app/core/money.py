"""Exact money handling.

All amounts are stored as NUMERIC(12, 2) and handled as ``Decimal`` in Python so
that splitting and summing never loses paise/cents. In JSON they are still
emitted as plain numbers so the frontend keeps working with ``number``.
"""
from decimal import Decimal, ROUND_HALF_UP
from typing import Annotated, Any, List

from pydantic import Field, PlainSerializer
from sqlalchemy import Numeric
from sqlalchemy.types import TypeDecorator

CENT = Decimal("0.01")
ZERO = Decimal("0.00")


def to_money(value: Any) -> Decimal:
    if value is None:
        return ZERO
    if not isinstance(value, Decimal):
        value = Decimal(str(value))
    return value.quantize(CENT, rounding=ROUND_HALF_UP)


def split_evenly(total: Decimal, parts: int) -> List[Decimal]:
    """Split ``total`` into ``parts`` shares that add up exactly to ``total``.

    The leftover cents (if any) go one each to the first shares, so
    e.g. 100.00 / 3 -> [33.34, 33.33, 33.33].
    """
    if parts <= 0:
        return []
    total_cents = int((to_money(total) * 100).to_integral_value())
    base, remainder = divmod(total_cents, parts)
    return [Decimal(base + (1 if i < remainder else 0)) / 100 for i in range(parts)]


class MoneyType(TypeDecorator):
    """NUMERIC(12,2) column that always round-trips as a quantized Decimal."""

    impl = Numeric(12, 2)
    cache_ok = True

    def process_bind_param(self, value, dialect):
        return None if value is None else to_money(value)

    def process_result_value(self, value, dialect):
        return None if value is None else to_money(value)


_json_number = PlainSerializer(lambda v: float(v), return_type=float, when_used="json")

# Read-side money field (any value, serialized as a JSON number)
Money = Annotated[Decimal, _json_number]

# Input money field: strictly positive, at most 2 decimal places
PositiveMoney = Annotated[Decimal, Field(gt=0, max_digits=12, decimal_places=2), _json_number]
