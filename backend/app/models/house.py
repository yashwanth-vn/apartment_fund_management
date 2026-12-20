from datetime import datetime, timezone
from sqlalchemy import String, DateTime, ForeignKey, Enum, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base
import enum

class OccupancyStatus(str, enum.Enum):
    OCCUPIED = "occupied"
    VACANT = "vacant"
    RENTED = "rented"

class HouseStatus(str, enum.Enum):
    ACTIVE = "active"
    INACTIVE = "inactive"

class House(Base):
    __tablename__ = "houses"
    __table_args__ = (UniqueConstraint("apartment_id", "house_number", name="uq_house_apartment_number"),)

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    apartment_id: Mapped[int] = mapped_column(ForeignKey("apartments.id", ondelete="CASCADE"), nullable=False, index=True)
    house_number: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    block: Mapped[str | None] = mapped_column(String(50), nullable=True)
    floor: Mapped[int | None] = mapped_column(nullable=True)
    owner_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    occupancy_status: Mapped[OccupancyStatus] = mapped_column(Enum(OccupancyStatus), default=OccupancyStatus.OCCUPIED, nullable=False)
    status: Mapped[HouseStatus] = mapped_column(Enum(HouseStatus), default=HouseStatus.ACTIVE, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    apartment = relationship("Apartment", back_populates="houses")
    owner = relationship("User", back_populates="owned_houses", foreign_keys=[owner_id])
    contributions = relationship("Contribution", back_populates="house")
    ledger_entries = relationship("LedgerEntry", back_populates="house")
