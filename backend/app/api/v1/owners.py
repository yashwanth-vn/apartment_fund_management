from typing import Dict, List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import CurrentTenantUser, require_permission
from app.core.money import ZERO
from app.core.permissions import Permission
from app.models.house import House, HouseStatus, OccupancyStatus
from app.models.user import User, UserRole
from app.schemas.house import OwnerCreate, OwnerResponse, OwnerUpdate
from app.services.audit import record_audit
from app.services.ledger_service import LedgerService
from app.services.user_service import create_user_account, house_for_owner

router = APIRouter(prefix="/owners", tags=["House Owners"])


def to_owner_response(o: User, house: House | None, balance=ZERO, temporary_password=None) -> OwnerResponse:
    return OwnerResponse(
        id=o.id,
        apartment_id=o.apartment_id,
        email=o.email,
        role=o.role,
        full_name=o.full_name,
        phone=o.phone,
        status=o.status,
        must_change_password=o.must_change_password,
        house_id=house.id if house else None,
        house_number=house.house_number if house else None,
        balance=balance,
        created_at=o.created_at,
        temporary_password=temporary_password,
    )


@router.get("", response_model=List[OwnerResponse])
async def list_owners(
    actor: CurrentTenantUser = Depends(require_permission(Permission.USERS_READ)),
    db: AsyncSession = Depends(get_db),
):
    owners = (await db.execute(
        select(User)
        .where(User.apartment_id == actor.apartment_id, User.role == UserRole.HOUSE_OWNER)
        .order_by(User.full_name.asc())
    )).scalars().all()

    houses: Dict[int, House] = {}
    if owners:
        res = await db.execute(
            select(House).where(House.owner_id.in_([o.id for o in owners])).order_by(House.id)
        )
        for h in res.scalars():
            houses.setdefault(h.owner_id, h)
    balances = await LedgerService.get_balances(db, [h.id for h in houses.values()])

    return [
        to_owner_response(o, houses.get(o.id), balances.get(houses[o.id].id, ZERO) if o.id in houses else ZERO)
        for o in owners
    ]


@router.post("", response_model=OwnerResponse, status_code=status.HTTP_201_CREATED)
async def create_owner(
    data: OwnerCreate,
    actor: CurrentTenantUser = Depends(require_permission(Permission.USERS_MANAGE)),
    db: AsyncSession = Depends(get_db),
):
    owner, plain = await create_user_account(
        db,
        email=data.email,
        full_name=data.full_name,
        role=UserRole.HOUSE_OWNER,
        apartment_id=actor.apartment_id,
        created_by_id=actor.user.id,
        phone=data.phone,
        password=data.password,
    )

    house = None
    number = (data.house_number or "").strip()
    if number:
        house = (await db.execute(
            select(House).where(House.apartment_id == actor.apartment_id, House.house_number == number)
        )).scalar_one_or_none()
        if house:
            if house.owner_id:
                raise HTTPException(400, f"House {number} already has an owner. Unassign them first.")
            house.owner_id = owner.id
        else:
            house = House(
                apartment_id=actor.apartment_id,
                house_number=number,
                block=data.block,
                floor=data.floor,
                owner_id=owner.id,
                occupancy_status=OccupancyStatus.OCCUPIED,
                status=HouseStatus.ACTIVE,
            )
            db.add(house)
        await db.flush()

    record_audit(db, "CREATE_USER", "User",
                 f"Created house_owner account {owner.email}" + (f" for house {number}" if number else ""),
                 apartment_id=actor.apartment_id, user_id=actor.user.id)
    await db.commit()
    await db.refresh(owner)
    balance = await LedgerService.get_balance(db, house.id) if house else ZERO
    return to_owner_response(owner, house, balance, temporary_password=plain)


@router.patch("/{owner_id}", response_model=OwnerResponse)
async def update_owner(
    owner_id: int,
    data: OwnerUpdate,
    actor: CurrentTenantUser = Depends(require_permission(Permission.USERS_MANAGE)),
    db: AsyncSession = Depends(get_db),
):
    owner = (await db.execute(
        select(User).where(
            User.id == owner_id, User.apartment_id == actor.apartment_id, User.role == UserRole.HOUSE_OWNER
        )
    )).scalar_one_or_none()
    if not owner:
        raise HTTPException(status_code=404, detail="House owner not found")

    if data.full_name is not None:
        owner.full_name = data.full_name
    if data.phone is not None:
        owner.phone = data.phone
    if data.status is not None and data.status != owner.status:
        record_audit(db, "UPDATE_USER", "User", f"{owner.email} status -> {data.status.value}",
                     apartment_id=actor.apartment_id, user_id=actor.user.id)
        owner.status = data.status

    await db.commit()
    await db.refresh(owner)
    house = await house_for_owner(db, owner.id)
    balance = await LedgerService.get_balance(db, house.id) if house else ZERO
    return to_owner_response(owner, house, balance)
