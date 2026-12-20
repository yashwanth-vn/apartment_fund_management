from datetime import datetime
from typing import Optional

from pydantic import BaseModel, EmailStr, Field

from app.core.money import Money, ZERO
from app.models.house import HouseStatus, OccupancyStatus
from app.models.user import UserRole, UserStatus
from app.schemas.common import Name, ShortText


# ---- House owners (owner account + optional house in one step) ----

class OwnerCreate(BaseModel):
    email: EmailStr
    full_name: Name
    phone: Optional[str] = None
    # Leave empty to have the server generate a temporary password.
    password: Optional[str] = None
    house_number: Optional[str] = None
    block: Optional[str] = None
    floor: Optional[int] = None


class OwnerUpdate(BaseModel):
    full_name: Optional[Name] = None
    phone: Optional[str] = None
    status: Optional[UserStatus] = None


class OwnerResponse(BaseModel):
    id: int
    apartment_id: Optional[int] = None
    email: str
    role: UserRole
    full_name: str
    phone: Optional[str] = None
    status: UserStatus
    must_change_password: bool = False
    house_id: Optional[int] = None
    house_number: Optional[str] = None
    balance: Money = ZERO
    created_at: datetime
    temporary_password: Optional[str] = None


# ---- Houses ----

class HouseBase(BaseModel):
    house_number: ShortText
    block: Optional[str] = None
    floor: Optional[int] = Field(default=None, ge=-5, le=300)
    occupancy_status: OccupancyStatus = OccupancyStatus.OCCUPIED


class HouseCreate(HouseBase):
    owner_id: Optional[int] = None
    # Optional inline owner creation
    owner_name: Optional[str] = None
    owner_email: Optional[EmailStr] = None
    owner_phone: Optional[str] = None
    owner_password: Optional[str] = None


class HouseUpdate(BaseModel):
    house_number: Optional[ShortText] = None
    block: Optional[str] = None
    floor: Optional[int] = Field(default=None, ge=-5, le=300)
    # Send owner_id=0 to unassign the owner.
    owner_id: Optional[int] = None
    occupancy_status: Optional[OccupancyStatus] = None
    status: Optional[HouseStatus] = None


class HouseResponse(HouseBase):
    id: int
    apartment_id: int
    owner_id: Optional[int] = None
    owner_name: Optional[str] = None
    owner_email: Optional[str] = None
    status: HouseStatus
    balance: Money = ZERO
    created_at: datetime
    temporary_password: Optional[str] = None
