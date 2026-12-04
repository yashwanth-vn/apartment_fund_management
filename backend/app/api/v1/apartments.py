from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.database import get_db
from app.core.deps import get_current_tenant_user, require_roles, CurrentTenantUser
from app.models.apartment import Apartment
from app.models.user import UserRole
from app.schemas.apartment import ApartmentResponse, ApartmentUpdate

router = APIRouter(prefix="/apartments", tags=["Apartments"])

@router.get("/my-apartment", response_model=ApartmentResponse)
async def get_my_apartment(
    tenant_user: CurrentTenantUser = Depends(get_current_tenant_user),
    db: AsyncSession = Depends(get_db)
):
    if not tenant_user.apartment_id:
        raise HTTPException(status_code=400, detail="No apartment associated with user")

    result = await db.execute(select(Apartment).where(Apartment.id == tenant_user.apartment_id))
    apt = result.scalar_one_or_none()
    if not apt:
        raise HTTPException(status_code=404, detail="Apartment not found")
    return apt

@router.put("/my-apartment", response_model=ApartmentResponse)
async def update_my_apartment(
    apt_update: ApartmentUpdate,
    tenant_user: CurrentTenantUser = Depends(require_roles([UserRole.SUPER_ADMIN, UserRole.APARTMENT_ADMIN])),
    db: AsyncSession = Depends(get_db)
):
    if not tenant_user.apartment_id:
        raise HTTPException(status_code=400, detail="No apartment associated with user")

    result = await db.execute(select(Apartment).where(Apartment.id == tenant_user.apartment_id))
    apt = result.scalar_one_or_none()
    if not apt:
        raise HTTPException(status_code=404, detail="Apartment not found")

    if apt_update.name is not None:
        apt.name = apt_update.name
    if apt_update.logo_url is not None:
        apt.logo_url = apt_update.logo_url
    if apt_update.address is not None:
        apt.address = apt_update.address
    if apt_update.contact_email is not None:
        apt.contact_email = apt_update.contact_email
    if apt_update.contact_phone is not None:
        apt.contact_phone = apt_update.contact_phone

    await db.commit()
    await db.refresh(apt)
    return apt
