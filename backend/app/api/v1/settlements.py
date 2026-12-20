from typing import List

from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import CurrentTenantUser, get_apartment_user, require_permission
from app.core.permissions import Permission
from app.models.settlement import Settlement
from app.schemas.financial import SettlementPreview, SettlementResponse
from app.services.settlement_service import SettlementService

router = APIRouter(prefix="/settlements", tags=["Settlements"])


@router.get("/preview", response_model=SettlementPreview)
async def preview_settlement(
    actor: CurrentTenantUser = Depends(require_permission(Permission.SETTLEMENTS_RUN)),
    db: AsyncSession = Depends(get_db),
):
    return await SettlementService.generate_preview(db, actor.apartment_id)


@router.post("/confirm", response_model=SettlementResponse, status_code=status.HTTP_201_CREATED)
async def confirm_settlement(
    actor: CurrentTenantUser = Depends(require_permission(Permission.SETTLEMENTS_RUN)),
    db: AsyncSession = Depends(get_db),
):
    return await SettlementService.execute_settlement(db, actor.apartment_id, actor.user.id)


@router.get("", response_model=List[SettlementResponse])
async def list_settlements(
    actor: CurrentTenantUser = Depends(get_apartment_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(
        select(Settlement).where(Settlement.apartment_id == actor.apartment_id).order_by(Settlement.id.desc())
    )
    return res.scalars().all()


@router.post("/{settlement_id}/reverse", response_model=SettlementResponse)
async def reverse_settlement(
    settlement_id: int,
    actor: CurrentTenantUser = Depends(require_permission(Permission.SETTLEMENTS_REVERSE)),
    db: AsyncSession = Depends(get_db),
):
    return await SettlementService.reverse_settlement(db, settlement_id, actor.apartment_id, actor.user.id)
