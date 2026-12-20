"""Initialise the database.

    python seed.py              # run migrations, create the super admin if none exists (safe to re-run)
    python seed.py --demo       # ...and add a demo apartment with users of every role
    python seed.py --reset      # DROP ALL DATA, re-run migrations, then seed (add --demo for demo data)

The super admin password comes from SUPERADMIN_PASSWORD; if it is not set a random
one is generated and printed once. Accounts created here must change their
password at first login (except demo accounts).
"""
import argparse
import asyncio
import os
import sys

from alembic import command
from alembic.config import Config
from sqlalchemy import func, inspect, select, text

from app.core.config import settings
from app.core.database import AsyncSessionLocal, Base, engine
from app.core.security import get_password_hash
from app.models import (
    Apartment,
    ApartmentStatus,
    ExpenseCategory,
    House,
    HouseStatus,
    OccupancyStatus,
    User,
    UserRole,
    UserStatus,
)
from app.api.v1.super_admin import DEFAULT_CATEGORIES
from app.services.user_service import generate_temporary_password

HERE = os.path.dirname(os.path.abspath(__file__))
DEMO_PASSWORD = "Demo@1234"


def run_migrations() -> None:
    cfg = Config(os.path.join(HERE, "alembic.ini"))
    cfg.set_main_option("script_location", os.path.join(HERE, "migrations"))
    command.upgrade(cfg, "head")


async def lock_down_public_api() -> None:
    """Supabase publishes the `public` schema through its Data API (PostgREST) to anyone
    holding the project's anon key. AptKeep never uses that API, so: enable row level
    security with no policies on every table, and revoke the API roles' grants.
    The app's own connection (the table owner) is unaffected. Safe to re-run."""
    if engine.dialect.name != "postgresql":
        return
    async with engine.begin() as conn:
        tables = (await conn.execute(text(
            "SELECT tablename FROM pg_tables WHERE schemaname = current_schema()"
        ))).scalars().all()
        api_roles = (await conn.execute(text(
            "SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated')"
        ))).scalars().all()
        for table in tables:
            await conn.execute(text(f'ALTER TABLE "{table}" ENABLE ROW LEVEL SECURITY'))
            for role in api_roles:
                await conn.execute(text(f'REVOKE ALL ON TABLE "{table}" FROM {role}'))
        schema = (await conn.execute(text("SELECT current_schema()"))).scalar_one()
        for role in api_roles:
            await conn.execute(text(f'REVOKE ALL ON ALL SEQUENCES IN SCHEMA "{schema}" FROM {role}'))
    await engine.dispose()
    if tables:
        print(f"✔ Row level security on for {len(tables)} tables"
              + (f"; revoked Data API access ({', '.join(api_roles)})" if api_roles else ""))


async def is_legacy_database() -> bool:
    """True for a database created by the old create_all() code (tables but no migration history)."""
    def check(sync_conn):
        tables = set(inspect(sync_conn).get_table_names())
        return "users" in tables and "alembic_version" not in tables
    async with engine.connect() as conn:
        legacy = await conn.run_sync(check)
    await engine.dispose()
    return legacy


async def drop_everything() -> None:
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.execute(text("DROP TABLE IF EXISTS alembic_version"))
    await engine.dispose()


async def seed(demo: bool) -> None:
    await ensure_super_admin()
    if demo:
        await seed_demo()
    await engine.dispose()


async def ensure_super_admin() -> None:
    async with AsyncSessionLocal() as db:
        exists = await db.scalar(select(func.count(User.id)).where(User.role == UserRole.SUPER_ADMIN))
        if exists:
            print("✔ Super admin already exists - nothing to do.")
            return
        password = settings.SUPERADMIN_PASSWORD or generate_temporary_password(14)
        db.add(User(
            email=settings.SUPERADMIN_EMAIL.lower(),
            hashed_password=get_password_hash(password),
            role=UserRole.SUPER_ADMIN,
            full_name="Platform Super Admin",
            status=UserStatus.ACTIVE,
            must_change_password=True,
        ))
        await db.commit()
        print(f"✔ Created super admin {settings.SUPERADMIN_EMAIL}")
        if not settings.SUPERADMIN_PASSWORD:
            print(f"  Temporary password (shown once): {password}")
        print("  You will be asked to change it at first login.")


async def seed_demo() -> None:
    async with AsyncSessionLocal() as db:
        if await db.scalar(select(Apartment.id).where(Apartment.code == "EMERALD")):
            print("✔ Demo apartment already exists - skipping demo data.")
            return

        apt = Apartment(
            name="Emerald Heights Residency",
            code="EMERALD",
            address="100 Grand Avenue, Bengaluru 560001",
            contact_email="contact@emerald.example",
            contact_phone="+91 80 1234 5678",
            status=ApartmentStatus.ACTIVE,
        )
        db.add(apt)
        await db.flush()

        for name, desc in DEFAULT_CATEGORIES:
            db.add(ExpenseCategory(apartment_id=apt.id, name=name, description=desc, is_default=True))

        def user(email, name, role):
            u = User(
                apartment_id=apt.id, email=email, full_name=name, role=role,
                hashed_password=get_password_hash(DEMO_PASSWORD), status=UserStatus.ACTIVE,
                must_change_password=False,
            )
            db.add(u)
            return u

        user("admin@emerald.example", "Marcus Vance", UserRole.APARTMENT_ADMIN)
        user("treasurer@emerald.example", "Priya Raman", UserRole.TREASURER)
        user("viewer@emerald.example", "Committee Member", UserRole.VIEWER)
        owners = [
            user("owner101@emerald.example", "Anita Sharma", UserRole.HOUSE_OWNER),
            user("owner102@emerald.example", "Rahul Verma", UserRole.HOUSE_OWNER),
        ]
        await db.flush()
        for i, number in enumerate(["A-101", "A-102", "A-201", "A-202"]):
            db.add(House(
                apartment_id=apt.id, house_number=number, block="A", floor=int(number[2]),
                owner_id=owners[i].id if i < len(owners) else None,
                occupancy_status=OccupancyStatus.OCCUPIED if i < len(owners) else OccupancyStatus.VACANT,
                status=HouseStatus.ACTIVE,
            ))
        await db.commit()

    print("✔ Demo apartment EMERALD created. All demo accounts use password:", DEMO_PASSWORD)
    for email in ("admin", "treasurer", "viewer", "owner101", "owner102"):
        print(f"    {email}@emerald.example")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--demo", action="store_true", help="add a demo apartment with sample users")
    parser.add_argument("--reset", action="store_true", help="DROP ALL DATA before seeding")
    args = parser.parse_args()

    if args.reset:
        if settings.ENVIRONMENT.lower() == "production":
            sys.exit("Refusing to --reset when ENVIRONMENT=production")
        print("⚠ Dropping all tables...")
        asyncio.run(drop_everything())
    elif asyncio.run(is_legacy_database()):
        sys.exit(
            "This database was created by an older version of AptKeep without migrations.\n"
            "Back it up if you need the data, then recreate it with:\n"
            "    python seed.py --reset --demo\n"
        )

    run_migrations()
    asyncio.run(lock_down_public_api())
    asyncio.run(seed(args.demo))


if __name__ == "__main__":
    main()
