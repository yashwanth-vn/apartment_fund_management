from decimal import Decimal
from typing import Dict, Iterable, Optional

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.money import ZERO, to_money
from app.models.house import House
from app.models.ledger import LedgerEntry, LedgerEntryType


class LedgerService:
    @staticmethod
    async def get_balance(db: AsyncSession, house_id: int) -> Decimal:
        """Authoritative balance = sum(credits) - sum(debits). Positive = credit, negative = due."""
        result = await db.execute(
            select(func.coalesce(func.sum(LedgerEntry.credit_amount - LedgerEntry.debit_amount), 0))
            .where(LedgerEntry.house_id == house_id)
        )
        return to_money(result.scalar_one())

    # Kept for older call sites
    get_latest_running_balance = get_balance

    @staticmethod
    async def get_balances(db: AsyncSession, house_ids: Iterable[int]) -> Dict[int, Decimal]:
        ids = list(house_ids)
        if not ids:
            return {}
        result = await db.execute(
            select(
                LedgerEntry.house_id,
                func.coalesce(func.sum(LedgerEntry.credit_amount - LedgerEntry.debit_amount), 0),
            )
            .where(LedgerEntry.house_id.in_(ids))
            .group_by(LedgerEntry.house_id)
        )
        balances = {hid: ZERO for hid in ids}
        for hid, total in result.all():
            balances[hid] = to_money(total)
        return balances

    @staticmethod
    async def lock_house(db: AsyncSession, house_id: int) -> None:
        """Serialize ledger writes per house.

        On PostgreSQL this takes a row lock (SELECT ... FOR UPDATE) held until the
        transaction commits. SQLite ignores FOR UPDATE but only allows one writer at
        a time, and the balance itself is always computed from the sum of entries, so
        it stays correct either way.
        """
        await db.execute(select(House.id).where(House.id == house_id).with_for_update())

    @staticmethod
    async def record_entry(
        db: AsyncSession,
        apartment_id: int,
        house_id: int,
        entry_type: LedgerEntryType,
        debit_amount: Decimal | float = ZERO,
        credit_amount: Decimal | float = ZERO,
        description: str = "",
        reference_id: Optional[int] = None,
        reference_type: Optional[str] = None,
        settlement_id: Optional[int] = None,
        created_by_id: Optional[int] = None,
    ) -> LedgerEntry:
        debit = to_money(debit_amount)
        credit = to_money(credit_amount)

        await LedgerService.lock_house(db, house_id)
        await db.flush()  # make earlier entries in this transaction visible to the sum
        new_balance = to_money(await LedgerService.get_balance(db, house_id) + credit - debit)

        entry = LedgerEntry(
            apartment_id=apartment_id,
            house_id=house_id,
            entry_type=entry_type,
            debit_amount=debit,
            credit_amount=credit,
            running_balance=new_balance,
            description=description,
            reference_id=reference_id,
            reference_type=reference_type,
            settlement_id=settlement_id,
            created_by_id=created_by_id,
        )
        db.add(entry)
        await db.flush()
        return entry
