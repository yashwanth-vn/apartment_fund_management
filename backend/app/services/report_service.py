from typing import Any, Dict

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.money import to_money
from app.models.contribution import Contribution
from app.models.expense import Expense, ExpenseCategory, ExpenseStatus
from app.models.house import House
from app.models.ledger import LedgerEntry
from app.models.user import User


class ReportService:
    @staticmethod
    async def get_dashboard_stats(db: AsyncSession, apartment_id: int) -> Dict[str, Any]:
        total_contributions = await db.scalar(
            select(func.coalesce(func.sum(Contribution.amount), 0)).where(
                Contribution.apartment_id == apartment_id,
                Contribution.reversed_at.is_(None),
            )
        )
        total_settled = await db.scalar(
            select(func.coalesce(func.sum(Expense.amount), 0)).where(
                Expense.apartment_id == apartment_id, Expense.status == ExpenseStatus.SETTLED
            )
        )
        total_pending = await db.scalar(
            select(func.coalesce(func.sum(Expense.amount), 0)).where(
                Expense.apartment_id == apartment_id, Expense.status == ExpenseStatus.UNSETTLED
            )
        )
        # Net of all house ledgers (credits - debits): positive = owners are in credit overall
        fund_balance = await db.scalar(
            select(func.coalesce(func.sum(LedgerEntry.credit_amount - LedgerEntry.debit_amount), 0))
            .where(LedgerEntry.apartment_id == apartment_id)
        )
        total_houses = await db.scalar(select(func.count(House.id)).where(House.apartment_id == apartment_id))

        rows = (await db.execute(
            select(ExpenseCategory.name, func.coalesce(func.sum(Expense.amount), 0))
            .join(Expense, Expense.category_id == ExpenseCategory.id)
            .where(Expense.apartment_id == apartment_id)
            .group_by(ExpenseCategory.id, ExpenseCategory.name)
        )).all()

        return {
            "current_fund_balance": float(to_money(fund_balance)),
            "total_contributions": float(to_money(total_contributions)),
            "total_settled_expenses": float(to_money(total_settled)),
            "total_pending_expenses": float(to_money(total_pending)),
            "total_houses": total_houses or 0,
            "category_breakdown": [{"category": n, "total": float(to_money(t))} for n, t in rows],
        }

    @staticmethod
    async def get_owner_statement(db: AsyncSession, apartment_id: int, house_id: int) -> Dict[str, Any]:
        house = (await db.execute(
            select(House).where(House.id == house_id, House.apartment_id == apartment_id)
        )).scalar_one_or_none()
        if not house:
            return {}

        owner_name = owner_email = "N/A"
        if house.owner_id:
            owner = await db.get(User, house.owner_id)
            if owner:
                owner_name, owner_email = owner.full_name, owner.email

        entries = (await db.execute(
            select(LedgerEntry)
            .where(LedgerEntry.apartment_id == apartment_id, LedgerEntry.house_id == house_id)
            .order_by(LedgerEntry.transaction_date.asc(), LedgerEntry.id.asc())
        )).scalars().all()

        balance = to_money(sum((e.credit_amount - e.debit_amount for e in entries), to_money(0)))

        return {
            "house_number": house.house_number,
            "block": house.block,
            "floor": house.floor,
            "owner_name": owner_name,
            "owner_email": owner_email,
            "current_balance": float(balance),
            "ledger_entries": [
                {
                    "id": e.id,
                    "date": e.transaction_date.isoformat(),
                    "type": e.entry_type.value,
                    "description": e.description,
                    "debit": float(e.debit_amount),
                    "credit": float(e.credit_amount),
                    "running_balance": float(e.running_balance),
                }
                for e in entries
            ],
        }
