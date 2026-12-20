from datetime import datetime, timezone, date
from sqlalchemy import String, DateTime, ForeignKey, Enum, Text, Date, Boolean, UniqueConstraint
from decimal import Decimal
from app.core.money import MoneyType
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base
import enum

class ExpenseStatus(str, enum.Enum):
    UNSETTLED = "unsettled"
    SETTLED = "settled"

class ExpenseCategory(Base):
    __tablename__ = "expense_categories"
    __table_args__ = (UniqueConstraint("apartment_id", "name", name="uq_category_apartment_name"),)

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    apartment_id: Mapped[int] = mapped_column(ForeignKey("apartments.id", ondelete="CASCADE"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_default: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    apartment = relationship("Apartment", back_populates="expense_categories")
    expenses = relationship("Expense", back_populates="category")

class Expense(Base):
    __tablename__ = "expenses"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    apartment_id: Mapped[int] = mapped_column(ForeignKey("apartments.id", ondelete="CASCADE"), nullable=False, index=True)
    category_id: Mapped[int] = mapped_column(ForeignKey("expense_categories.id", ondelete="RESTRICT"), nullable=False, index=True)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    amount: Mapped[Decimal] = mapped_column(MoneyType, nullable=False)
    paid_to: Mapped[str] = mapped_column(String(150), nullable=False)
    receipt_url: Mapped[str | None] = mapped_column(String(255), nullable=True)
    expense_date: Mapped[date] = mapped_column(Date, nullable=False)
    remarks: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[ExpenseStatus] = mapped_column(Enum(ExpenseStatus), default=ExpenseStatus.UNSETTLED, nullable=False, index=True)
    settlement_id: Mapped[int | None] = mapped_column(ForeignKey("settlements.id", ondelete="SET NULL"), nullable=True, index=True)
    created_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    apartment = relationship("Apartment", back_populates="expenses")
    category = relationship("ExpenseCategory", back_populates="expenses")
    settlement = relationship("Settlement", back_populates="expenses")
