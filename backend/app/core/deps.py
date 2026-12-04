from typing import AsyncGenerator, Optional, List
from fastapi import Depends, HTTPException, status, Header
from fastapi.security import OAuth2PasswordBearer
import jwt
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.config import settings
from app.core.database import get_db
from app.models.user import User, UserRole, UserStatus
from app.models.house import House

oauth2_scheme = OAuth2PasswordBearer(tokenUrl=f"{settings.API_V1_STR}/auth/login")

class CurrentTenantUser:
    def __init__(
        self,
        user: User,
        role: UserRole,
        apartment_id: Optional[int],
        house_id: Optional[int] = None,
        owner_id: Optional[int] = None
    ):
        self.user = user
        self.role = role
        self.apartment_id = apartment_id
        self.house_id = house_id
        self.owner_id = owner_id

async def get_current_user(
    db: AsyncSession = Depends(get_db),
    token: str = Depends(oauth2_scheme)
) -> User:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        user_id_str: str = payload.get("sub")
        if user_id_str is None:
            raise credentials_exception
        user_id = int(user_id_str)
    except Exception:
        raise credentials_exception

    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()

    if not user:
        raise credentials_exception
    if user.status != UserStatus.ACTIVE:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Inactive user account"
        )
    return user

async def get_current_tenant_user(
    current_user: User = Depends(get_current_user),
    x_apartment_context: Optional[str] = Header(None, alias="X-Apartment-Context"),
    db: AsyncSession = Depends(get_db)
) -> CurrentTenantUser:
    apartment_id = current_user.apartment_id
    house_id = None
    owner_id = None

    # If Super Admin, allow context switching via header if provided
    if current_user.role == UserRole.SUPER_ADMIN:
        if x_apartment_context and x_apartment_context.isdigit():
            apartment_id = int(x_apartment_context)

    # If House Owner, find their assigned house_id
    if current_user.role == UserRole.HOUSE_OWNER:
        owner_id = current_user.id
        result = await db.execute(select(House).where(House.owner_id == current_user.id))
        house = result.scalar_one_or_none()
        if house:
            house_id = house.id

    return CurrentTenantUser(
        user=current_user,
        role=current_user.role,
        apartment_id=apartment_id,
        house_id=house_id,
        owner_id=owner_id
    )

def require_roles(allowed_roles: List[UserRole]):
    async def role_checker(tenant_user: CurrentTenantUser = Depends(get_current_tenant_user)):
        if tenant_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Action forbidden. Required role in {[r.value for r in allowed_roles]}, got {tenant_user.role.value}"
            )
        return tenant_user
    return role_checker

def verify_tenant_isolation(tenant_user: CurrentTenantUser, target_apartment_id: int):
    """Enforce strict multi-tenant isolation"""
    if tenant_user.role == UserRole.SUPER_ADMIN:
        return
    if tenant_user.apartment_id != target_apartment_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: Cannot access data from another apartment"
        )

def verify_owner_house_access(tenant_user: CurrentTenantUser, target_house_id: int):
    """Enforce strict house owner access control"""
    if tenant_user.role in [UserRole.SUPER_ADMIN, UserRole.APARTMENT_ADMIN]:
        return
    if tenant_user.role == UserRole.HOUSE_OWNER:
        if tenant_user.house_id != target_house_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Forbidden: House owners can only access their own house data"
            )
