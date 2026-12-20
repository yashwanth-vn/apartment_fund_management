from datetime import datetime, timezone
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import CurrentTenantUser, get_apartment_user, require_permission, resolve_house_scope
from app.core.permissions import Permission
from app.models.contribution import Contribution
from app.models.house import House
from app.models.ledger import LedgerEntryType
from app.models.user import User
from app.schemas.financial import ContributionCreate, ContributionResponse, ContributionReverse
from app.services.audit import record_audit
from app.services.ledger_service import LedgerService

router = APIRouter(prefix="/contributions", tags=["Contributions"])


def to_response(c: Contribution, house_number: str, owner_name: Optional[str]) -> ContributionResponse:
    return ContributionResponse(
        id=c.id,
        apartment_id=c.apartment_id,
        house_id=c.house_id,
        house_number=house_number,
        owner_id=c.owner_id,
        owner_name=owner_name,
        amount=c.amount,
        payment_mode=c.payment_mode,
        reference_number=c.reference_number,
        receipt_url=c.receipt_url,
        payment_date=c.payment_date,
        remarks=c.remarks,
        ledger_entry_id=c.ledger_entry_id,
        reversed_at=c.reversed_at,
        reversal_reason=c.reversal_reason,
        created_at=c.created_at,
    )


@router.get("", response_model=List[ContributionResponse])
async def list_contributions(
    house_id: Optional[int] = None,
    actor: CurrentTenantUser = Depends(get_apartment_user),
    db: AsyncSession = Depends(get_db),
):
    if actor.is_house_owner and actor.house_id is None:
        return []
    house_id = resolve_house_scope(actor, house_id)

    q = (
        select(Contribution, House.house_number, User.full_name)
        .join(House, House.id == Contribution.house_id)
        .outerjoin(User, User.id == Contribution.owner_id)
        .where(Contribution.apartment_id == actor.apartment_id)
    )
    if house_id:
        q = q.where(Contribution.house_id == house_id)
    rows = (await db.execute(q.order_by(Contribution.payment_date.desc(), Contribution.id.desc()))).all()
    return [to_response(c, num, name) for c, num, name in rows]


@router.post("", response_model=ContributionResponse, status_code=status.HTTP_201_CREATED)
async def record_contribution(
    data: ContributionCreate,
    actor: CurrentTenantUser = Depends(require_permission(Permission.CONTRIBUTIONS_CREATE)),
    db: AsyncSession = Depends(get_db),
):
    house = (await db.execute(
        select(House).where(House.id == data.house_id, House.apartment_id == actor.apartment_id)
    )).scalar_one_or_none()
    if not house:
        raise HTTPException(status_code=404, detail="House not found in this apartment")

    ref = f" (Ref: {data.reference_number})" if data.reference_number else ""
    entry = await LedgerService.record_entry(
        db=db,
        apartment_id=actor.apartment_id,
        house_id=house.id,
        entry_type=LedgerEntryType.CONTRIBUTION,
        credit_amount=data.amount,
        description=f"Contribution via {data.payment_mode.value.upper()}{ref}",
        created_by_id=actor.user.id,
    )
    contribution = Contribution(
        apartment_id=actor.apartment_id,
        house_id=house.id,
        owner_id=house.owner_id,
        amount=data.amount,
        payment_mode=data.payment_mode,
        reference_number=data.reference_number,
        receipt_url=data.receipt_url,
        payment_date=data.payment_date,
        remarks=data.remarks,
        ledger_entry_id=entry.id,
        created_by_id=actor.user.id,
    )
    db.add(contribution)
    await db.flush()
    entry.reference_id = contribution.id
    entry.reference_type = "contribution"
    record_audit(db, "RECORD_CONTRIBUTION", "Contribution",
                 f"Recorded {data.amount} for house {house.house_number}",
                 apartment_id=actor.apartment_id, user_id=actor.user.id)
    await db.commit()
    await db.refresh(contribution)

    owner = await db.get(User, house.owner_id) if house.owner_id else None
    return to_response(contribution, house.house_number, owner.full_name if owner else None)


@router.post("/{contribution_id}/reverse", response_model=ContributionResponse)
async def reverse_contribution(
    contribution_id: int,
    data: ContributionReverse,
    actor: CurrentTenantUser = Depends(require_permission(Permission.CONTRIBUTIONS_REVERSE)),
    db: AsyncSession = Depends(get_db),
):
    """Contributions are never deleted; a reversal adds an offsetting debit to the ledger."""
    c = (await db.execute(
        select(Contribution).where(Contribution.id == contribution_id, Contribution.apartment_id == actor.apartment_id)
    )).scalar_one_or_none()
    if not c:
        raise HTTPException(404, "Contribution not found")
    if c.reversed_at:
        raise HTTPException(400, "Contribution has already been reversed")

    await LedgerService.record_entry(
        db=db,
        apartment_id=actor.apartment_id,
        house_id=c.house_id,
        entry_type=LedgerEntryType.ADJUSTMENT,
        debit_amount=c.amount,
        description=f"Reversal of contribution #{c.id}: {data.reason}",
        reference_id=c.id,
        reference_type="contribution_reversal",
        created_by_id=actor.user.id,
    )
    c.reversed_at = datetime.now(timezone.utc)
    c.reversed_by_id = actor.user.id
    c.reversal_reason = data.reason

    house = await db.get(House, c.house_id)
    record_audit(db, "REVERSE_CONTRIBUTION", "Contribution",
                 f"Reversed contribution #{c.id} ({c.amount}) for house {house.house_number}: {data.reason}",
                 apartment_id=actor.apartment_id, user_id=actor.user.id)
    await db.commit()
    await db.refresh(c)
    owner = await db.get(User, c.owner_id) if c.owner_id else None
    return to_response(c, house.house_number, owner.full_name if owner else None)
