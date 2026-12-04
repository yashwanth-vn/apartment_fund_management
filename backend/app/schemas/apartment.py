from pydantic import BaseModel, EmailStr
from typing import Optional
from datetime import datetime
from app.models.apartment import ApartmentStatus

class ApartmentBase(BaseModel):
    name: str
    code: str
    logo_url: Optional[str] = None
    address: str
    contact_email: EmailStr
    contact_phone: str

class ApartmentCreate(ApartmentBase):
    admin_email: EmailStr
    admin_name: str
    admin_password: str

class ApartmentUpdate(BaseModel):
    name: Optional[str] = None
    logo_url: Optional[str] = None
    address: Optional[str] = None
    contact_email: Optional[EmailStr] = None
    contact_phone: Optional[str] = None
    status: Optional[ApartmentStatus] = None

class ApartmentResponse(ApartmentBase):
    id: int
    status: ApartmentStatus
    created_at: datetime

    class Config:
        from_attributes = True
