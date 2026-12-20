from typing import Optional

import jwt
from fastapi import Depends, Header, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.permissions import Permission, has_permission
from app.models.apartment import Apartment, ApartmentStatus
from app.models.house import House
from app.models.user import User, UserRole, UserStatus

oauth2_scheme = OAuth2PasswordBearer(tokenUrl=f"{settings.API_V1_STR}/auth/login")


class CurrentTenantUser:
    def __init__(
        self,
        user: User,
        role: UserRole,
        apartment_id: Optional[int],
        house_id: Optional[int] = None,
        owner_id: Optional[int] = None,
    ):
        self.user = user
        self.role = role
        self.apartment_id = apartment_id
        self.house_id = house_id
        self.owner_id = owner_id

    def can(self, permission: Permission) -> bool:
        return has_permission(self.role, permission)

    @property
    def is_house_owner(self) -> bool:
        return self.role == UserRole.HOUSE_OWNER


async def get_current_user(
    db: AsyncSession = Depends(get_db),
    token: str = Depends(oauth2_scheme),
) -> User:
    """Authenticated user. Does NOT enforce the forced password change, so it is
    only used by /auth/me and /auth/change-password."""
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        user_id = int(payload.get("sub"))
    except Exception:
        raise credentials_exception

    user = await db.get(User, user_id)
    if not user:
        raise credentials_exception
    if user.status != UserStatus.ACTIVE:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Inactive user account")
    return user


async def get_current_tenant_user(
    current_user: User = Depends(get_current_user),
    x_apartment_context: Optional[str] = Header(None, alias="X-Apartment-Context"),
    db: AsyncSession = Depends(get_db),
) -> CurrentTenantUser:
    if current_user.must_change_password:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="PASSWORD_CHANGE_REQUIRED",
        )

    apartment_id = current_user.apartment_id
    house_id = None
    owner_id = None

    if current_user.role == UserRole.SUPER_ADMIN:
        apartment_id = None
        if x_apartment_context and x_apartment_context.isdigit():
            apt = await db.get(Apartment, int(x_apartment_context))
            if apt:
                apartment_id = apt.id
    elif apartment_id is not None:
        apt = await db.get(Apartment, apartment_id)
        if not apt or apt.status != ApartmentStatus.ACTIVE:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This apartment is suspended. Contact the platform administrator.",
            )

    if current_user.role == UserRole.HOUSE_OWNER:
        owner_id = current_user.id
        result = await db.execute(
            select(House.id).where(House.owner_id == current_user.id).order_by(House.id).limit(1)
        )
        house_id = result.scalar_one_or_none()

    return CurrentTenantUser(
        user=current_user,
        role=current_user.role,
        apartment_id=apartment_id,
        house_id=house_id,
        owner_id=owner_id,
    )


async def get_apartment_user(
    tenant_user: CurrentTenantUser = Depends(get_current_tenant_user),
) -> CurrentTenantUser:
    """A tenant user that has an apartment selected (super admins must pick one)."""
    if not tenant_user.apartment_id:
        raise HTTPException(status_code=400, detail="Apartment context required")
    return tenant_user


def require_permission(permission: Permission, needs_apartment: bool = True):
    base = get_apartment_user if needs_apartment else get_current_tenant_user

    async def checker(tenant_user: CurrentTenantUser = Depends(base)) -> CurrentTenantUser:
        if not tenant_user.can(permission):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Your role ({tenant_user.role.value}) is not allowed to do this ({permission.value})",
            )
        return tenant_user

    return checker


def resolve_house_scope(tenant_user: CurrentTenantUser, requested_house_id: Optional[int]) -> Optional[int]:
    """Return the house a request may look at.

    House owners are pinned to their own house; everyone else may pass any house_id
    (or None for all houses).
    """
    if tenant_user.is_house_owner:
        if tenant_user.house_id is None:
            raise HTTPException(status_code=404, detail="No house is assigned to your account yet")
        if requested_house_id and requested_house_id != tenant_user.house_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="House owners can only access their own house",
            )
        return tenant_user.house_id
    return requested_house_id
