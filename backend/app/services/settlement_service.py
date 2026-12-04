import math
from datetime import datetime, timezone
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update, func, desc
from fastapi import HTTPException, status

from app.models.expense import Expense, ExpenseStatus
from app.models.house import House, HouseStatus
from app.models.settlement import Settlement, SettlementStatus
from app.models.ledger import LedgerEntryType
from app.models.audit import AuditLog
from app.services.ledger_service import LedgerService
from app.schemas.financial import SettlementPreview

class SettlementService:
    @staticmethod
    async def generate_preview(db: AsyncSession, apartment_id: int) -> SettlementPreview:
        # Fetch unsettled paid expenses
        expense_res = await db.execute(
            select(Expense)
            .where(
                Expense.apartment_id == apartment_id,
                Expense.status == ExpenseStatus.UNSETTLED
            )
        )
        expenses = expense_res.scalars().all()

        total_amount = sum(e.amount for e in expenses)
        pending_expenses_count = len(expenses)

        # Count active houses
        house_count_res = await db.execute(
            select(func.count(House.id))
            .where(
                House.apartment_id == apartment_id,
                House.status == HouseStatus.ACTIVE
            )
        )
        active_houses_count = house_count_res.scalar_one() or 0

        per_house_share = 0.0
        if active_houses_count > 0 and total_amount > 0:
            per_house_share = round(total_amount / active_houses_count, 2)

        return SettlementPreview(
            pending_expenses_count=pending_expenses_count,
            total_amount=round(total_amount, 2),
            active_houses_count=active_houses_count,
            per_house_share=per_house_share,
            expense_ids=[e.id for e in expenses]
        )

    @staticmethod
    async def execute_settlement(
        db: AsyncSession,
        apartment_id: int,
        user_id: int
    ) -> Settlement:
        preview = await SettlementService.generate_preview(db, apartment_id)

        if preview.pending_expenses_count == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No unsettled paid expenses available to divide"
            )

        if preview.active_houses_count == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No active houses found in the apartment to divide settlement"
            )

        # Generate settlement number
        now = datetime.now(timezone.utc)
        settlement_count_res = await db.execute(
            select(func.count(Settlement.id))
            .where(Settlement.apartment_id == apartment_id)
        )
        count = (settlement_count_res.scalar_one() or 0) + 1
        settlement_number = f"SETT-{now.strftime('%Y%m%d')}-{count:03d}"

        # Create Settlement Record
        settlement = Settlement(
            apartment_id=apartment_id,
            settlement_number=settlement_number,
            settlement_date=now,
            total_amount=preview.total_amount,
            active_houses_count=preview.active_houses_count,
            per_house_share=preview.per_house_share,
            status=SettlementStatus.COMPLETED,
            created_by_id=user_id
        )
        db.add(settlement)
        await db.flush()

        # Update Expenses status -> SETTLED
        await db.execute(
            update(Expense)
            .where(
                Expense.apartment_id == apartment_id,
                Expense.status == ExpenseStatus.UNSETTLED
            )
            .values(
                status=ExpenseStatus.SETTLED,
                settlement_id=settlement.id
            )
        )

        # Fetch all active houses
        house_res = await db.execute(
            select(House)
            .where(
                House.apartment_id == apartment_id,
                House.status == HouseStatus.ACTIVE
            )
        )
        active_houses = house_res.scalars().all()

        # Record DEBIT ledger entry for each active house
        for house in active_houses:
            await LedgerService.record_entry(
                db=db,
                apartment_id=apartment_id,
                house_id=house.id,
                entry_type=LedgerEntryType.SETTLEMENT,
                debit_amount=preview.per_house_share,
                credit_amount=0.0,
                description=f"Settlement #{settlement_number} - Share for {preview.pending_expenses_count} paid expenses",
                reference_id=settlement.id,
                reference_type="settlement",
                settlement_id=settlement.id,
                created_by_id=user_id
            )

        # Record Audit Log
        audit = AuditLog(
            apartment_id=apartment_id,
            user_id=user_id,
            action="GENERATE_SETTLEMENT",
            target_entity="Settlement",
            details=f"Generated settlement {settlement_number} for total ${preview.total_amount:.2f} across {preview.active_houses_count} houses (${preview.per_house_share:.2f}/house)"
        )
        db.add(audit)

        await db.commit()
        await db.refresh(settlement)
        return settlement

    @staticmethod
    async def reverse_settlement(
        db: AsyncSession,
        settlement_id: int,
        apartment_id: int,
        user_id: int
    ) -> Settlement:
        result = await db.execute(
            select(Settlement).where(
                Settlement.id == settlement_id,
                Settlement.apartment_id == apartment_id
            )
        )
        settlement = result.scalar_one_or_none()

        if not settlement:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Settlement not found"
            )

        if settlement.status == SettlementStatus.REVERSED:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Settlement has already been reversed"
            )

        # 1. Update Settlement Status
        now = datetime.now(timezone.utc)
        settlement.status = SettlementStatus.REVERSED
        settlement.reversed_at = now
        settlement.reversed_by_id = user_id

        # 2. Revert associated expenses back to UNSETTLED
        await db.execute(
            update(Expense)
            .where(Expense.settlement_id == settlement_id)
            .values(
                status=ExpenseStatus.UNSETTLED,
                settlement_id=None
            )
        )

        # 3. Fetch active houses that received the settlement debit
        house_res = await db.execute(
            select(House)
            .where(
                House.apartment_id == apartment_id,
                House.status == HouseStatus.ACTIVE
            )
        )
        active_houses = house_res.scalars().all()

        # 4. Record CREDIT adjustment ledger entry for each active house
        for house in active_houses:
            await LedgerService.record_entry(
                db=db,
                apartment_id=apartment_id,
                house_id=house.id,
                entry_type=LedgerEntryType.ADJUSTMENT,
                debit_amount=0.0,
                credit_amount=settlement.per_house_share,
                description=f"Reversal of Settlement #{settlement.settlement_number} - Refund share",
                reference_id=settlement.id,
                reference_type="settlement_reversal",
                settlement_id=settlement.id,
                created_by_id=user_id
            )

        # 5. Record Audit Log
        audit = AuditLog(
            apartment_id=apartment_id,
            user_id=user_id,
            action="REVERSE_SETTLEMENT",
            target_entity="Settlement",
            details=f"Reversed settlement {settlement.settlement_number} (ID: {settlement_id}). Reverted expenses to unsettled and credited ${settlement.per_house_share:.2f} back to {len(active_houses)} houses."
        )
        db.add(audit)

        await db.commit()
        await db.refresh(settlement)
        return settlement
