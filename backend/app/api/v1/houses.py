from typing import Dict, List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import CurrentTenantUser, get_apartment_user, require_permission, resolve_house_scope
from app.core.money import ZERO
from app.core.permissions import Permission
from app.models.contribution import Contribution
from app.models.house import House, HouseStatus
from app.models.ledger import LedgerEntry
from app.models.user import User, UserRole
from app.schemas.house import HouseCreate, HouseResponse, HouseUpdate
from app.services.audit import record_audit
from app.services.ledger_service import LedgerService
from app.services.user_service import create_user_account

router = APIRouter(prefix="/houses", tags=["Houses"])


def to_house_response(h: House, owner: User | None, balance=ZERO, temporary_password=None) -> HouseResponse:
    return HouseResponse(
        id=h.id,
        apartment_id=h.apartment_id,
        house_number=h.house_number,
        block=h.block,
        floor=h.floor,
        owner_id=h.owner_id,
        owner_name=owner.full_name if owner else None,
        owner_email=owner.email if owner else None,
        occupancy_status=h.occupancy_status,
        status=h.status,
        balance=balance,
        created_at=h.created_at,
        temporary_password=temporary_password,
    )


async def get_house_or_404(db: AsyncSession, apartment_id: int, house_id: int) -> House:
    house = (await db.execute(
        select(House).where(House.id == house_id, House.apartment_id == apartment_id)
    )).scalar_one_or_none()
    if not house:
        raise HTTPException(status_code=404, detail="House not found")
    return house


async def check_owner_assignable(db: AsyncSession, apartment_id: int, owner_id: int, house_id: int | None = None) -> User:
    owner = (await db.execute(
        select(User).where(User.id == owner_id, User.apartment_id == apartment_id, User.role == UserRole.HOUSE_OWNER)
    )).scalar_one_or_none()
    if not owner:
        raise HTTPException(400, "Owner must be a house owner account in this apartment")
    q = select(House.house_number).where(House.owner_id == owner_id)
    if house_id:
        q = q.where(House.id != house_id)
    other = (await db.execute(q)).scalar_one_or_none()
    if other:
        raise HTTPException(400, f"This owner is already assigned to house {other}")
    return owner


async def ensure_number_free(db: AsyncSession, apartment_id: int, number: str, exclude_id: int | None = None):
    q = select(House.id).where(House.apartment_id == apartment_id, House.house_number == number)
    if exclude_id:
        q = q.where(House.id != exclude_id)
    if (await db.execute(q)).first():
        raise HTTPException(400, f"House number '{number}' already exists")


@router.get("", response_model=List[HouseResponse])
async def list_houses(
    actor: CurrentTenantUser = Depends(get_apartment_user),
    db: AsyncSession = Depends(get_db),
):
    q = select(House).where(House.apartment_id == actor.apartment_id)
    if actor.is_house_owner:
        if actor.house_id is None:
            return []
        q = q.where(House.id == actor.house_id)
    houses = (await db.execute(q.order_by(House.house_number.asc()))).scalars().all()

    owner_ids = {h.owner_id for h in houses if h.owner_id}
    owners: Dict[int, User] = {}
    if owner_ids:
        owners = {u.id: u for u in (await db.execute(select(User).where(User.id.in_(owner_ids)))).scalars()}
    balances = await LedgerService.get_balances(db, [h.id for h in houses])

    return [to_house_response(h, owners.get(h.owner_id), balances.get(h.id, ZERO)) for h in houses]


