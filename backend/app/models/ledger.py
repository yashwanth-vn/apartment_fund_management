from datetime import datetime, timezone
from sqlalchemy import String, DateTime, ForeignKey, Enum, Text
from decimal import Decimal
from app.core.money import MoneyType, ZERO
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base
import enum

class LedgerEntryType(str, enum.Enum):
    CONTRIBUTION = "contribution"
    OPENING_BALANCE = "opening_balance"
    SETTLEMENT = "settlement"
    REFUND = "refund"
    ADJUSTMENT = "adjustment"

class LedgerEntry(Base):
    __tablename__ = "ledger_entries"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    apartment_id: Mapped[int] = mapped_column(ForeignKey("apartments.id", ondelete="CASCADE"), nullable=False, index=True)
    house_id: Mapped[int] = mapped_column(ForeignKey("houses.id", ondelete="CASCADE"), nullable=False, index=True)
    entry_type: Mapped[LedgerEntryType] = mapped_column(Enum(LedgerEntryType), nullable=False)
    debit_amount: Mapped[Decimal] = mapped_column(MoneyType, default=ZERO, nullable=False)
    credit_amount: Mapped[Decimal] = mapped_column(MoneyType, default=ZERO, nullable=False)
    running_balance: Mapped[Decimal] = mapped_column(MoneyType, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    reference_id: Mapped[int | None] = mapped_column(nullable=True)
    reference_type: Mapped[str | None] = mapped_column(String(50), nullable=True) # e.g. contribution, settlement
    settlement_id: Mapped[int | None] = mapped_column(ForeignKey("settlements.id", ondelete="SET NULL"), nullable=True, index=True)
    transaction_date: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    created_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    apartment = relationship("Apartment", back_populates="ledger_entries")
    house = relationship("House", back_populates="ledger_entries")
    settlement = relationship("Settlement", back_populates="ledger_entries")
