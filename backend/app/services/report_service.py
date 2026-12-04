from typing import Dict, Any, List, Optional
from datetime import date
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc

from app.models.contribution import Contribution, PaymentMode
from app.models.expense import Expense, ExpenseCategory, ExpenseStatus
from app.models.settlement import Settlement, SettlementStatus
from app.models.ledger import LedgerEntry, LedgerEntryType
from app.models.house import House
from app.models.user import User

class ReportService:
    @staticmethod
    async def get_dashboard_stats(db: AsyncSession, apartment_id: int) -> Dict[str, Any]:
        # Current total contributions
        contrib_res = await db.execute(
            select(func.coalesce(func.sum(Contribution.amount), 0.0))
            .where(Contribution.apartment_id == apartment_id)
        )
        total_contributions = contrib_res.scalar_one()

        # Current total settled expenses
        settled_exp_res = await db.execute(
            select(func.coalesce(func.sum(Expense.amount), 0.0))
            .where(
                Expense.apartment_id == apartment_id,
                Expense.status == ExpenseStatus.SETTLED
            )
        )
        total_settled_expenses = settled_exp_res.scalar_one()

        # Current unsettled paid expenses awaiting settlement division
        unsettled_exp_res = await db.execute(
            select(func.coalesce(func.sum(Expense.amount), 0.0))
            .where(
                Expense.apartment_id == apartment_id,
                Expense.status == ExpenseStatus.UNSETTLED
            )
        )
        total_pending_expenses = unsettled_exp_res.scalar_one()

        # Total net running balance across all house ledgers (Credits - Debits)
        ledger_credit_res = await db.execute(
            select(func.coalesce(func.sum(LedgerEntry.credit_amount - LedgerEntry.debit_amount), 0.0))
            .where(LedgerEntry.apartment_id == apartment_id)
        )
        current_fund_balance = ledger_credit_res.scalar_one()

        # House counts
        house_res = await db.execute(
            select(func.count(House.id))
            .where(House.apartment_id == apartment_id)
        )
        total_houses = house_res.scalar_one()

        # Expense breakdown by category
        cat_breakdown_res = await db.execute(
            select(
                ExpenseCategory.name,
                func.coalesce(func.sum(Expense.amount), 0.0).label("total")
            )
            .join(Expense, Expense.category_id == ExpenseCategory.id)
            .where(Expense.apartment_id == apartment_id)
            .group_by(ExpenseCategory.id, ExpenseCategory.name)
        )
        category_breakdown = [{"category": row[0], "total": round(row[1], 2)} for row in cat_breakdown_res.all()]

        return {
            "current_fund_balance": round(current_fund_balance, 2),
            "total_contributions": round(total_contributions, 2),
            "total_settled_expenses": round(total_settled_expenses, 2),
            "total_pending_expenses": round(total_pending_expenses, 2),
            "total_houses": total_houses,
            "category_breakdown": category_breakdown
        }

    @staticmethod
    async def get_owner_statement(
        db: AsyncSession,
        apartment_id: int,
        house_id: int
    ) -> Dict[str, Any]:
        # Fetch house details
        house_res = await db.execute(
            select(House).where(
                House.id == house_id,
                House.apartment_id == apartment_id
            )
        )
        house = house_res.scalar_one_or_none()
        if not house:
            return {}

        owner_name = "N/A"
        owner_email = "N/A"
        if house.owner_id:
            user_res = await db.execute(select(User).where(User.id == house.owner_id))
            owner = user_res.scalar_one_or_none()
            if owner:
                owner_name = owner.full_name
                owner_email = owner.email

        # Fetch ledger entries for this house
        ledger_res = await db.execute(
            select(LedgerEntry)
            .where(
                LedgerEntry.apartment_id == apartment_id,
                LedgerEntry.house_id == house_id
            )
            .order_by(LedgerEntry.transaction_date.asc(), LedgerEntry.id.asc())
        )
        entries = ledger_res.scalars().all()

        current_balance = entries[-1].running_balance if entries else 0.0

        formatted_entries = []
        for e in entries:
            formatted_entries.append({
                "id": e.id,
                "date": e.transaction_date.isoformat(),
                "type": e.entry_type.value,
                "description": e.description,
                "debit": e.debit_amount,
                "credit": e.credit_amount,
                "running_balance": e.running_balance
            })

        return {
            "house_number": house.house_number,
            "block": house.block,
            "floor": house.floor,
            "owner_name": owner_name,
            "owner_email": owner_email,
            "current_balance": round(current_balance, 2),
            "ledger_entries": formatted_entries
        }
