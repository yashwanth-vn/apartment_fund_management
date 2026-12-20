from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import CurrentTenantUser, get_apartment_user, require_permission
from app.core.permissions import Permission
from app.models.apartment import Apartment
from app.schemas.apartment import ApartmentResponse, ApartmentUpdate
from app.services.audit import record_audit

router = APIRouter(prefix="/apartments", tags=["Apartments"])


@router.get("/my-apartment", response_model=ApartmentResponse)
async def get_my_apartment(
    actor: CurrentTenantUser = Depends(get_apartment_user),
    db: AsyncSession = Depends(get_db),
):
    apt = await db.get(Apartment, actor.apartment_id)
    if not apt:
        raise HTTPException(status_code=404, detail="Apartment not found")
    return apt


@router.put("/my-apartment", response_model=ApartmentResponse)
async def update_my_apartment(
    data: ApartmentUpdate,
    actor: CurrentTenantUser = Depends(require_permission(Permission.APARTMENT_UPDATE)),
    db: AsyncSession = Depends(get_db),
):
    apt = await db.get(Apartment, actor.apartment_id)
    if not apt:
        raise HTTPException(status_code=404, detail="Apartment not found")
    fields = data.model_dump(exclude_unset=True, exclude_none=True)
    for key, value in fields.items():
        setattr(apt, key, value)
    record_audit(db, "UPDATE_APARTMENT", "Apartment", f"Updated {sorted(fields)}",
                 apartment_id=apt.id, user_id=actor.user.id)
    await db.commit()
    await db.refresh(apt)
    return apt
