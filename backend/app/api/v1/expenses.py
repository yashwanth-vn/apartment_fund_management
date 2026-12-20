from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import CurrentTenantUser, get_apartment_user, require_permission
from app.core.permissions import Permission
from app.models.expense import Expense, ExpenseCategory, ExpenseStatus
from app.schemas.expense import ExpenseCreate, ExpenseResponse, ExpenseUpdate
from app.services.audit import record_audit

router = APIRouter(prefix="/expenses", tags=["Expenses"])


def to_response(e: Expense, category_name: Optional[str]) -> ExpenseResponse:
    return ExpenseResponse(
        id=e.id,
        apartment_id=e.apartment_id,
        category_id=e.category_id,
        category_name=category_name or "Uncategorized",
        description=e.description,
        amount=e.amount,
        paid_to=e.paid_to,
        receipt_url=e.receipt_url,
        expense_date=e.expense_date,
        remarks=e.remarks,
        status=e.status.value,
        settlement_id=e.settlement_id,
        created_at=e.created_at,
    )


async def get_category(db: AsyncSession, apartment_id: int, category_id: int) -> ExpenseCategory:
    cat = (await db.execute(
        select(ExpenseCategory).where(ExpenseCategory.id == category_id, ExpenseCategory.apartment_id == apartment_id)
    )).scalar_one_or_none()
    if not cat:
        raise HTTPException(status_code=404, detail="Expense category not found")
    return cat


async def get_unsettled_expense(db: AsyncSession, apartment_id: int, expense_id: int) -> Expense:
    e = (await db.execute(
        select(Expense).where(Expense.id == expense_id, Expense.apartment_id == apartment_id)
    )).scalar_one_or_none()
    if not e:
        raise HTTPException(404, "Expense not found")
    if e.status != ExpenseStatus.UNSETTLED:
        raise HTTPException(400, "Settled expenses cannot be changed. Reverse the settlement first.")
    return e


@router.get("", response_model=List[ExpenseResponse])
async def list_expenses(
    status_filter: Optional[str] = None,
    actor: CurrentTenantUser = Depends(get_apartment_user),
    db: AsyncSession = Depends(get_db),
):
    q = (
        select(Expense, ExpenseCategory.name)
        .outerjoin(ExpenseCategory, ExpenseCategory.id == Expense.category_id)
        .where(Expense.apartment_id == actor.apartment_id)
    )
    if status_filter:
        sf = status_filter.lower()
        if sf in ("unsettled", "pending"):
            q = q.where(Expense.status == ExpenseStatus.UNSETTLED)
        elif sf == "settled":
            q = q.where(Expense.status == ExpenseStatus.SETTLED)
    rows = (await db.execute(q.order_by(Expense.expense_date.desc(), Expense.id.desc()))).all()
    return [to_response(e, name) for e, name in rows]


@router.post("", response_model=ExpenseResponse, status_code=status.HTTP_201_CREATED)
async def create_expense(
    data: ExpenseCreate,
    actor: CurrentTenantUser = Depends(require_permission(Permission.EXPENSES_CREATE)),
    db: AsyncSession = Depends(get_db),
):
    cat = await get_category(db, actor.apartment_id, data.category_id)
    expense = Expense(
        apartment_id=actor.apartment_id,
        status=ExpenseStatus.UNSETTLED,
        created_by_id=actor.user.id,
        **data.model_dump(),
    )
    db.add(expense)
    record_audit(db, "CREATE_EXPENSE", "Expense", f"{data.description} - {data.amount} to {data.paid_to}",
                 apartment_id=actor.apartment_id, user_id=actor.user.id)
    await db.commit()
    await db.refresh(expense)
    return to_response(expense, cat.name)


@router.patch("/{expense_id}", response_model=ExpenseResponse)
async def update_expense(
    expense_id: int,
    data: ExpenseUpdate,
    actor: CurrentTenantUser = Depends(require_permission(Permission.EXPENSES_EDIT)),
    db: AsyncSession = Depends(get_db),
):
    e = await get_unsettled_expense(db, actor.apartment_id, expense_id)
    fields = data.model_dump(exclude_unset=True)
    for key in ("description", "amount", "paid_to", "expense_date", "category_id"):
        if key in fields and fields[key] is None:
            raise HTTPException(400, f"{key} cannot be empty")
    if "category_id" in fields:
        await get_category(db, actor.apartment_id, fields["category_id"])
    for key, value in fields.items():
        setattr(e, key, value)
    record_audit(db, "UPDATE_EXPENSE", "Expense", f"Updated expense #{e.id}: {sorted(fields)}",
                 apartment_id=actor.apartment_id, user_id=actor.user.id)
    await db.commit()
    await db.refresh(e)
    cat = await db.get(ExpenseCategory, e.category_id)
    return to_response(e, cat.name if cat else None)


@router.delete("/{expense_id}")
async def delete_expense(
    expense_id: int,
    actor: CurrentTenantUser = Depends(require_permission(Permission.EXPENSES_EDIT)),
    db: AsyncSession = Depends(get_db),
):
    e = await get_unsettled_expense(db, actor.apartment_id, expense_id)
    record_audit(db, "DELETE_EXPENSE", "Expense", f"Deleted expense #{e.id}: {e.description} ({e.amount})",
                 apartment_id=actor.apartment_id, user_id=actor.user.id)
    await db.delete(e)
    await db.commit()
    return {"message": "Expense deleted"}
