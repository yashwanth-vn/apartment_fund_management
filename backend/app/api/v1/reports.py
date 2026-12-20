from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import CurrentTenantUser, get_apartment_user, resolve_house_scope
from app.services.report_service import ReportService

router = APIRouter(prefix="/reports", tags=["Reports"])


@router.get("/dashboard-stats")
async def get_dashboard_stats(
    actor: CurrentTenantUser = Depends(get_apartment_user),
    db: AsyncSession = Depends(get_db),
):
    return await ReportService.get_dashboard_stats(db, actor.apartment_id)


@router.get("/owner-statement")
async def get_owner_statement(
    house_id: Optional[int] = None,
    actor: CurrentTenantUser = Depends(get_apartment_user),
    db: AsyncSession = Depends(get_db),
):
    target = resolve_house_scope(actor, house_id)
    if not target:
        raise HTTPException(status_code=400, detail="House ID is required")
    statement = await ReportService.get_owner_statement(db, actor.apartment_id, target)
    if not statement:
        raise HTTPException(status_code=404, detail="House not found")
    return statement
