from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, EmailStr


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class UserProfile(BaseModel):
    id: int
    email: str
    full_name: str
    role: str
    apartment_id: Optional[int] = None
    house_id: Optional[int] = None
    phone: Optional[str] = None
    apartment_name: Optional[str] = None
    must_change_password: bool = False
    permissions: List[str] = []
    last_login_at: Optional[datetime] = None


class TokenResponse(UserProfile):
    access_token: str
    token_type: str = "bearer"


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str
