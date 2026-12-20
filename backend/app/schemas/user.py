from datetime import datetime
from typing import Optional

from pydantic import BaseModel, EmailStr

from app.models.user import UserRole, UserStatus
from app.schemas.common import Name


class UserCreate(BaseModel):
    email: EmailStr
    full_name: Name
    phone: Optional[str] = None
    role: UserRole
    # Leave empty to have the server generate a temporary password.
    password: Optional[str] = None


class UserUpdate(BaseModel):
    full_name: Optional[Name] = None
    phone: Optional[str] = None
    role: Optional[UserRole] = None
    status: Optional[UserStatus] = None


class PasswordResetRequest(BaseModel):
    # Leave empty to have the server generate a temporary password.
    new_password: Optional[str] = None


class UserResponse(BaseModel):
    id: int
    apartment_id: Optional[int] = None
    email: str
    role: UserRole
    full_name: str
    phone: Optional[str] = None
    status: UserStatus
    must_change_password: bool
    last_login_at: Optional[datetime] = None
    house_id: Optional[int] = None
    house_number: Optional[str] = None
    created_at: datetime


class UserCredentialResponse(BaseModel):
    user: UserResponse
    # Shown once so the admin can hand it to the user; never stored in plain text.
    temporary_password: str


class AuditLogResponse(BaseModel):
    id: int
    apartment_id: Optional[int] = None
    user_id: Optional[int] = None
    user_name: Optional[str] = None
    action: str
    target_entity: str
    details: Optional[str] = None
    timestamp: datetime
