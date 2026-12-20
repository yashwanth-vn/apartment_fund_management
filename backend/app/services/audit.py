from typing import Optional

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.audit import AuditLog


def record_audit(
    db: AsyncSession,
    action: str,
    target_entity: str,
    details: Optional[str] = None,
    apartment_id: Optional[int] = None,
    user_id: Optional[int] = None,
) -> None:
    """Add an audit row to the current transaction (committed with the caller's change)."""
    db.add(AuditLog(
        apartment_id=apartment_id,
        user_id=user_id,
        action=action,
        target_entity=target_entity,
        details=details,
    ))
