from pydantic import BaseModel, BeforeValidator, ConfigDict, EmailStr, StringConstraints
from typing import Annotated, Optional
from app.schemas.common import Name
from datetime import datetime
from app.models.apartment import ApartmentStatus

ApartmentCode = Annotated[
    str,
    BeforeValidator(lambda v: v.strip().upper() if isinstance(v, str) else v),
    StringConstraints(pattern=r"^[A-Z0-9_-]{2,30}$"),
]

class ApartmentBase(BaseModel):
    name: Name
    code: ApartmentCode
    logo_url: Optional[str] = None
    address: str
    contact_email: EmailStr
    contact_phone: str

class ApartmentCreate(ApartmentBase):
    admin_email: EmailStr
    admin_name: Name
    # Leave empty to have the server generate a temporary password.
    admin_password: Optional[str] = None

class ApartmentUpdate(BaseModel):
    name: Optional[str] = None
    logo_url: Optional[str] = None
    address: Optional[str] = None
    contact_email: Optional[EmailStr] = None
    contact_phone: Optional[str] = None

class ApartmentCreatedResponse(BaseModel):
    apartment: "ApartmentResponse"
    admin_email: str
    temporary_password: str

class ApartmentResponse(ApartmentBase):
    id: int
    status: ApartmentStatus
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

ApartmentCreatedResponse.model_rebuild()
