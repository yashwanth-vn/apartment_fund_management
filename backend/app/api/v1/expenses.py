from fastapi import APIRouter, Depends, HTTPException, status
from typing import List, Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.database import get_db
from app.core.deps import get_current_tenant_user, require_roles, CurrentTenantUser
from app.models.expense import Expense, ExpenseCategory, ExpenseStatus
from app.models.user import UserRole
from app.schemas.expense import ExpenseCreate, ExpenseUpdate, ExpenseResponse

router = APIRouter(prefix="/expenses", tags=["Expenses"])

@router.get("", response_model=List[ExpenseResponse])
async def list_expenses(
    status_filter: Optional[str] = None,
    tenant_user: CurrentTenantUser = Depends(get_current_tenant_user),
    db: AsyncSession = Depends(get_db)
):
    if not tenant_user.apartment_id:
        raise HTTPException(status_code=400, detail="Apartment context required")

    query = select(Expense).where(Expense.apartment_id == tenant_user.apartment_id)

    if status_filter:
        sf = status_filter.lower()
        if sf in ["unsettled", "pending"]:
            query = query.where(Expense.status == ExpenseStatus.UNSETTLED)
        elif sf == "settled":
            query = query.where(Expense.status == ExpenseStatus.SETTLED)

    result = await db.execute(query.order_by(Expense.expense_date.desc(), Expense.id.desc()))
    expenses = result.scalars().all()

    response = []
    for e in expenses:
        cat_res = await db.execute(select(ExpenseCategory).where(ExpenseCategory.id == e.category_id))
        cat = cat_res.scalar_one_or_none()
        cat_name = cat.name if cat else "Uncategorized"

        response.append(ExpenseResponse(
            id=e.id,
            apartment_id=e.apartment_id,
            category_id=e.category_id,
            category_name=cat_name,
            description=e.description,
            amount=e.amount,
            paid_to=e.paid_to,
            receipt_url=e.receipt_url,
            expense_date=e.expense_date,
            remarks=e.remarks,
            status="unsettled" if e.status == ExpenseStatus.UNSETTLED else "settled",
            settlement_id=e.settlement_id,
            created_at=e.created_at
        ))
    return response

@router.post("", response_model=ExpenseResponse, status_code=status.HTTP_201_CREATED)
async def create_expense(
    exp_data: ExpenseCreate,
    tenant_user: CurrentTenantUser = Depends(require_roles([UserRole.SUPER_ADMIN, UserRole.APARTMENT_ADMIN])),
    db: AsyncSession = Depends(get_db)
):
    if not tenant_user.apartment_id:
        raise HTTPException(status_code=400, detail="Apartment context required")

    # Verify category
    cat_res = await db.execute(
        select(ExpenseCategory).where(
            ExpenseCategory.id == exp_data.category_id,
            ExpenseCategory.apartment_id == tenant_user.apartment_id
        )
    )
    cat = cat_res.scalar_one_or_none()
    if not cat:
        raise HTTPException(status_code=404, detail="Expense category not found")

    expense = Expense(
        apartment_id=tenant_user.apartment_id,
        category_id=exp_data.category_id,
        description=exp_data.description,
        amount=exp_data.amount,
        paid_to=exp_data.paid_to,
        receipt_url=exp_data.receipt_url,
        expense_date=exp_data.expense_date,
        remarks=exp_data.remarks,
        status=ExpenseStatus.UNSETTLED,
        created_by_id=tenant_user.user.id
    )
    db.add(expense)
    await db.commit()
    await db.refresh(expense)

    return ExpenseResponse(
        id=expense.id,
        apartment_id=expense.apartment_id,
        category_id=expense.category_id,
        category_name=cat.name,
        description=expense.description,
        amount=expense.amount,
        paid_to=expense.paid_to,
        receipt_url=expense.receipt_url,
        expense_date=expense.expense_date,
        remarks=expense.remarks,
        status="unsettled",
        settlement_id=expense.settlement_id,
        created_at=expense.created_at
    )
