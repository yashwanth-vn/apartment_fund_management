import asyncio
from datetime import datetime, timezone
from app.core.database import engine, AsyncSessionLocal, Base
from app.core.security import get_password_hash
from app.models import (
    Apartment, ApartmentStatus,
    User, UserRole, UserStatus,
    ExpenseCategory
)

async def seed_clean_data():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)

    async with AsyncSessionLocal() as db:
        print("🌱 Seeding clean production initial state...")

        # 1. Super Admin
        super_admin = User(
            email="superadmin@aptkeep.com",
            hashed_password=get_password_hash("admin123"),
            role=UserRole.SUPER_ADMIN,
            full_name="Global Super Admin",
            phone="+1 (555) 000-0000",
            status=UserStatus.ACTIVE
        )
        db.add(super_admin)
        await db.flush()

        # 2. Primary Apartment - Emerald Heights Residency
        apt1 = Apartment(
            name="Emerald Heights Residency",
            code="EMERALD",
            address="100 Grand Avenue, Financial District, NY 10001",
            contact_email="contact@emeraldheights.com",
            contact_phone="+1 (555) 123-4567",
            status=ApartmentStatus.ACTIVE
        )
        db.add(apt1)
        await db.flush()

        # Apartment 1 Admin
        admin1 = User(
            apartment_id=apt1.id,
            email="admin@emerald.com",
            hashed_password=get_password_hash("admin123"),
            role=UserRole.APARTMENT_ADMIN,
            full_name="Marcus Vance (Admin)",
            phone="+1 (555) 987-6543",
            status=UserStatus.ACTIVE
        )
        db.add(admin1)
        await db.flush()

        # Add initial standard expense categories
        default_categories = [
            ("Water Supply", "Monthly municipal & tanker water supply expenses"),
            ("Electricity", "Common area lighting, elevator & motor power bills"),
            ("Cleaning & Sanitation", "Housekeeping staff salaries and cleaning chemicals"),
            ("Security & Watchman", "Security guard agency monthly payroll"),
            ("Repairs & Maintenance", "Plumbing, electrical & general handyman repairs"),
            ("Generator Fuel", "Fuel for backup diesel generator"),
            ("Elevator AMC", "Annual Maintenance Contract for Elevators")
        ]
        for cat_name, desc in default_categories:
            db.add(ExpenseCategory(
                apartment_id=apt1.id,
                name=cat_name,
                description=desc,
                is_default=True
            ))

        await db.commit()
        print("🎉 Clean initialization complete! Super Admin & Apartment Admin ready.")

if __name__ == "__main__":
    asyncio.run(seed_clean_data())
