from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import CurrentTenantUser, require_permission
from app.core.permissions import MANAGEABLE_ROLES, Permission
from app.core.security import get_password_hash
from app.models.audit import AuditLog
from app.models.house import House
from app.models.user import User, UserRole
from app.schemas.user import (
    AuditLogResponse,
    PasswordResetRequest,
    UserCreate,
    UserCredentialResponse,
    UserResponse,
    UserUpdate,
)
from app.services.audit import record_audit
from app.services.user_service import create_user_account, pick_password

router = APIRouter(tags=["Users & Roles"])


def to_user_response(user: User, house: Optional[House] = None) -> UserResponse:
    return UserResponse(
        id=user.id,
        apartment_id=user.apartment_id,
        email=user.email,
        role=user.role,
        full_name=user.full_name,
        phone=user.phone,
        status=user.status,
        must_change_password=user.must_change_password,
        last_login_at=user.last_login_at,
        house_id=house.id if house else None,
        house_number=house.house_number if house else None,
        created_at=user.created_at,
    )


def check_can_manage(actor: CurrentTenantUser, role: UserRole) -> None:
    if role not in MANAGEABLE_ROLES.get(actor.role, frozenset()):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"A {actor.role.value} cannot create or manage {role.value} accounts",
        )


async def get_managed_user(db: AsyncSession, actor: CurrentTenantUser, user_id: int) -> User:
    user = (await db.execute(
        select(User).where(User.id == user_id, User.apartment_id == actor.apartment_id)
    )).scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found in this apartment")
    if user.id == actor.user.id:
        raise HTTPException(status_code=400, detail="You cannot change your own account here; use your profile instead")
    check_can_manage(actor, user.role)
    return user


@router.get("/users", response_model=List[UserResponse])
async def list_users(
    role: Optional[UserRole] = None,
    actor: CurrentTenantUser = Depends(require_permission(Permission.USERS_READ)),
    db: AsyncSession = Depends(get_db),
):
    q = select(User).where(User.apartment_id == actor.apartment_id, User.role != UserRole.SUPER_ADMIN)
    if role:
        q = q.where(User.role == role)
    users = (await db.execute(q.order_by(User.role, User.full_name))).scalars().all()

    houses: Dict[int, House] = {}
    owner_ids = [u.id for u in users if u.role == UserRole.HOUSE_OWNER]
    if owner_ids:
        for h in (await db.execute(select(House).where(House.owner_id.in_(owner_ids)).order_by(House.id))).scalars():
            houses.setdefault(h.owner_id, h)

    return [to_user_response(u, houses.get(u.id)) for u in users]


@router.post("/users", response_model=UserCredentialResponse, status_code=status.HTTP_201_CREATED)
async def create_user(
    data: UserCreate,
    actor: CurrentTenantUser = Depends(require_permission(Permission.USERS_MANAGE)),
    db: AsyncSession = Depends(get_db),
):
    check_can_manage(actor, data.role)
    user, plain = await create_user_account(
        db,
        email=data.email,
        full_name=data.full_name,
        role=data.role,
        apartment_id=actor.apartment_id,
        created_by_id=actor.user.id,
        phone=data.phone,
        password=data.password,
    )
    record_audit(db, "CREATE_USER", "User", f"Created {data.role.value} account {user.email}",
                 apartment_id=actor.apartment_id, user_id=actor.user.id)
    await db.commit()
    await db.refresh(user)
    return UserCredentialResponse(user=to_user_response(user), temporary_password=plain)


@router.patch("/users/{user_id}", response_model=UserResponse)
async def update_user(
    user_id: int,
    data: UserUpdate,
    actor: CurrentTenantUser = Depends(require_permission(Permission.USERS_MANAGE)),
    db: AsyncSession = Depends(get_db),
):
    user = await get_managed_user(db, actor, user_id)
    changes = []

    if data.role is not None and data.role != user.role:
        check_can_manage(actor, data.role)
        if user.role == UserRole.HOUSE_OWNER:
            owns = (await db.execute(select(House.id).where(House.owner_id == user.id))).first()
            if owns:
                raise HTTPException(400, "Unassign this owner's house before changing their role")
        changes.append(f"role {user.role.value} -> {data.role.value}")
        user.role = data.role
    if data.status is not None and data.status != user.status:
        changes.append(f"status {user.status.value} -> {data.status.value}")
        user.status = data.status
    if data.full_name is not None:
        user.full_name = data.full_name
    if data.phone is not None:
        user.phone = data.phone

    record_audit(db, "UPDATE_USER", "User",
                 f"Updated {user.email}" + (f": {', '.join(changes)}" if changes else ""),
                 apartment_id=actor.apartment_id, user_id=actor.user.id)
    await db.commit()
    await db.refresh(user)
    return to_user_response(user)


@router.post("/users/{user_id}/reset-password", response_model=UserCredentialResponse)
async def reset_password(
    user_id: int,
    data: PasswordResetRequest,
    actor: CurrentTenantUser = Depends(require_permission(Permission.USERS_MANAGE)),
    db: AsyncSession = Depends(get_db),
):
    user = await get_managed_user(db, actor, user_id)
    plain = pick_password(data.new_password)
    user.hashed_password = get_password_hash(plain)
    user.must_change_password = True
    record_audit(db, "RESET_PASSWORD", "User", f"Reset password for {user.email}",
                 apartment_id=actor.apartment_id, user_id=actor.user.id)
    await db.commit()
    await db.refresh(user)
    return UserCredentialResponse(user=to_user_response(user), temporary_password=plain)


@router.get("/audit-logs", response_model=List[AuditLogResponse])
async def list_audit_logs(
    limit: int = Query(200, ge=1, le=1000),
    action: Optional[str] = None,
    actor: CurrentTenantUser = Depends(require_permission(Permission.AUDIT_READ)),
    db: AsyncSession = Depends(get_db),
):
    q = (
        select(AuditLog, User.full_name)
        .outerjoin(User, User.id == AuditLog.user_id)
        .where(AuditLog.apartment_id == actor.apartment_id)
    )
    if action:
        q = q.where(AuditLog.action == action)
    rows = (await db.execute(q.order_by(AuditLog.id.desc()).limit(limit))).all()
    return [
        AuditLogResponse(
            id=log.id, apartment_id=log.apartment_id, user_id=log.user_id, user_name=name,
            action=log.action, target_entity=log.target_entity, details=log.details, timestamp=log.timestamp,
        )
        for log, name in rows
    ]
