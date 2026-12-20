from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.permissions import permissions_for
from app.core.rate_limit import login_throttle
from app.core.security import (
    create_access_token,
    get_password_hash,
    validate_password_strength,
    verify_password,
)
from app.models.apartment import Apartment, ApartmentStatus
from app.models.user import User, UserRole, UserStatus
from app.schemas.auth import ChangePasswordRequest, LoginRequest, TokenResponse, UserProfile
from app.services.audit import record_audit
from app.services.user_service import house_for_owner


def client_ip_of(request: Request) -> str:
    """Real client IP. Behind N trusted proxies, the Nth entry from the right of
    X-Forwarded-For is the one the outermost proxy saw (left entries can be forged)."""
    hops = settings.TRUSTED_PROXY_HOPS
    if hops > 0:
        chain = [h.strip() for h in request.headers.get("x-forwarded-for", "").split(",") if h.strip()]
        if len(chain) >= hops:
            return chain[-hops]
    return request.client.host if request.client else "unknown"


router = APIRouter(prefix="/auth", tags=["Authentication"])

# Accounts are only ever created by an administrator (see /users, /owners and
# /super-admin/apartments). There is intentionally no sign-up endpoint.


async def build_profile(db: AsyncSession, user: User) -> UserProfile:
    house_id = None
    if user.role == UserRole.HOUSE_OWNER:
        house = await house_for_owner(db, user.id)
        house_id = house.id if house else None

    apartment_name = None
    if user.apartment_id:
        apt = await db.get(Apartment, user.apartment_id)
        apartment_name = apt.name if apt else None

    return UserProfile(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user.role.value,
        apartment_id=user.apartment_id,
        house_id=house_id,
        phone=user.phone,
        apartment_name=apartment_name,
        must_change_password=user.must_change_password,
        permissions=permissions_for(user.role),
        last_login_at=user.last_login_at,
    )


@router.post("/login", response_model=TokenResponse)
async def login(login_req: LoginRequest, request: Request, db: AsyncSession = Depends(get_db)):
    email = login_req.email.lower().strip()
    client_ip = client_ip_of(request)
    throttle_key = f"{email}|{client_ip}"

    if login_throttle.is_locked(throttle_key):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many failed login attempts. Please wait a few minutes and try again.",
        )

    user = (await db.execute(select(User).where(func.lower(User.email) == email))).scalar_one_or_none()

    if not user or not verify_password(login_req.password, user.hashed_password):
        login_throttle.record_failure(throttle_key)
        if user:
            record_audit(db, "LOGIN_FAILED", "User", f"Failed login for {email} from {client_ip}",
                         apartment_id=user.apartment_id, user_id=user.id)
            await db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Incorrect email or password")

    if user.status != UserStatus.ACTIVE:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="User account is inactive")

    if user.role != UserRole.SUPER_ADMIN and user.apartment_id:
        apt = await db.get(Apartment, user.apartment_id)
        if not apt or apt.status != ApartmentStatus.ACTIVE:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This apartment is suspended. Contact the platform administrator.",
            )

    login_throttle.reset(throttle_key)
    user.last_login_at = datetime.now(timezone.utc)
    record_audit(db, "LOGIN", "User", f"Login from {client_ip}", apartment_id=user.apartment_id, user_id=user.id)
    await db.commit()

    profile = await build_profile(db, user)
    token = create_access_token(subject=user.id, role=user.role.value, apartment_id=user.apartment_id)
    return TokenResponse(access_token=token, **profile.model_dump())


@router.get("/me", response_model=UserProfile)
async def get_me(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return await build_profile(db, current_user)


@router.post("/change-password", response_model=UserProfile)
async def change_password(
    req: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if not verify_password(req.current_password, current_user.hashed_password):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Incorrect current password")
    if req.new_password == req.current_password:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="New password must be different")
    validate_password_strength(req.new_password)

    current_user.hashed_password = get_password_hash(req.new_password)
    current_user.must_change_password = False
    record_audit(db, "CHANGE_PASSWORD", "User", "User changed own password",
                 apartment_id=current_user.apartment_id, user_id=current_user.id)
    await db.commit()
    return await build_profile(db, current_user)
