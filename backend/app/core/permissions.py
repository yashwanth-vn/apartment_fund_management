"""Central role -> permission map.

Every write endpoint checks a permission from this file instead of a hand-written
list of roles, so what each role can do is defined in exactly one place.
Read access to apartment data is open to every role of that apartment; house
owners are additionally scoped to their own house inside the endpoints.
"""
from enum import Enum
from typing import Dict, FrozenSet

from app.models.user import UserRole


class Permission(str, Enum):
    # Platform
    PLATFORM_MANAGE = "platform:manage"          # apartments, platform analytics

    # Apartment settings
    APARTMENT_UPDATE = "apartment:update"

    # Users
    USERS_READ = "users:read"                    # see the apartment's user directory
    USERS_MANAGE = "users:manage"                # create users, reset passwords, change roles

    # Houses
    HOUSES_MANAGE = "houses:manage"

    # Money
    CONTRIBUTIONS_CREATE = "contributions:create"
    CONTRIBUTIONS_REVERSE = "contributions:reverse"
    EXPENSES_CREATE = "expenses:create"
    EXPENSES_EDIT = "expenses:edit"              # edit/delete unsettled expenses
    CATEGORIES_MANAGE = "categories:manage"
    SETTLEMENTS_RUN = "settlements:run"
    SETTLEMENTS_REVERSE = "settlements:reverse"

    # Reports and records
    APARTMENT_READ_ALL = "apartment:read_all"    # every house's ledger/statement, not just one's own
    AUDIT_READ = "audit:read"

    # Communication
    NOTICES_MANAGE = "notices:manage"

    # Files
    UPLOADS_CREATE = "uploads:create"

    # Online payments: owners submit a UPI payment for approval
    PAYMENTS_SUBMIT = "payments:submit"


P = Permission

_APARTMENT_ADMIN = frozenset({
    P.APARTMENT_UPDATE,
    P.USERS_READ, P.USERS_MANAGE,
    P.HOUSES_MANAGE,
    P.CONTRIBUTIONS_CREATE, P.CONTRIBUTIONS_REVERSE,
    P.EXPENSES_CREATE, P.EXPENSES_EDIT,
    P.CATEGORIES_MANAGE,
    P.SETTLEMENTS_RUN, P.SETTLEMENTS_REVERSE,
    P.APARTMENT_READ_ALL, P.AUDIT_READ,
    P.NOTICES_MANAGE,
    P.UPLOADS_CREATE,
})

ROLE_PERMISSIONS: Dict[UserRole, FrozenSet[Permission]] = {
    UserRole.SUPER_ADMIN: frozenset(Permission),
    UserRole.APARTMENT_ADMIN: _APARTMENT_ADMIN,
    # Treasurer: day-to-day money work. Cannot manage users, houses, or reverse anything.
    UserRole.TREASURER: frozenset({
        P.CONTRIBUTIONS_CREATE,
        P.EXPENSES_CREATE, P.EXPENSES_EDIT,
        P.SETTLEMENTS_RUN,
        P.APARTMENT_READ_ALL,
        P.USERS_READ,
        P.UPLOADS_CREATE,
    }),
    # Viewer / committee member: read-only view of the whole apartment.
    UserRole.VIEWER: frozenset({
        P.APARTMENT_READ_ALL,
        P.USERS_READ,
    }),
    # House owner: read-only, own house only (enforced in endpoints), plus reporting
    # a UPI payment, which only reaches the ledger once staff approve it.
    UserRole.HOUSE_OWNER: frozenset({P.PAYMENTS_SUBMIT}),
}

# Which roles each role may create / manage inside an apartment.
MANAGEABLE_ROLES: Dict[UserRole, FrozenSet[UserRole]] = {
    UserRole.SUPER_ADMIN: frozenset({
        UserRole.APARTMENT_ADMIN, UserRole.TREASURER, UserRole.VIEWER, UserRole.HOUSE_OWNER,
    }),
    UserRole.APARTMENT_ADMIN: frozenset({
        UserRole.TREASURER, UserRole.VIEWER, UserRole.HOUSE_OWNER,
    }),
}


def has_permission(role: UserRole, permission: Permission) -> bool:
    return permission in ROLE_PERMISSIONS.get(role, frozenset())


def permissions_for(role: UserRole) -> list[str]:
    return sorted(p.value for p in ROLE_PERMISSIONS.get(role, frozenset()))
