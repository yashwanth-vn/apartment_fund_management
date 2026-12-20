from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.money import ZERO, split_evenly, to_money
from app.models.expense import Expense, ExpenseStatus
from app.models.house import House, HouseStatus
from app.models.ledger import LedgerEntry, LedgerEntryType
from app.models.settlement import Settlement, SettlementStatus
from app.schemas.financial import SettlementPreview
from app.services.audit import record_audit
from app.services.ledger_service import LedgerService


class SettlementService:
    @staticmethod
    async def _unsettled_expenses(db: AsyncSession, apartment_id: int):
        res = await db.execute(
            select(Expense)
            .where(Expense.apartment_id == apartment_id, Expense.status == ExpenseStatus.UNSETTLED)
            .order_by(Expense.id)
        )
        return list(res.scalars().all())

    @staticmethod
    async def _active_houses(db: AsyncSession, apartment_id: int):
        res = await db.execute(
            select(House)
            .where(House.apartment_id == apartment_id, House.status == HouseStatus.ACTIVE)
            .order_by(House.id)
        )
        return list(res.scalars().all())

    @staticmethod
    async def generate_preview(db: AsyncSession, apartment_id: int) -> SettlementPreview:
        expenses = await SettlementService._unsettled_expenses(db, apartment_id)
        houses = await SettlementService._active_houses(db, apartment_id)

        total = to_money(sum((e.amount for e in expenses), ZERO))
        shares = split_evenly(total, len(houses)) if total > 0 else []
        base_share = min(shares) if shares else ZERO
        extra = sum(1 for s in shares if s > base_share)

        return SettlementPreview(
            pending_expenses_count=len(expenses),
            total_amount=total,
            active_houses_count=len(houses),
            per_house_share=base_share,
            houses_with_extra_cent=extra,
            expense_ids=[e.id for e in expenses],
        )

    @staticmethod
    async def execute_settlement(db: AsyncSession, apartment_id: int, user_id: int) -> Settlement:
        expenses = await SettlementService._unsettled_expenses(db, apartment_id)
        houses = await SettlementService._active_houses(db, apartment_id)

        if not expenses:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "No unsettled expenses available to divide")
        if not houses:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "No active houses found to divide the settlement")

        total = to_money(sum((e.amount for e in expenses), ZERO))
        shares = split_evenly(total, len(houses))
        base_share = min(shares)

        now = datetime.now(timezone.utc)
        count = (await db.scalar(
            select(func.count(Settlement.id)).where(Settlement.apartment_id == apartment_id)
        ) or 0) + 1
        settlement_number = f"SETT-{now.strftime('%Y%m%d')}-{count:03d}"

        settlement = Settlement(
            apartment_id=apartment_id,
            settlement_number=settlement_number,
            settlement_date=now,
            total_amount=total,
            active_houses_count=len(houses),
            per_house_share=base_share,
            status=SettlementStatus.COMPLETED,
            created_by_id=user_id,
        )
        db.add(settlement)
        await db.flush()

        # Only the exact expenses we summed are marked settled (not ones added meanwhile).
        expense_ids = [e.id for e in expenses]
        await db.execute(
            update(Expense)
            .where(Expense.id.in_(expense_ids), Expense.status == ExpenseStatus.UNSETTLED)
            .values(status=ExpenseStatus.SETTLED, settlement_id=settlement.id)
        )

        # One debit per house; these entries are also the record of who was charged what.
        for house, share in zip(houses, shares):
            await LedgerService.record_entry(
                db=db,
                apartment_id=apartment_id,
                house_id=house.id,
                entry_type=LedgerEntryType.SETTLEMENT,
                debit_amount=share,
                description=f"Settlement #{settlement_number} - share of {len(expenses)} expenses",
                reference_id=settlement.id,
                reference_type="settlement",
                settlement_id=settlement.id,
                created_by_id=user_id,
            )

        record_audit(
            db, "GENERATE_SETTLEMENT", "Settlement",
            f"Generated {settlement_number}: total {total} across {len(houses)} houses (base share {base_share})",
            apartment_id=apartment_id, user_id=user_id,
        )
        await db.commit()
        await db.refresh(settlement)
        return settlement

    @staticmethod
    async def reverse_settlement(db: AsyncSession, settlement_id: int, apartment_id: int, user_id: int) -> Settlement:
        settlement = (await db.execute(
            select(Settlement).where(Settlement.id == settlement_id, Settlement.apartment_id == apartment_id)
        )).scalar_one_or_none()
        if not settlement:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Settlement not found")
        if settlement.status == SettlementStatus.REVERSED:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Settlement has already been reversed")

        settlement.status = SettlementStatus.REVERSED
        settlement.reversed_at = datetime.now(timezone.utc)
        settlement.reversed_by_id = user_id

        await db.execute(
            update(Expense)
            .where(Expense.settlement_id == settlement_id)
            .values(status=ExpenseStatus.UNSETTLED, settlement_id=None)
        )

        # Refund exactly the houses that were charged, by exactly what they were charged.
        charges = (await db.execute(
            select(LedgerEntry)
            .where(
                LedgerEntry.settlement_id == settlement_id,
                LedgerEntry.entry_type == LedgerEntryType.SETTLEMENT,
            )
            .order_by(LedgerEntry.id)
        )).scalars().all()

        for charge in charges:
            await LedgerService.record_entry(
                db=db,
                apartment_id=apartment_id,
                house_id=charge.house_id,
                entry_type=LedgerEntryType.ADJUSTMENT,
                credit_amount=charge.debit_amount,
                description=f"Reversal of Settlement #{settlement.settlement_number}",
                reference_id=settlement.id,
                reference_type="settlement_reversal",
                settlement_id=settlement.id,
                created_by_id=user_id,
            )

        record_audit(
            db, "REVERSE_SETTLEMENT", "Settlement",
            f"Reversed {settlement.settlement_number}; refunded {len(charges)} houses",
            apartment_id=apartment_id, user_id=user_id,
        )
        await db.commit()
        await db.refresh(settlement)
        return settlement
