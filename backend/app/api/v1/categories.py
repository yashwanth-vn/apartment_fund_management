from fastapi import APIRouter, Depends, HTTPException, status
from typing import List
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.database import get_db
from app.core.deps import get_current_tenant_user, require_roles, CurrentTenantUser
from app.models.expense import ExpenseCategory
from app.models.user import UserRole
from app.schemas.expense import CategoryCreate, CategoryResponse

router = APIRouter(prefix="/categories", tags=["Expense Categories"])

@router.get("", response_model=List[CategoryResponse])
async def list_categories(
    tenant_user: CurrentTenantUser = Depends(get_current_tenant_user),
    db: AsyncSession = Depends(get_db)
):
    if not tenant_user.apartment_id:
        raise HTTPException(status_code=400, detail="Apartment context required")

    result = await db.execute(
        select(ExpenseCategory)
        .where(ExpenseCategory.apartment_id == tenant_user.apartment_id)
        .order_by(ExpenseCategory.name.asc())
    )
    return result.scalars().all()

@router.post("", response_model=CategoryResponse, status_code=status.HTTP_201_CREATED)
async def create_category(
    cat_data: CategoryCreate,
    tenant_user: CurrentTenantUser = Depends(require_roles([UserRole.SUPER_ADMIN, UserRole.APARTMENT_ADMIN])),
    db: AsyncSession = Depends(get_db)
):
    if not tenant_user.apartment_id:
        raise HTTPException(status_code=400, detail="Apartment context required")

    # Check duplicate name
    dup = await db.execute(
        select(ExpenseCategory).where(
            ExpenseCategory.apartment_id == tenant_user.apartment_id,
            ExpenseCategory.name == cat_data.name
        )
    )
    if dup.scalar_one_or_none():
        raise HTTPException(status_code=400, detail=f"Category '{cat_data.name}' already exists")

    cat = ExpenseCategory(
        apartment_id=tenant_user.apartment_id,
        name=cat_data.name,
        description=cat_data.description,
        is_default=False
    )
    db.add(cat)
    await db.commit()
    await db.refresh(cat)
    return cat
