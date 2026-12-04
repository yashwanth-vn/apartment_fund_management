from fastapi import APIRouter, Depends, HTTPException, status
from typing import List, Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.database import get_db
from app.core.deps import get_current_tenant_user, require_roles, CurrentTenantUser, verify_owner_house_access
from app.models.contribution import Contribution
from app.models.house import House
from app.models.user import User, UserRole
from app.models.ledger import LedgerEntryType
from app.schemas.financial import ContributionCreate, ContributionResponse
from app.services.ledger_service import LedgerService

router = APIRouter(prefix="/contributions", tags=["Contributions"])

@router.get("", response_model=List[ContributionResponse])
async def list_contributions(
    house_id: Optional[int] = None,
    tenant_user: CurrentTenantUser = Depends(get_current_tenant_user),
    db: AsyncSession = Depends(get_db)
):
    if not tenant_user.apartment_id:
        raise HTTPException(status_code=400, detail="Apartment context required")

    query = select(Contribution).where(Contribution.apartment_id == tenant_user.apartment_id)

    # House owner restriction
    if tenant_user.role == UserRole.HOUSE_OWNER:
        if tenant_user.house_id is None:
            return []
        query = query.where(Contribution.house_id == tenant_user.house_id)
    elif house_id:
        query = query.where(Contribution.house_id == house_id)

    result = await db.execute(query.order_by(Contribution.payment_date.desc(), Contribution.id.desc()))
    contributions = result.scalars().all()

    response = []
    for c in contributions:
        # Fetch house number
        h_res = await db.execute(select(House).where(House.id == c.house_id))
        house = h_res.scalar_one_or_none()
        house_num = house.house_number if house else "N/A"

        owner_name = None
        if c.owner_id:
            u_res = await db.execute(select(User).where(User.id == c.owner_id))
            u = u_res.scalar_one_or_none()
            if u:
                owner_name = u.full_name

        response.append(ContributionResponse(
            id=c.id,
            apartment_id=c.apartment_id,
            house_id=c.house_id,
            house_number=house_num,
            owner_id=c.owner_id,
            owner_name=owner_name,
            amount=c.amount,
            payment_mode=c.payment_mode,
            reference_number=c.reference_number,
            receipt_url=c.receipt_url,
            payment_date=c.payment_date,
            remarks=c.remarks,
            ledger_entry_id=c.ledger_entry_id,
            created_at=c.created_at
        ))
    return response

@router.post("", response_model=ContributionResponse, status_code=status.HTTP_201_CREATED)
async def record_contribution(
    contrib_data: ContributionCreate,
    tenant_user: CurrentTenantUser = Depends(require_roles([UserRole.SUPER_ADMIN, UserRole.APARTMENT_ADMIN])),
    db: AsyncSession = Depends(get_db)
):
    if not tenant_user.apartment_id:
        raise HTTPException(status_code=400, detail="Apartment context required")

    # Verify house exists
    h_res = await db.execute(
        select(House).where(
            House.id == contrib_data.house_id,
            House.apartment_id == tenant_user.apartment_id
        )
    )
    house = h_res.scalar_one_or_none()
    if not house:
        raise HTTPException(status_code=404, detail="House not found in this apartment")

    # 1. Record Ledger Entry (CREDIT entry)
    ledger_entry = await LedgerService.record_entry(
        db=db,
        apartment_id=tenant_user.apartment_id,
        house_id=house.id,
        entry_type=LedgerEntryType.CONTRIBUTION,
        debit_amount=0.0,
        credit_amount=contrib_data.amount,
        description=f"Contribution recorded via {contrib_data.payment_mode.value.upper()}" + (f" (Ref: {contrib_data.reference_number})" if contrib_data.reference_number else ""),
        created_by_id=tenant_user.user.id
    )

    # 2. Record Contribution
    contribution = Contribution(
        apartment_id=tenant_user.apartment_id,
        house_id=house.id,
        owner_id=house.owner_id,
        amount=contrib_data.amount,
        payment_mode=contrib_data.payment_mode,
        reference_number=contrib_data.reference_number,
        receipt_url=contrib_data.receipt_url,
        payment_date=contrib_data.payment_date,
        remarks=contrib_data.remarks,
        ledger_entry_id=ledger_entry.id,
        created_by_id=tenant_user.user.id
    )
    db.add(contribution)
    await db.flush()

    # Link reference_id in ledger entry
    ledger_entry.reference_id = contribution.id
    ledger_entry.reference_type = "contribution"

    await db.commit()
    await db.refresh(contribution)

    owner_name = None
    if house.owner_id:
        u_res = await db.execute(select(User).where(User.id == house.owner_id))
        u = u_res.scalar_one_or_none()
        if u:
            owner_name = u.full_name

    return ContributionResponse(
        id=contribution.id,
        apartment_id=contribution.apartment_id,
        house_id=contribution.house_id,
        house_number=house.house_number,
        owner_id=contribution.owner_id,
        owner_name=owner_name,
        amount=contribution.amount,
        payment_mode=contribution.payment_mode,
        reference_number=contribution.reference_number,
        receipt_url=contribution.receipt_url,
        payment_date=contribution.payment_date,
        remarks=contribution.remarks,
        ledger_entry_id=contribution.ledger_entry_id,
        created_at=contribution.created_at
    )
