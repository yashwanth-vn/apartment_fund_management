from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc
from app.models.ledger import LedgerEntry, LedgerEntryType
from app.models.house import House

class LedgerService:
    @staticmethod
    async def get_latest_running_balance(db: AsyncSession, house_id: int) -> float:
        result = await db.execute(
            select(LedgerEntry.running_balance)
            .where(LedgerEntry.house_id == house_id)
            .order_by(desc(LedgerEntry.id))
            .limit(1)
        )
        balance = result.scalar_one_or_none()
        return balance if balance is not None else 0.0

    @staticmethod
    async def record_entry(
        db: AsyncSession,
        apartment_id: int,
        house_id: int,
        entry_type: LedgerEntryType,
        debit_amount: float,
        credit_amount: float,
        description: str,
        reference_id: int | None = None,
        reference_type: str | None = None,
        settlement_id: int | None = None,
        created_by_id: int | None = None
    ) -> LedgerEntry:
        latest_balance = await LedgerService.get_latest_running_balance(db, house_id)
        # Credit increases owner balance (credit/prepaid), Debit decreases balance
        new_balance = round(latest_balance + credit_amount - debit_amount, 2)

        entry = LedgerEntry(
            apartment_id=apartment_id,
            house_id=house_id,
            entry_type=entry_type,
            debit_amount=round(debit_amount, 2),
            credit_amount=round(credit_amount, 2),
            running_balance=new_balance,
            description=description,
            reference_id=reference_id,
            reference_type=reference_type,
            settlement_id=settlement_id,
            created_by_id=created_by_id
        )
        db.add(entry)
        await db.flush()
        return entry
