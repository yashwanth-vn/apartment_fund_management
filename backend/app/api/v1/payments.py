"""UPI payments reported by house owners.

The owner pays the apartment's UPI ID in their own UPI app, then submits the
transaction reference (UTR) here. A UPI app does not report back to a website,
so the payment stays pending until staff check their account and approve it;
approval records an ordinary contribution in the ledger.
"""
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from app.core.database import get_db
from app.core.deps import CurrentTenantUser, get_apartment_user, require_permission
from app.core.permissions import Permission
from app.models.apartment import Apartment
from app.models.contribution import Contribution, PaymentMode
from app.models.house import House
from app.models.payment_request import PaymentRequest, PaymentRequestStatus
from app.models.user import User
from app.schemas.financial import PaymentRequestCreate, PaymentRequestReject, PaymentRequestResponse
from app.services.audit import record_audit
from app.services.contribution_service import create_contribution

router = APIRouter(prefix="/payments", tags=["Payments"])

MAX_PENDING_PER_HOUSE = 10

Submitter = aliased(User)
Reviewer = aliased(User)


def _base_query(apartment_id: int):
    return (
        select(PaymentRequest, House.house_number, Submitter.full_name, Reviewer.full_name)
        .join(House, House.id == PaymentRequest.house_id)
        .outerjoin(Submitter, Submitter.id == PaymentRequest.submitted_by_id)
        .outerjoin(Reviewer, Reviewer.id == PaymentRequest.reviewed_by_id)
        .where(PaymentRequest.apartment_id == apartment_id)
    )


def _to_response(row) -> PaymentRequestResponse:
    p, house_number, submitter, reviewer = row
    return PaymentRequestResponse(
        id=p.id,
        house_id=p.house_id,
        house_number=house_number,
        submitted_by_name=submitter,
        amount=p.amount,
        utr=p.utr,
        payment_date=p.payment_date,
        note=p.note,
        status=p.status,
        contribution_id=p.contribution_id,
        reviewed_by_name=reviewer,
        reviewed_at=p.reviewed_at,
        rejection_reason=p.rejection_reason,
        created_at=p.created_at,
    )


async def _load(db: AsyncSession, apartment_id: int, payment_id: int) -> PaymentRequestResponse:
    row = (await db.execute(_base_query(apartment_id).where(PaymentRequest.id == payment_id))).one()
    return _to_response(row)


@router.get("", response_model=List[PaymentRequestResponse])
async def list_payments(
    status_filter: Optional[PaymentRequestStatus] = None,
    actor: CurrentTenantUser = Depends(get_apartment_user),
    db: AsyncSession = Depends(get_db),
):
    q = _base_query(actor.apartment_id)
    if actor.is_house_owner:
        if actor.house_id is None:
            return []
        q = q.where(PaymentRequest.house_id == actor.house_id)
    elif not actor.can(Permission.APARTMENT_READ_ALL):
        raise HTTPException(status_code=403, detail="Not allowed to view payments")
    if status_filter:
        q = q.where(PaymentRequest.status == status_filter)
    rows = (await db.execute(q.order_by(PaymentRequest.created_at.desc(), PaymentRequest.id.desc()))).all()
    return [_to_response(r) for r in rows]


