from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import CurrentTenantUser, require_permission
from app.core.money import to_money
from app.core.permissions import Permission
from app.models.apartment import Apartment, ApartmentStatus
from app.models.contribution import Contribution
from app.models.expense import Expense, ExpenseCategory
from app.models.house import House
from app.models.user import User, UserRole
from app.schemas.apartment import ApartmentCreate, ApartmentCreatedResponse, ApartmentResponse
from app.services.audit import record_audit
from app.services.user_service import create_user_account

router = APIRouter(prefix="/super-admin", tags=["Super Admin"])

platform_admin = require_permission(Permission.PLATFORM_MANAGE, needs_apartment=False)

DEFAULT_CATEGORIES = [
    ("Water Supply", "Municipal & tanker water supply"),
    ("Electricity", "Common area lighting, elevator & motor power"),
    ("Cleaning & Sanitation", "Housekeeping staff and cleaning supplies"),
    ("Security & Watchman", "Security staff payroll"),
    ("Repairs & Maintenance", "Plumbing, electrical & general repairs"),
    ("Generator Fuel", "Fuel for backup generator"),
    ("Elevator AMC", "Annual maintenance contract for elevators"),
    ("Miscellaneous", "Other common expenses"),
]


class StatusUpdate(BaseModel):
    status: ApartmentStatus


class DeleteConfirm(BaseModel):
    # Must equal the apartment code, to avoid accidental deletes.
    confirm_code: str


@router.get("/analytics")
async def get_platform_analytics(
    actor: CurrentTenantUser = Depends(platform_admin),
    db: AsyncSession = Depends(get_db),
):
    async def count(q):
        return await db.scalar(q) or 0

    return {
        "total_apartments": await count(select(func.count(Apartment.id))),
        "active_apartments": await count(select(func.count(Apartment.id)).where(Apartment.status == ApartmentStatus.ACTIVE)),
        "suspended_apartments": await count(select(func.count(Apartment.id)).where(Apartment.status == ApartmentStatus.SUSPENDED)),
        "total_houses": await count(select(func.count(House.id))),
        "total_owners": await count(select(func.count(User.id)).where(User.role == UserRole.HOUSE_OWNER)),
        "total_contributions": float(to_money(await db.scalar(
            select(func.coalesce(func.sum(Contribution.amount), 0)).where(Contribution.reversed_at.is_(None))
        ))),
        "total_expenses": float(to_money(await db.scalar(select(func.coalesce(func.sum(Expense.amount), 0))))),
    }


@router.get("/apartments", response_model=List[ApartmentResponse])
async def list_all_apartments(
    actor: CurrentTenantUser = Depends(platform_admin),
    db: AsyncSession = Depends(get_db),
):
    return (await db.execute(select(Apartment).order_by(Apartment.id.desc()))).scalars().all()


@router.post("/apartments", response_model=ApartmentCreatedResponse, status_code=status.HTTP_201_CREATED)
async def create_apartment(
    data: ApartmentCreate,
    actor: CurrentTenantUser = Depends(platform_admin),
    db: AsyncSession = Depends(get_db),
):
    if (await db.execute(select(Apartment.id).where(Apartment.code == data.code))).first():
        raise HTTPException(status_code=400, detail="Apartment code already exists")

    apartment = Apartment(
        name=data.name,
        code=data.code,
        logo_url=data.logo_url,
        address=data.address,
        contact_email=data.contact_email,
        contact_phone=data.contact_phone,
        status=ApartmentStatus.ACTIVE,
    )
    db.add(apartment)
    await db.flush()

    admin, plain = await create_user_account(
        db,
        email=data.admin_email,
        full_name=data.admin_name,
        role=UserRole.APARTMENT_ADMIN,
        apartment_id=apartment.id,
        created_by_id=actor.user.id,
        phone=data.contact_phone,
        password=data.admin_password,
    )
    for name, desc in DEFAULT_CATEGORIES:
        db.add(ExpenseCategory(apartment_id=apartment.id, name=name, description=desc, is_default=True))

    record_audit(db, "CREATE_APARTMENT", "Apartment", f"Created {data.code} with admin {admin.email}",
                 apartment_id=apartment.id, user_id=actor.user.id)
    await db.commit()
    await db.refresh(apartment)
    return ApartmentCreatedResponse(
        apartment=ApartmentResponse.model_validate(apartment),
        admin_email=admin.email,
        temporary_password=plain,
    )


@router.patch("/apartments/{apartment_id}/status", response_model=ApartmentResponse)
async def update_apartment_status(
    apartment_id: int,
    data: StatusUpdate,
    actor: CurrentTenantUser = Depends(platform_admin),
    db: AsyncSession = Depends(get_db),
):
    apt = await db.get(Apartment, apartment_id)
    if not apt:
        raise HTTPException(status_code=404, detail="Apartment not found")
    apt.status = data.status
    record_audit(db, "UPDATE_APARTMENT_STATUS", "Apartment", f"{apt.code} -> {data.status.value}",
                 apartment_id=apt.id, user_id=actor.user.id)
    await db.commit()
    await db.refresh(apt)
    return apt


@router.delete("/apartments/{apartment_id}")
async def delete_apartment(
    apartment_id: int,
    data: DeleteConfirm,
    actor: CurrentTenantUser = Depends(platform_admin),
    db: AsyncSession = Depends(get_db),
):
    apt = await db.get(Apartment, apartment_id)
    if not apt:
        raise HTTPException(status_code=404, detail="Apartment not found")
    if data.confirm_code.strip().upper() != apt.code:
        raise HTTPException(status_code=400, detail="Confirmation code does not match the apartment code")
    record_audit(db, "DELETE_APARTMENT", "Apartment", f"Deleted apartment {apt.code} ({apt.name})",
                 user_id=actor.user.id)
    await db.delete(apt)
    await db.commit()
    return {"message": "Apartment deleted successfully"}
