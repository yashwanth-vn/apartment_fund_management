from pydantic import BaseModel, EmailStr
from typing import Optional
from datetime import datetime
from app.models.user import UserRole, UserStatus
from app.models.house import OccupancyStatus, HouseStatus

class UserCreate(BaseModel):
    email: EmailStr
    password: str
    full_name: str
    phone: Optional[str] = None
    role: UserRole = UserRole.HOUSE_OWNER
    apartment_id: Optional[int] = None
    house_number: Optional[str] = None
    block: Optional[str] = None
    floor: Optional[int] = None

class UserUpdate(BaseModel):
    full_name: Optional[str] = None
    phone: Optional[str] = None
    status: Optional[UserStatus] = None
    password: Optional[str] = None

class UserResponse(BaseModel):
    id: int
    apartment_id: Optional[int] = None
    email: str
    role: UserRole
    full_name: str
    phone: Optional[str] = None
    status: UserStatus
    house_id: Optional[int] = None
    house_number: Optional[str] = None
    balance: float = 0.0
    created_at: datetime

    class Config:
        from_attributes = True

class HouseBase(BaseModel):
    house_number: str
    block: Optional[str] = None
    floor: Optional[int] = None
    occupancy_status: OccupancyStatus = OccupancyStatus.OCCUPIED

class HouseCreate(HouseBase):
    owner_id: Optional[int] = None
    owner_name: Optional[str] = None
    owner_email: Optional[EmailStr] = None
    owner_phone: Optional[str] = None
    owner_password: Optional[str] = None

class HouseUpdate(BaseModel):
    house_number: Optional[str] = None
    block: Optional[str] = None
    floor: Optional[int] = None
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
    balance: float = 0.0
    created_at: datetime

    class Config:
        from_attributes = True