@router.post("", response_model=PaymentRequestResponse, status_code=status.HTTP_201_CREATED)
async def submit_payment(
    data: PaymentRequestCreate,
    actor: CurrentTenantUser = Depends(require_permission(Permission.PAYMENTS_SUBMIT)),
    db: AsyncSession = Depends(get_db),
):
    if actor.house_id is None:
        raise HTTPException(status_code=400, detail="No house is linked to your account. Contact your apartment admin.")
    apt = await db.get(Apartment, actor.apartment_id)
    if not apt or not apt.upi_id:
        raise HTTPException(status_code=400, detail="Your apartment has not set up UPI payments yet.")

    duplicate = await db.scalar(
        select(func.count(PaymentRequest.id)).where(
            PaymentRequest.apartment_id == actor.apartment_id, PaymentRequest.utr == data.utr
        )
    ) or await db.scalar(
        select(func.count(Contribution.id)).where(
            Contribution.apartment_id == actor.apartment_id,
            Contribution.reference_number == data.utr,
            Contribution.reversed_at.is_(None),
        )
    )
    if duplicate:
        raise HTTPException(status_code=400, detail="This transaction ID has already been submitted.")

    pending = await db.scalar(
        select(func.count(PaymentRequest.id)).where(
            PaymentRequest.house_id == actor.house_id, PaymentRequest.status == PaymentRequestStatus.PENDING
        )
    )
    if pending >= MAX_PENDING_PER_HOUSE:
        raise HTTPException(status_code=400, detail="Too many payments are waiting for approval. Ask your admin to review them first.")

    house = await db.get(House, actor.house_id)
    p = PaymentRequest(
        apartment_id=actor.apartment_id,
        house_id=actor.house_id,
        submitted_by_id=actor.user.id,
        amount=data.amount,
        utr=data.utr,
        payment_date=data.payment_date,
        note=data.note or None,
    )
    db.add(p)
    await db.flush()
    record_audit(db, "SUBMIT_PAYMENT", "PaymentRequest",
                 f"House {house.house_number} reported a UPI payment of {data.amount} (UTR {data.utr})",
                 apartment_id=actor.apartment_id, user_id=actor.user.id)
    await db.commit()
    return await _load(db, actor.apartment_id, p.id)


async def _pending_for_review(db: AsyncSession, actor: CurrentTenantUser, payment_id: int) -> PaymentRequest:
    p = (await db.execute(
        select(PaymentRequest)
        .where(PaymentRequest.id == payment_id, PaymentRequest.apartment_id == actor.apartment_id)
        .with_for_update()
    )).scalar_one_or_none()
    if not p:
        raise HTTPException(status_code=404, detail="Payment not found")
    if p.status != PaymentRequestStatus.PENDING:
        raise HTTPException(status_code=400, detail=f"This payment has already been {p.status.value}")
    return p


@router.post("/{payment_id}/approve", response_model=PaymentRequestResponse)
async def approve_payment(
    payment_id: int,
    actor: CurrentTenantUser = Depends(require_permission(Permission.CONTRIBUTIONS_CREATE)),
    db: AsyncSession = Depends(get_db),
):
    p = await _pending_for_review(db, actor, payment_id)
    house = await db.get(House, p.house_id)
    remarks = "Paid by UPI, reported by the owner"
    if p.note:
        remarks += f": {p.note}"
    contribution = await create_contribution(
        db,
        house=house,
        amount=p.amount,
        payment_mode=PaymentMode.UPI,
        payment_date=p.payment_date,
        created_by_id=actor.user.id,
        reference_number=p.utr,
        remarks=remarks,
    )
    p.status = PaymentRequestStatus.APPROVED
    p.contribution_id = contribution.id
    p.reviewed_by_id = actor.user.id
    p.reviewed_at = datetime.now(timezone.utc)
    record_audit(db, "APPROVE_PAYMENT", "PaymentRequest",
                 f"Approved UPI payment of {p.amount} for house {house.house_number} (UTR {p.utr})",
                 apartment_id=actor.apartment_id, user_id=actor.user.id)
    await db.commit()
    return await _load(db, actor.apartment_id, p.id)


@router.post("/{payment_id}/reject", response_model=PaymentRequestResponse)
async def reject_payment(
    payment_id: int,
    data: PaymentRequestReject,
    actor: CurrentTenantUser = Depends(require_permission(Permission.CONTRIBUTIONS_CREATE)),
    db: AsyncSession = Depends(get_db),
):
    p = await _pending_for_review(db, actor, payment_id)
    house = await db.get(House, p.house_id)
    p.status = PaymentRequestStatus.REJECTED
    p.rejection_reason = data.reason
    p.reviewed_by_id = actor.user.id
    p.reviewed_at = datetime.now(timezone.utc)
    record_audit(db, "REJECT_PAYMENT", "PaymentRequest",
                 f"Rejected UPI payment of {p.amount} for house {house.house_number} (UTR {p.utr}): {data.reason}",
                 apartment_id=actor.apartment_id, user_id=actor.user.id)
    await db.commit()
    return await _load(db, actor.apartment_id, p.id)
