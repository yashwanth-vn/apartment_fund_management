from typing import List, Optional

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import CurrentTenantUser, get_apartment_user, resolve_house_scope
from app.models.house import House
from app.models.ledger import LedgerEntry
from app.schemas.financial import LedgerEntryResponse

router = APIRouter(prefix="/ledger", tags=["Ledger"])


@router.get("", response_model=List[LedgerEntryResponse])
async def list_ledger(
    house_id: Optional[int] = None,
    actor: CurrentTenantUser = Depends(get_apartment_user),
    db: AsyncSession = Depends(get_db),
):
    if actor.is_house_owner and actor.house_id is None:
        return []
    house_id = resolve_house_scope(actor, house_id)

    q = (
        select(LedgerEntry, House.house_number)
        .join(House, House.id == LedgerEntry.house_id)
        .where(LedgerEntry.apartment_id == actor.apartment_id)
    )
    if house_id:
        q = q.where(LedgerEntry.house_id == house_id)
    rows = (await db.execute(q.order_by(LedgerEntry.transaction_date.desc(), LedgerEntry.id.desc()))).all()

    return [
        LedgerEntryResponse(
            id=e.id,
            apartment_id=e.apartment_id,
            house_id=e.house_id,
            house_number=num,
            entry_type=e.entry_type,
            debit_amount=e.debit_amount,
            credit_amount=e.credit_amount,
            running_balance=e.running_balance,
            description=e.description,
            reference_id=e.reference_id,
            reference_type=e.reference_type,
            transaction_date=e.transaction_date,
            created_at=e.created_at,
        )
        for e, num in rows
    ]
