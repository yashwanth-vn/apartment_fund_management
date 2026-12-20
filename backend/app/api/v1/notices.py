from fastapi import APIRouter, Depends, HTTPException, status
from typing import List
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.database import get_db
from app.core.deps import get_apartment_user, require_permission, CurrentTenantUser
from app.core.permissions import Permission
from app.models.notice import Notice
from app.schemas.financial import NoticeCreate, NoticeUpdate, NoticeResponse

router = APIRouter(prefix="/notices", tags=["Notices"])

@router.get("", response_model=List[NoticeResponse])
async def list_notices(
    tenant_user: CurrentTenantUser = Depends(get_apartment_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(Notice)
        .where(Notice.apartment_id == tenant_user.apartment_id)
        .order_by(Notice.is_pinned.desc(), Notice.created_at.desc())
    )
    return result.scalars().all()

@router.post("", response_model=NoticeResponse, status_code=status.HTTP_201_CREATED)
async def create_notice(
    notice_data: NoticeCreate,
    tenant_user: CurrentTenantUser = Depends(require_permission(Permission.NOTICES_MANAGE)),
    db: AsyncSession = Depends(get_db)
):
    notice = Notice(
        apartment_id=tenant_user.apartment_id,
        title=notice_data.title,
        content=notice_data.content,
        is_pinned=notice_data.is_pinned,
        created_by_id=tenant_user.user.id
    )
    db.add(notice)
    await db.commit()
    await db.refresh(notice)
    return notice

@router.patch("/{notice_id}", response_model=NoticeResponse)
async def update_notice(
    notice_id: int,
    notice_data: NoticeUpdate,
    tenant_user: CurrentTenantUser = Depends(require_permission(Permission.NOTICES_MANAGE)),
    db: AsyncSession = Depends(get_db)
):
    res = await db.execute(
        select(Notice).where(
            Notice.id == notice_id,
            Notice.apartment_id == tenant_user.apartment_id
        )
    )
    notice = res.scalar_one_or_none()
    if not notice:
        raise HTTPException(status_code=404, detail="Notice not found")

    if notice_data.title is not None:
        notice.title = notice_data.title
    if notice_data.content is not None:
        notice.content = notice_data.content
    if notice_data.is_pinned is not None:
        notice.is_pinned = notice_data.is_pinned

    await db.commit()
    await db.refresh(notice)
    return notice

@router.delete("/{notice_id}")
async def delete_notice(
    notice_id: int,
    tenant_user: CurrentTenantUser = Depends(require_permission(Permission.NOTICES_MANAGE)),
    db: AsyncSession = Depends(get_db)
):
    res = await db.execute(
        select(Notice).where(
            Notice.id == notice_id,
            Notice.apartment_id == tenant_user.apartment_id
        )
    )
    notice = res.scalar_one_or_none()
    if not notice:
        raise HTTPException(status_code=404, detail="Notice not found")

    await db.delete(notice)
    await db.commit()
    return {"message": "Notice deleted"}
