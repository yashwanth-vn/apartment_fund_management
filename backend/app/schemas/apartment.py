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

UpiId = Annotated[
    str,
    BeforeValidator(lambda v: v.strip() if isinstance(v, str) else v),
    StringConstraints(pattern=r"^[A-Za-z0-9._-]{2,64}@[A-Za-z][A-Za-z0-9]{1,63}$", max_length=100),
]

class UpiSettingsUpdate(BaseModel):
    """Send upi_id = null to turn UPI payments off."""
    upi_id: Optional[UpiId] = None
    upi_payee_name: Optional[Annotated[str, StringConstraints(strip_whitespace=True, max_length=100)]] = None

class ApartmentResponse(ApartmentBase):
    id: int
    upi_id: Optional[str] = None
    upi_payee_name: Optional[str] = None
    status: ApartmentStatus
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

ApartmentCreatedResponse.model_rebuild()
