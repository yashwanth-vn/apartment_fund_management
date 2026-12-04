from fastapi import APIRouter, Depends, HTTPException, status
from typing import List
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.database import get_db
from app.core.deps import require_roles, CurrentTenantUser
from app.core.security import get_password_hash
from app.models.user import User, UserRole, UserStatus
from app.models.house import House, HouseStatus, OccupancyStatus
from app.schemas.house import UserCreate, UserResponse, UserUpdate
from app.services.ledger_service import LedgerService

router = APIRouter(prefix="/owners", tags=["House Owners"])

@router.get("", response_model=List[UserResponse])
async def list_owners(
    tenant_user: CurrentTenantUser = Depends(require_roles([UserRole.SUPER_ADMIN, UserRole.APARTMENT_ADMIN])),
    db: AsyncSession = Depends(get_db)
):
    if not tenant_user.apartment_id:
        raise HTTPException(status_code=400, detail="Apartment context required")

    result = await db.execute(
        select(User).where(
            User.apartment_id == tenant_user.apartment_id,
            User.role == UserRole.HOUSE_OWNER
        ).order_by(User.full_name.asc())
    )
    owners = result.scalars().all()

    response = []
    for o in owners:
        h_res = await db.execute(
            select(House).where(
                House.apartment_id == tenant_user.apartment_id,
                House.owner_id == o.id
            )
        )
        house = h_res.scalar_one_or_none()
        house_id = house.id if house else None
        house_number = house.house_number if house else None
        balance = 0.0
        if house:
            balance = await LedgerService.get_latest_running_balance(db, house.id)

        response.append(UserResponse(
            id=o.id,
            apartment_id=o.apartment_id,
            email=o.email,
            role=o.role,
            full_name=o.full_name,
            phone=o.phone,
            status=o.status,
            house_id=house_id,
            house_number=house_number,
            balance=balance,
            created_at=o.created_at
        ))

    return response

@router.post("", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def create_owner(
    owner_data: UserCreate,
    tenant_user: CurrentTenantUser = Depends(require_roles([UserRole.SUPER_ADMIN, UserRole.APARTMENT_ADMIN])),
    db: AsyncSession = Depends(get_db)
):
    if not tenant_user.apartment_id:
        raise HTTPException(status_code=400, detail="Apartment context required")

    # Duplicate check
    dup = await db.execute(select(User).where(User.email == owner_data.email))
    if dup.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="User with this email already exists")

    owner = User(
        apartment_id=tenant_user.apartment_id,
        email=owner_data.email,
        hashed_password=get_password_hash(owner_data.password),
        role=UserRole.HOUSE_OWNER,
        full_name=owner_data.full_name,
        phone=owner_data.phone,
        status=UserStatus.ACTIVE
    )
    db.add(owner)
    await db.flush()

    house_id = None
    house_number = owner_data.house_number

    # If house_number was specified, create or link House!
    if house_number and house_number.strip():
        # Check if house exists
        ex_h = await db.execute(
            select(House).where(
                House.apartment_id == tenant_user.apartment_id,
                House.house_number == house_number.strip()
            )
        )
        existing_house = ex_h.scalar_one_or_none()

        if existing_house:
            existing_house.owner_id = owner.id
            house_id = existing_house.id
        else:
            new_house = House(
                apartment_id=tenant_user.apartment_id,
                house_number=house_number.strip(),
                block=owner_data.block,
                floor=owner_data.floor,
                owner_id=owner.id,
                occupancy_status=OccupancyStatus.OCCUPIED,
                status=HouseStatus.ACTIVE
            )
            db.add(new_house)
            await db.flush()
            house_id = new_house.id

    await db.commit()
    await db.refresh(owner)

    return UserResponse(
        id=owner.id,
        apartment_id=owner.apartment_id,
        email=owner.email,
        role=owner.role,
        full_name=owner.full_name,
        phone=owner.phone,
        status=owner.status,
        house_id=house_id,
        house_number=house_number,
        balance=0.0,
        created_at=owner.created_at
    )

@router.patch("/{owner_id}", response_model=UserResponse)
async def update_owner(
    owner_id: int,
    owner_data: UserUpdate,
    tenant_user: CurrentTenantUser = Depends(require_roles([UserRole.SUPER_ADMIN, UserRole.APARTMENT_ADMIN])),
    db: AsyncSession = Depends(get_db)
):
    res = await db.execute(
        select(User).where(
            User.id == owner_id,
            User.apartment_id == tenant_user.apartment_id,
            User.role == UserRole.HOUSE_OWNER
        )
    )
    owner = res.scalar_one_or_none()
    if not owner:
        raise HTTPException(status_code=404, detail="House owner not found")

    if owner_data.full_name is not None:
        owner.full_name = owner_data.full_name
    if owner_data.phone is not None:
        owner.phone = owner_data.phone
    if owner_data.status is not None:
        owner.status = owner_data.status
    if owner_data.password is not None and owner_data.password.strip():
        owner.hashed_password = get_password_hash(owner_data.password)

    await db.commit()
    await db.refresh(owner)

    # Fetch assigned house
    h_res = await db.execute(
        select(House).where(
            House.apartment_id == tenant_user.apartment_id,
            House.owner_id == owner.id
        )
    )
    house = h_res.scalar_one_or_none()
    balance = 0.0
    if house:
        balance = await LedgerService.get_latest_running_balance(db, house.id)

    return UserResponse(
        id=owner.id,
        apartment_id=owner.apartment_id,
        email=owner.email,
        role=owner.role,
        full_name=owner.full_name,
        phone=owner.phone,
        status=owner.status,
        house_id=house.id if house else None,
        house_number=house.house_number if house else None,
        balance=balance,
        created_at=owner.created_at
    )
