from fastapi import APIRouter, Depends, HTTPException, status
from typing import List
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update

from app.core.database import get_db
from app.core.deps import get_current_tenant_user, require_roles, CurrentTenantUser, verify_owner_house_access
from app.core.security import get_password_hash
from app.models.house import House, HouseStatus
from app.models.user import User, UserRole, UserStatus
from app.schemas.house import HouseCreate, HouseUpdate, HouseResponse
from app.services.ledger_service import LedgerService

router = APIRouter(prefix="/houses", tags=["Houses"])

@router.get("", response_model=List[HouseResponse])
async def list_houses(
    tenant_user: CurrentTenantUser = Depends(get_current_tenant_user),
    db: AsyncSession = Depends(get_db)
):
    if not tenant_user.apartment_id:
        raise HTTPException(status_code=400, detail="Apartment context required")

    # If house owner, restrict list to their own house
    query = select(House).where(House.apartment_id == tenant_user.apartment_id)
    if tenant_user.role == UserRole.HOUSE_OWNER:
        query = query.where(House.id == tenant_user.house_id)

    result = await db.execute(query.order_by(House.house_number.asc()))
    houses = result.scalars().all()

    response = []
    for h in houses:
        balance = await LedgerService.get_latest_running_balance(db, h.id)
        owner_name = None
        owner_email = None
        if h.owner_id:
            u_res = await db.execute(select(User).where(User.id == h.owner_id))
            u = u_res.scalar_one_or_none()
            if u:
                owner_name = u.full_name
                owner_email = u.email

        response.append(HouseResponse(
            id=h.id,
            apartment_id=h.apartment_id,
            house_number=h.house_number,
            block=h.block,
            floor=h.floor,
            owner_id=h.owner_id,
            owner_name=owner_name,
            owner_email=owner_email,
            occupancy_status=h.occupancy_status,
            status=h.status,
            balance=balance,
            created_at=h.created_at
        ))
    return response

@router.post("", response_model=HouseResponse, status_code=status.HTTP_201_CREATED)
async def create_house(
    house_data: HouseCreate,
    tenant_user: CurrentTenantUser = Depends(require_roles([UserRole.SUPER_ADMIN, UserRole.APARTMENT_ADMIN])),
    db: AsyncSession = Depends(get_db)
):
    if not tenant_user.apartment_id:
        raise HTTPException(status_code=400, detail="Apartment context required")

    # Check duplicate house number
    dup = await db.execute(
        select(House).where(
            House.apartment_id == tenant_user.apartment_id,
            House.house_number == house_data.house_number
        )
    )
    if dup.scalar_one_or_none():
        raise HTTPException(status_code=400, detail=f"House number '{house_data.house_number}' already exists")

    owner_id = house_data.owner_id

    # If owner inline creation requested
    if not owner_id and house_data.owner_email and house_data.owner_name and house_data.owner_password:
        # Check duplicate email
        ex = await db.execute(select(User).where(User.email == house_data.owner_email))
        if ex.scalar_one_or_none():
            raise HTTPException(status_code=400, detail="Owner email already exists")

        owner_user = User(
            apartment_id=tenant_user.apartment_id,
            email=house_data.owner_email,
            hashed_password=get_password_hash(house_data.owner_password),
            role=UserRole.HOUSE_OWNER,
            full_name=house_data.owner_name,
            phone=house_data.owner_phone,
            status=UserStatus.ACTIVE
        )
        db.add(owner_user)
        await db.flush()
        owner_id = owner_user.id

    house = House(
        apartment_id=tenant_user.apartment_id,
        house_number=house_data.house_number,
        block=house_data.block,
        floor=house_data.floor,
        owner_id=owner_id,
        occupancy_status=house_data.occupancy_status,
        status=HouseStatus.ACTIVE
    )
    db.add(house)
    await db.commit()
    await db.refresh(house)

    owner_name = house_data.owner_name
    owner_email = house_data.owner_email
    if owner_id and not owner_name:
        u_res = await db.execute(select(User).where(User.id == owner_id))
        u = u_res.scalar_one_or_none()
        if u:
            owner_name = u.full_name
            owner_email = u.email

    return HouseResponse(
        id=house.id,
        apartment_id=house.apartment_id,
        house_number=house.house_number,
        block=house.block,
        floor=house.floor,
        owner_id=house.owner_id,
        owner_name=owner_name,
        owner_email=owner_email,
        occupancy_status=house.occupancy_status,
        status=house.status,
        balance=0.0,
        created_at=house.created_at
    )

@router.get("/{house_id}", response_model=HouseResponse)
async def get_house(
    house_id: int,
    tenant_user: CurrentTenantUser = Depends(get_current_tenant_user),
    db: AsyncSession = Depends(get_db)
):
    verify_owner_house_access(tenant_user, house_id)

    result = await db.execute(
        select(House).where(
            House.id == house_id,
            House.apartment_id == tenant_user.apartment_id
        )
    )
    house = result.scalar_one_or_none()
    if not house:
        raise HTTPException(status_code=404, detail="House not found")

    balance = await LedgerService.get_latest_running_balance(db, house.id)
    owner_name = None
    owner_email = None
    if house.owner_id:
        u_res = await db.execute(select(User).where(User.id == house.owner_id))
        u = u_res.scalar_one_or_none()
        if u:
            owner_name = u.full_name
            owner_email = u.email

    return HouseResponse(
        id=house.id,
        apartment_id=house.apartment_id,
        house_number=house.house_number,
        block=house.block,
        floor=house.floor,
        owner_id=house.owner_id,
        owner_name=owner_name,
        owner_email=owner_email,
        occupancy_status=house.occupancy_status,
        status=house.status,
        balance=balance,
        created_at=house.created_at
    )
