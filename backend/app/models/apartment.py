from datetime import datetime, timezone
from sqlalchemy import String, DateTime, Text, Enum
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base
import enum

class ApartmentStatus(str, enum.Enum):
    ACTIVE = "active"
    SUSPENDED = "suspended"

class Apartment(Base):
    __tablename__ = "apartments"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    code: Mapped[str] = mapped_column(String(30), unique=True, index=True, nullable=False)
    logo_url: Mapped[str | None] = mapped_column(String(255), nullable=True)
    address: Mapped[str] = mapped_column(Text, nullable=False)
    contact_email: Mapped[str] = mapped_column(String(100), nullable=False)
    contact_phone: Mapped[str] = mapped_column(String(50), nullable=False)
    # Where house owners pay maintenance by UPI (a VPA such as society@okhdfcbank)
    upi_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    upi_payee_name: Mapped[str | None] = mapped_column(String(100), nullable=True)
    status: Mapped[ApartmentStatus] = mapped_column(Enum(ApartmentStatus), default=ApartmentStatus.ACTIVE, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    users = relationship("User", back_populates="apartment", cascade="all, delete-orphan")
    houses = relationship("House", back_populates="apartment", cascade="all, delete-orphan")
    expense_categories = relationship("ExpenseCategory", back_populates="apartment", cascade="all, delete-orphan")
    expenses = relationship("Expense", back_populates="apartment", cascade="all, delete-orphan")
    settlements = relationship("Settlement", back_populates="apartment", cascade="all, delete-orphan")
    ledger_entries = relationship("LedgerEntry", back_populates="apartment", cascade="all, delete-orphan")
    contributions = relationship("Contribution", back_populates="apartment", cascade="all, delete-orphan")
    notices = relationship("Notice", back_populates="apartment", cascade="all, delete-orphan")
