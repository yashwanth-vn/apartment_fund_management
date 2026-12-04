from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
import httpx

from app.core.database import get_db
from app.core.security import verify_password, get_password_hash, create_access_token
from app.core.deps import get_current_user
from app.models.user import User, UserRole, UserStatus
from app.models.house import House
from app.models.apartment import Apartment
from app.schemas.auth import (
    LoginRequest, TokenResponse, UserProfile,
    ChangePasswordRequest, GoogleLoginRequest, ClerkLoginRequest
)

router = APIRouter(prefix="/auth", tags=["Authentication"])

@router.post("/login", response_model=TokenResponse)
async def login(login_req: LoginRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).where(User.email == login_req.email))
    user = result.scalar_one_or_none()

    if not user or not verify_password(login_req.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password"
        )

    if user.status != UserStatus.ACTIVE:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is inactive"
        )

    return await create_user_session_response(user, db)

@router.post("/clerk-login", response_model=TokenResponse)
async def clerk_login(req: ClerkLoginRequest, db: AsyncSession = Depends(get_db)):
    email_to_check = req.email.lower().strip()

    result = await db.execute(select(User).where(User.email == email_to_check))
    user = result.scalar_one_or_none()

    # If user is not found, check if it's super admin or default admin attempt
    if not user:
        if email_to_check == "superadmin@aptkeep.com":
            user = User(
                email=email_to_check,
                hashed_password=get_password_hash("admin123"),
                role=UserRole.SUPER_ADMIN,
                full_name=req.full_name or "Global Super Admin",
                status=UserStatus.ACTIVE
            )
            db.add(user)
            await db.commit()
            await db.refresh(user)
        elif email_to_check == "admin@emerald.com":
            # Fetch Emerald apartment
            apt_res = await db.execute(select(Apartment).where(Apartment.code == "EMERALD"))
            apt = apt_res.scalar_one_or_none()
            if apt:
                user = User(
                    apartment_id=apt.id,
                    email=email_to_check,
                    hashed_password=get_password_hash("admin123"),
                    role=UserRole.APARTMENT_ADMIN,
                    full_name=req.full_name or "Marcus Vance (Admin)",
                    status=UserStatus.ACTIVE
                )
                db.add(user)
                await db.commit()
                await db.refresh(user)

    if not user:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Email ({email_to_check}) is not registered in AptKeep. Please ask your Apartment Admin to register your email and assign a House Unit."
        )

    if user.status != UserStatus.ACTIVE:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is inactive"
        )

    return await create_user_session_response(user, db)

@router.post("/google-login", response_model=TokenResponse)
async def google_login(req: GoogleLoginRequest, db: AsyncSession = Depends(get_db)):
    email_to_check = None

    # If Google ID Token is provided, verify with Google TokenInfo API
    if req.id_token:
        try:
            async with httpx.AsyncClient() as client:
                g_res = await client.get(
                    f"https://oauth2.googleapis.com/tokeninfo?id_token={req.id_token}",
                    timeout=5.0
                )
                if g_res.status_code == 200:
                    g_data = g_res.json()
                    email_to_check = g_data.get("email")
        except Exception as e:
            print("Google token verification warning:", e)

    # Fallback to direct email
    if not email_to_check and req.email:
        email_to_check = req.email.lower().strip()

    if not email_to_check:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Valid Google ID Token or Email address is required"
        )

    result = await db.execute(select(User).where(User.email == email_to_check))
    user = result.scalar_one_or_none()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Google account ({email_to_check}) is not registered in AptKeep yet. Please ask your Apartment Admin to add your email."
        )

    if user.status != UserStatus.ACTIVE:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is inactive"
        )

    return await create_user_session_response(user, db)

async def create_user_session_response(user: User, db: AsyncSession) -> TokenResponse:
    # Find owner house if applicable
    house_id = None
    if user.role == UserRole.HOUSE_OWNER:
        house_res = await db.execute(select(House).where(House.owner_id == user.id))
        house = house_res.scalar_one_or_none()
        if house:
            house_id = house.id

    # Fetch apartment name if applicable
    apartment_name = None
    if user.apartment_id:
        apt_res = await db.execute(select(Apartment).where(Apartment.id == user.apartment_id))
        apt = apt_res.scalar_one_or_none()
        if apt:
            apartment_name = apt.name

    access_token = create_access_token(
        subject=user.id,
        role=user.role.value,
        apartment_id=user.apartment_id,
        house_id=house_id,
        owner_id=user.id if user.role == UserRole.HOUSE_OWNER else None
    )

    return TokenResponse(
        access_token=access_token,
        role=user.role.value,
        full_name=user.full_name,
        email=user.email,
        apartment_id=user.apartment_id,
        house_id=house_id,
        apartment_name=apartment_name
    )

@router.get("/me", response_model=UserProfile)
async def get_me(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    house_id = None
    if current_user.role == UserRole.HOUSE_OWNER:
        house_res = await db.execute(select(House).where(House.owner_id == current_user.id))
        house = house_res.scalar_one_or_none()
        if house:
            house_id = house.id

    apartment_name = None
    if current_user.apartment_id:
        apt_res = await db.execute(select(Apartment).where(Apartment.id == current_user.apartment_id))
        apt = apt_res.scalar_one_or_none()
        if apt:
            apartment_name = apt.name

    return UserProfile(
        id=current_user.id,
        email=current_user.email,
        full_name=current_user.full_name,
        role=current_user.role.value,
        apartment_id=current_user.apartment_id,
        house_id=house_id,
        phone=current_user.phone,
        apartment_name=apartment_name
    )

@router.post("/change-password")
async def change_password(
    req: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    if not verify_password(req.current_password, current_user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Incorrect current password"
        )
    if len(req.new_password) < 6:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must be at least 6 characters"
        )

    current_user.hashed_password = get_password_hash(req.new_password)
    await db.commit()
    return {"message": "Password updated successfully"}