@router.post("", response_model=HouseResponse, status_code=status.HTTP_201_CREATED)
async def create_house(
    data: HouseCreate,
    actor: CurrentTenantUser = Depends(require_permission(Permission.HOUSES_MANAGE)),
    db: AsyncSession = Depends(get_db),
):
    await ensure_number_free(db, actor.apartment_id, data.house_number)

    owner = None
    plain = None
    if data.owner_id:
        owner = await check_owner_assignable(db, actor.apartment_id, data.owner_id)
    elif data.owner_email and data.owner_name:
        if not actor.can(Permission.USERS_MANAGE):
            raise HTTPException(403, "You are not allowed to create user accounts")
        owner, plain = await create_user_account(
            db,
            email=data.owner_email,
            full_name=data.owner_name.strip(),
            role=UserRole.HOUSE_OWNER,
            apartment_id=actor.apartment_id,
            created_by_id=actor.user.id,
            phone=data.owner_phone,
            password=data.owner_password,
        )

    house = House(
        apartment_id=actor.apartment_id,
        house_number=data.house_number,
        block=data.block,
        floor=data.floor,
        owner_id=owner.id if owner else None,
        occupancy_status=data.occupancy_status,
        status=HouseStatus.ACTIVE,
    )
    db.add(house)
    record_audit(db, "CREATE_HOUSE", "House", f"Created house {data.house_number}"
                 + (f" with owner {owner.email}" if owner else ""),
                 apartment_id=actor.apartment_id, user_id=actor.user.id)
    await db.commit()
    await db.refresh(house)
    return to_house_response(house, owner, ZERO, temporary_password=plain)


@router.get("/{house_id}", response_model=HouseResponse)
async def get_house(
    house_id: int,
    actor: CurrentTenantUser = Depends(get_apartment_user),
    db: AsyncSession = Depends(get_db),
):
    resolve_house_scope(actor, house_id)
    house = await get_house_or_404(db, actor.apartment_id, house_id)
    owner = await db.get(User, house.owner_id) if house.owner_id else None
    return to_house_response(house, owner, await LedgerService.get_balance(db, house.id))


@router.patch("/{house_id}", response_model=HouseResponse)
async def update_house(
    house_id: int,
    data: HouseUpdate,
    actor: CurrentTenantUser = Depends(require_permission(Permission.HOUSES_MANAGE)),
    db: AsyncSession = Depends(get_db),
):
    house = await get_house_or_404(db, actor.apartment_id, house_id)
    fields = data.model_dump(exclude_unset=True)

    if "house_number" in fields and data.house_number != house.house_number:
        await ensure_number_free(db, actor.apartment_id, data.house_number, exclude_id=house.id)
        house.house_number = data.house_number
    if "block" in fields:
        house.block = data.block
    if "floor" in fields:
        house.floor = data.floor
    if data.occupancy_status is not None:
        house.occupancy_status = data.occupancy_status
    if data.status is not None:
        house.status = data.status
    if "owner_id" in fields:
        if not data.owner_id:  # None or 0 -> unassign
            house.owner_id = None
        else:
            await check_owner_assignable(db, actor.apartment_id, data.owner_id, house_id=house.id)
            house.owner_id = data.owner_id

    record_audit(db, "UPDATE_HOUSE", "House", f"Updated house {house.house_number}: {sorted(fields)}",
                 apartment_id=actor.apartment_id, user_id=actor.user.id)
    await db.commit()
    await db.refresh(house)
    owner = await db.get(User, house.owner_id) if house.owner_id else None
    return to_house_response(house, owner, await LedgerService.get_balance(db, house.id))


@router.delete("/{house_id}")
async def delete_house(
    house_id: int,
    actor: CurrentTenantUser = Depends(require_permission(Permission.HOUSES_MANAGE)),
    db: AsyncSession = Depends(get_db),
):
    house = await get_house_or_404(db, actor.apartment_id, house_id)
    has_history = (await db.execute(select(LedgerEntry.id).where(LedgerEntry.house_id == house.id).limit(1))).first() \
        or (await db.execute(select(Contribution.id).where(Contribution.house_id == house.id).limit(1))).first()
    if has_history:
        raise HTTPException(
            400, "This house has financial history and cannot be deleted. Set its status to inactive instead."
        )
    record_audit(db, "DELETE_HOUSE", "House", f"Deleted house {house.house_number}",
                 apartment_id=actor.apartment_id, user_id=actor.user.id)
    await db.delete(house)
    await db.commit()
    return {"message": "House deleted"}
