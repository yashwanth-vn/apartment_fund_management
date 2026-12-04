from fastapi import APIRouter, Depends, HTTPException, status
from typing import List, Dict, Any
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, update, delete

from app.core.database import get_db
from app.core.deps import require_roles, CurrentTenantUser
from app.core.security import get_password_hash
from app.models.user import User, UserRole, UserStatus
from app.models.apartment import Apartment, ApartmentStatus
from app.models.house import House
from app.models.contribution import Contribution
from app.models.expense import Expense
from app.models.settlement import Settlement
from app.models.expense import ExpenseCategory
from app.schemas.apartment import ApartmentCreate, ApartmentResponse

router = APIRouter(prefix="/super-admin", tags=["Super Admin"])

@router.get("/analytics")
async def get_platform_analytics(
    tenant_user: CurrentTenantUser = Depends(require_roles([UserRole.SUPER_ADMIN])),
    db: AsyncSession = Depends(get_db)
):
    total_apartments = await db.scalar(select(func.count(Apartment.id)))
    active_apartments = await db.scalar(select(func.count(Apartment.id)).where(Apartment.status == ApartmentStatus.ACTIVE))
    suspended_apartments = await db.scalar(select(func.count(Apartment.id)).where(Apartment.status == ApartmentStatus.SUSPENDED))
    total_houses = await db.scalar(select(func.count(House.id)))
    total_owners = await db.scalar(select(func.count(User.id)).where(User.role == UserRole.HOUSE_OWNER))
    total_contributions = await db.scalar(select(func.coalesce(func.sum(Contribution.amount), 0.0)))
    total_expenses = await db.scalar(select(func.coalesce(func.sum(Expense.amount), 0.0)))

    return {
        "total_apartments": total_apartments,
        "active_apartments": active_apartments,
        "suspended_apartments": suspended_apartments,
        "total_houses": total_houses,
        "total_owners": total_owners,
        "total_contributions": round(total_contributions, 2),
        "total_expenses": round(total_expenses, 2),
    }

@router.get("/apartments", response_model=List[ApartmentResponse])
async def list_all_apartments(
    tenant_user: CurrentTenantUser = Depends(require_roles([UserRole.SUPER_ADMIN])),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(select(Apartment).order_by(Apartment.id.desc()))
    return result.scalars().all()

@router.post("/apartments", response_model=ApartmentResponse, status_code=status.HTTP_201_CREATED)
async def create_apartment(
    apt_data: ApartmentCreate,
    tenant_user: CurrentTenantUser = Depends(require_roles([UserRole.SUPER_ADMIN])),
    db: AsyncSession = Depends(get_db)
):
    # Check duplicate code
    existing = await db.execute(select(Apartment).where(Apartment.code == apt_data.code))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Apartment code already exists")

    # Check duplicate admin email
    existing_user = await db.execute(select(User).where(User.email == apt_data.admin_email))
    if existing_user.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Admin email already in use")

    apartment = Apartment(
        name=apt_data.name,
        code=apt_data.code.upper(),
        logo_url=apt_data.logo_url,
        address=apt_data.address,
        contact_email=apt_data.contact_email,
        contact_phone=apt_data.contact_phone,
        status=ApartmentStatus.ACTIVE
    )
    db.add(apartment)
    await db.flush()

    admin_user = User(
        apartment_id=apartment.id,
        email=apt_data.admin_email,
        hashed_password=get_password_hash(apt_data.admin_password),
        role=UserRole.APARTMENT_ADMIN,
        full_name=apt_data.admin_name,
        phone=apt_data.contact_phone,
        status=UserStatus.ACTIVE
    )
    db.add(admin_user)

    # Add default expense categories
    default_categories = ["Water Supply", "Electricity", "Cleaning", "Watchman Salary", "Repairs", "Security", "Miscellaneous"]
    for cat in default_categories:
        db.add(ExpenseCategory(
            apartment_id=apartment.id,
            name=cat,
            description=f"Default category for {cat}",
            is_default=True
        ))

    await db.commit()
    await db.refresh(apartment)
    return apartment

@router.patch("/apartments/{apartment_id}/status")
async def update_apartment_status(
    apartment_id: int,
    status_val: ApartmentStatus,
    tenant_user: CurrentTenantUser = Depends(require_roles([UserRole.SUPER_ADMIN])),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(select(Apartment).where(Apartment.id == apartment_id))
    apt = result.scalar_one_or_none()
    if not apt:
        raise HTTPException(status_code=404, detail="Apartment not found")

    apt.status = status_val
    await db.commit()
    return {"message": f"Apartment status updated to {status_val.value}"}

@router.delete("/apartments/{apartment_id}")
async def delete_apartment(
    apartment_id: int,
    tenant_user: CurrentTenantUser = Depends(require_roles([UserRole.SUPER_ADMIN])),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(select(Apartment).where(Apartment.id == apartment_id))
    apt = result.scalar_one_or_none()
    if not apt:
        raise HTTPException(status_code=404, detail="Apartment not found")

    await db.delete(apt)
    await db.commit()
    return {"message": "Apartment deleted successfully"}
