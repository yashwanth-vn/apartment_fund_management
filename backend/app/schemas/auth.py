from pydantic import BaseModel, EmailStr
from typing import Optional

class LoginRequest(BaseModel):
    email: EmailStr
    password: str

class GoogleLoginRequest(BaseModel):
    id_token: Optional[str] = None
    email: Optional[EmailStr] = None
    full_name: Optional[str] = None

class ClerkLoginRequest(BaseModel):
    clerk_token: Optional[str] = None
    email: EmailStr
    full_name: Optional[str] = None

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: str
    full_name: str
    email: str
    apartment_id: Optional[int] = None
    house_id: Optional[int] = None
    apartment_name: Optional[str] = None

class UserProfile(BaseModel):
    id: int
    email: str
    full_name: str
    role: str
    apartment_id: Optional[int] = None
    house_id: Optional[int] = None
    phone: Optional[str] = None
    apartment_name: Optional[str] = None

class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str
