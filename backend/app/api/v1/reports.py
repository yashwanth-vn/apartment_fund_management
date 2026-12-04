from fastapi import APIRouter, Depends, HTTPException, status
from typing import Dict, Any, Optional
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_tenant_user, CurrentTenantUser, verify_owner_house_access
from app.models.user import UserRole
from app.services.report_service import ReportService

router = APIRouter(prefix="/reports", tags=["Reports"])

@router.get("/dashboard-stats")
async def get_dashboard_stats(
    tenant_user: CurrentTenantUser = Depends(get_current_tenant_user),
    db: AsyncSession = Depends(get_db)
):
    if not tenant_user.apartment_id:
        raise HTTPException(status_code=400, detail="Apartment context required")

    return await ReportService.get_dashboard_stats(db, tenant_user.apartment_id)

@router.get("/owner-statement")
async def get_owner_statement(
    house_id: Optional[int] = None,
    tenant_user: CurrentTenantUser = Depends(get_current_tenant_user),
    db: AsyncSession = Depends(get_db)
):
    if not tenant_user.apartment_id:
        raise HTTPException(status_code=400, detail="Apartment context required")

    target_house_id = house_id
    if tenant_user.role == UserRole.HOUSE_OWNER:
        if tenant_user.house_id is None:
            raise HTTPException(status_code=404, detail="No house assigned to current owner")
        if target_house_id and target_house_id != tenant_user.house_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Forbidden: House owners can only access their own house statement"
            )
        target_house_id = tenant_user.house_id

    if not target_house_id:
        raise HTTPException(status_code=400, detail="House ID is required")

    return await ReportService.get_owner_statement(
        db=db,
        apartment_id=tenant_user.apartment_id,
        house_id=target_house_id
    )
