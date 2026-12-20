import secrets
import string
from typing import Optional, Tuple

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_password_hash, validate_password_strength
from app.models.house import House
from app.models.user import User, UserRole, UserStatus


def generate_temporary_password(length: int = 12) -> str:
    alphabet = string.ascii_letters + string.digits
    while True:
        pw = "".join(secrets.choice(alphabet) for _ in range(length))
        if any(c.isalpha() for c in pw) and any(c.isdigit() for c in pw):
            return pw


def pick_password(requested: Optional[str]) -> str:
    """Validate an admin-chosen password, or generate one."""
    if requested and requested.strip():
        validate_password_strength(requested)
        return requested
    return generate_temporary_password()


async def ensure_email_free(db: AsyncSession, email: str, exclude_user_id: Optional[int] = None) -> None:
    q = select(User.id).where(func.lower(User.email) == email.lower())
    if exclude_user_id:
        q = q.where(User.id != exclude_user_id)
    if (await db.execute(q)).first():
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "A user with this email already exists")


async def create_user_account(
    db: AsyncSession,
    *,
    email: str,
    full_name: str,
    role: UserRole,
    apartment_id: Optional[int],
    created_by_id: Optional[int],
    phone: Optional[str] = None,
    password: Optional[str] = None,
) -> Tuple[User, str]:
    """Create an account that must change its password at first login.

    Returns (user, plain_password) so the creating admin can share the password once.
    """
    await ensure_email_free(db, email)
    plain = pick_password(password)
    user = User(
        apartment_id=apartment_id,
        email=email.lower().strip(),
        hashed_password=get_password_hash(plain),
        role=role,
        full_name=full_name,
        phone=phone,
        status=UserStatus.ACTIVE,
        must_change_password=True,
        created_by_id=created_by_id,
    )
    db.add(user)
    await db.flush()
    return user, plain


async def house_for_owner(db: AsyncSession, owner_id: int) -> Optional[House]:
    res = await db.execute(select(House).where(House.owner_id == owner_id).order_by(House.id).limit(1))
    return res.scalar_one_or_none()
