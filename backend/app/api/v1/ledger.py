from fastapi import APIRouter, Depends, HTTPException, status
from typing import List, Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.database import get_db
from app.core.deps import get_current_tenant_user, CurrentTenantUser, verify_owner_house_access
from app.models.ledger import LedgerEntry
from app.models.house import House
from app.models.user import UserRole
from app.schemas.financial import LedgerEntryResponse

router = APIRouter(prefix="/ledger", tags=["Ledger"])

@router.get("", response_model=List[LedgerEntryResponse])
async def list_ledger(
    house_id: Optional[int] = None,
    tenant_user: CurrentTenantUser = Depends(get_current_tenant_user),
    db: AsyncSession = Depends(get_db)
):
    if not tenant_user.apartment_id:
        raise HTTPException(status_code=400, detail="Apartment context required")

    # Security check: House Owner can only see their own house's ledger entries!
    if tenant_user.role == UserRole.HOUSE_OWNER:
        if tenant_user.house_id is None:
            return []
        if house_id and house_id != tenant_user.house_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Forbidden: House owners can only access their own house ledger"
            )
        house_id = tenant_user.house_id

    query = select(LedgerEntry).where(LedgerEntry.apartment_id == tenant_user.apartment_id)

    if house_id:
        query = query.where(LedgerEntry.house_id == house_id)

    result = await db.execute(query.order_by(LedgerEntry.transaction_date.desc(), LedgerEntry.id.desc()))
    entries = result.scalars().all()

    response = []
    for e in entries:
        h_res = await db.execute(select(House).where(House.id == e.house_id))
        house = h_res.scalar_one_or_none()
        house_num = house.house_number if house else "N/A"

        response.append(LedgerEntryResponse(
            id=e.id,
            apartment_id=e.apartment_id,
            house_id=e.house_id,
            house_number=house_num,
            entry_type=e.entry_type,
            debit_amount=e.debit_amount,
            credit_amount=e.credit_amount,
            running_balance=e.running_balance,
            description=e.description,
            reference_id=e.reference_id,
            reference_type=e.reference_type,
            transaction_date=e.transaction_date,
            created_at=e.created_at
        ))
    return response
