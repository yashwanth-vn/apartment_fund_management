from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import CurrentTenantUser, get_apartment_user, require_permission
from app.core.permissions import Permission
from app.models.expense import Expense, ExpenseCategory
from app.schemas.expense import CategoryCreate, CategoryResponse, CategoryUpdate
from app.services.audit import record_audit

router = APIRouter(prefix="/categories", tags=["Expense Categories"])


async def ensure_name_free(db: AsyncSession, apartment_id: int, name: str, exclude_id: int | None = None):
    q = select(ExpenseCategory.id).where(
        ExpenseCategory.apartment_id == apartment_id, func.lower(ExpenseCategory.name) == name.lower()
    )
    if exclude_id:
        q = q.where(ExpenseCategory.id != exclude_id)
    if (await db.execute(q)).first():
        raise HTTPException(400, f"Category '{name}' already exists")


async def get_category_or_404(db: AsyncSession, apartment_id: int, category_id: int) -> ExpenseCategory:
    cat = (await db.execute(
        select(ExpenseCategory).where(ExpenseCategory.id == category_id, ExpenseCategory.apartment_id == apartment_id)
    )).scalar_one_or_none()
    if not cat:
        raise HTTPException(404, "Category not found")
    return cat


@router.get("", response_model=List[CategoryResponse])
async def list_categories(
    actor: CurrentTenantUser = Depends(get_apartment_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(
        select(ExpenseCategory)
        .where(ExpenseCategory.apartment_id == actor.apartment_id)
        .order_by(ExpenseCategory.name.asc())
    )
    return res.scalars().all()


@router.post("", response_model=CategoryResponse, status_code=status.HTTP_201_CREATED)
async def create_category(
    data: CategoryCreate,
    actor: CurrentTenantUser = Depends(require_permission(Permission.CATEGORIES_MANAGE)),
    db: AsyncSession = Depends(get_db),
):
    await ensure_name_free(db, actor.apartment_id, data.name)
    cat = ExpenseCategory(apartment_id=actor.apartment_id, name=data.name, description=data.description, is_default=False)
    db.add(cat)
    await db.commit()
    await db.refresh(cat)
    return cat


@router.patch("/{category_id}", response_model=CategoryResponse)
async def update_category(
    category_id: int,
    data: CategoryUpdate,
    actor: CurrentTenantUser = Depends(require_permission(Permission.CATEGORIES_MANAGE)),
    db: AsyncSession = Depends(get_db),
):
    cat = await get_category_or_404(db, actor.apartment_id, category_id)
    if data.name is not None and data.name != cat.name:
        await ensure_name_free(db, actor.apartment_id, data.name, exclude_id=cat.id)
        cat.name = data.name
    if data.description is not None:
        cat.description = data.description
    await db.commit()
    await db.refresh(cat)
    return cat


@router.delete("/{category_id}")
async def delete_category(
    category_id: int,
    actor: CurrentTenantUser = Depends(require_permission(Permission.CATEGORIES_MANAGE)),
    db: AsyncSession = Depends(get_db),
):
    cat = await get_category_or_404(db, actor.apartment_id, category_id)
    in_use = await db.scalar(select(func.count(Expense.id)).where(Expense.category_id == cat.id))
    if in_use:
        raise HTTPException(400, f"Category is used by {in_use} expense(s) and cannot be deleted")
    record_audit(db, "DELETE_CATEGORY", "ExpenseCategory", f"Deleted category {cat.name}",
                 apartment_id=actor.apartment_id, user_id=actor.user.id)
    await db.delete(cat)
    await db.commit()
    return {"message": "Category deleted"}
