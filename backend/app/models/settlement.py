from datetime import datetime, timezone
from sqlalchemy import String, DateTime, ForeignKey, Enum, Integer
from decimal import Decimal
from app.core.money import MoneyType
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base
import enum

class SettlementStatus(str, enum.Enum):
    COMPLETED = "completed"
    REVERSED = "reversed"

class Settlement(Base):
    __tablename__ = "settlements"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    apartment_id: Mapped[int] = mapped_column(ForeignKey("apartments.id", ondelete="CASCADE"), nullable=False, index=True)
    settlement_number: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    settlement_date: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    total_amount: Mapped[Decimal] = mapped_column(MoneyType, nullable=False)
    active_houses_count: Mapped[int] = mapped_column(Integer, nullable=False)
    # Base share; with rounding, a few houses may be charged one extra cent (see ledger entries).
    per_house_share: Mapped[Decimal] = mapped_column(MoneyType, nullable=False)
    status: Mapped[SettlementStatus] = mapped_column(Enum(SettlementStatus), default=SettlementStatus.COMPLETED, nullable=False)
    created_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    reversed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    reversed_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    apartment = relationship("Apartment", back_populates="settlements")
    expenses = relationship("Expense", back_populates="settlement")
    ledger_entries = relationship("LedgerEntry", back_populates="settlement")
