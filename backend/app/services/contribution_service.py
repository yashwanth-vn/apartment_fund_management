from datetime import date
from decimal import Decimal
from typing import Optional

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.contribution import Contribution, PaymentMode
from app.models.house import House
from app.models.ledger import LedgerEntryType
from app.services.ledger_service import LedgerService


async def create_contribution(
    db: AsyncSession,
    *,
    house: House,
    amount: Decimal,
    payment_mode: PaymentMode,
    payment_date: date,
    created_by_id: int,
    reference_number: Optional[str] = None,
    receipt_url: Optional[str] = None,
    remarks: Optional[str] = None,
) -> Contribution:
    """Credit a house: one ledger entry plus the Contribution that points at it. Caller commits."""
    ref = f" (Ref: {reference_number})" if reference_number else ""
    entry = await LedgerService.record_entry(
        db=db,
        apartment_id=house.apartment_id,
        house_id=house.id,
        entry_type=LedgerEntryType.CONTRIBUTION,
        credit_amount=amount,
        description=f"Contribution via {payment_mode.value.upper()}{ref}",
        created_by_id=created_by_id,
    )
    contribution = Contribution(
        apartment_id=house.apartment_id,
        house_id=house.id,
        owner_id=house.owner_id,
        amount=amount,
        payment_mode=payment_mode,
        reference_number=reference_number,
        receipt_url=receipt_url,
        payment_date=payment_date,
        remarks=remarks,
        ledger_entry_id=entry.id,
        created_by_id=created_by_id,
    )
    db.add(contribution)
    await db.flush()
    entry.reference_id = contribution.id
    entry.reference_type = "contribution"
    return contribution
