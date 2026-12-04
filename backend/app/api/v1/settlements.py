from fastapi import APIRouter, Depends, HTTPException, status
from typing import List
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.database import get_db
from app.core.deps import get_current_tenant_user, require_roles, CurrentTenantUser
from app.models.settlement import Settlement
from app.models.user import UserRole
from app.schemas.financial import SettlementPreview, SettlementResponse
from app.services.settlement_service import SettlementService

router = APIRouter(prefix="/settlements", tags=["Settlements"])

@router.get("/preview", response_model=SettlementPreview)
async def preview_settlement(
    tenant_user: CurrentTenantUser = Depends(require_roles([UserRole.SUPER_ADMIN, UserRole.APARTMENT_ADMIN])),
    db: AsyncSession = Depends(get_db)
):
    if not tenant_user.apartment_id:
        raise HTTPException(status_code=400, detail="Apartment context required")

    return await SettlementService.generate_preview(db, tenant_user.apartment_id)

@router.post("/confirm", response_model=SettlementResponse, status_code=status.HTTP_201_CREATED)
async def confirm_settlement(
    tenant_user: CurrentTenantUser = Depends(require_roles([UserRole.SUPER_ADMIN, UserRole.APARTMENT_ADMIN])),
    db: AsyncSession = Depends(get_db)
):
    if not tenant_user.apartment_id:
        raise HTTPException(status_code=400, detail="Apartment context required")

    return await SettlementService.execute_settlement(
        db=db,
        apartment_id=tenant_user.apartment_id,
        user_id=tenant_user.user.id
    )

@router.get("", response_model=List[SettlementResponse])
async def list_settlements(
    tenant_user: CurrentTenantUser = Depends(get_current_tenant_user),
    db: AsyncSession = Depends(get_db)
):
    if not tenant_user.apartment_id:
        raise HTTPException(status_code=400, detail="Apartment context required")

    result = await db.execute(
        select(Settlement)
        .where(Settlement.apartment_id == tenant_user.apartment_id)
        .order_by(Settlement.id.desc())
    )
    return result.scalars().all()

@router.post("/{settlement_id}/reverse", response_model=SettlementResponse)
async def reverse_settlement(
    settlement_id: int,
    tenant_user: CurrentTenantUser = Depends(require_roles([UserRole.SUPER_ADMIN, UserRole.APARTMENT_ADMIN])),
    db: AsyncSession = Depends(get_db)
):
    if not tenant_user.apartment_id:
        raise HTTPException(status_code=400, detail="Apartment context required")

    return await SettlementService.reverse_settlement(
        db=db,
        settlement_id=settlement_id,
        apartment_id=tenant_user.apartment_id,
        user_id=tenant_user.user.id
    )
