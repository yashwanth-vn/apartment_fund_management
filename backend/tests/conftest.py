import os
import tempfile

# Configure the app for tests BEFORE importing it.
_tmp = tempfile.mkdtemp(prefix="aptkeep-test-")
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{_tmp}/test.db"
os.environ["UPLOAD_DIR"] = os.path.join(_tmp, "uploads")
os.environ["SECRET_KEY"] = "test-secret-key-not-for-production-use-0123456789"
os.environ["ENVIRONMENT"] = "test"

import bcrypt  # noqa: E402
import httpx  # noqa: E402
import pytest  # noqa: E402

from app.core.database import AsyncSessionLocal, Base, engine  # noqa: E402
from app.core.rate_limit import login_throttle  # noqa: E402
from app.core.security import get_password_hash  # noqa: E402
from app.main import app  # noqa: E402
from app.models import (  # noqa: E402
    Apartment, ApartmentStatus, ExpenseCategory, House, HouseStatus, User, UserRole, UserStatus,
)

PASSWORD = "Passw0rd!"

# Fast hashing for tests only (production keeps bcrypt's default cost).
_gensalt = bcrypt.gensalt
bcrypt.gensalt = lambda rounds=4, prefix=b"2b": _gensalt(4, prefix)


@pytest.fixture(autouse=True)
async def fresh_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    login_throttle.clear()
    yield


@pytest.fixture
async def client():
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test/api/v1") as c:
        yield c


class World:
    """Two apartments (A and B) with one user of every role in A."""

    def __init__(self, client: httpx.AsyncClient):
        self.client = client
        self.ids: dict = {}

    async def build(self):
        async with AsyncSessionLocal() as db:
            apt_a = Apartment(name="Apt A", code="AAA", address="x", contact_email="a@a.co",
                              contact_phone="1", status=ApartmentStatus.ACTIVE)
            apt_b = Apartment(name="Apt B", code="BBB", address="y", contact_email="b@b.co",
                              contact_phone="2", status=ApartmentStatus.ACTIVE)
            db.add_all([apt_a, apt_b])
            await db.flush()

            def mk(email, role, apt=None):
                u = User(email=email, role=role, full_name=email.split("@")[0], apartment_id=apt,
                         hashed_password=get_password_hash(PASSWORD), status=UserStatus.ACTIVE)
                db.add(u)
                return u

            users = {
                "super": mk("super@x.co", UserRole.SUPER_ADMIN),
                "admin": mk("admin@a.co", UserRole.APARTMENT_ADMIN, apt_a.id),
                "treasurer": mk("treasurer@a.co", UserRole.TREASURER, apt_a.id),
                "viewer": mk("viewer@a.co", UserRole.VIEWER, apt_a.id),
                "owner1": mk("owner1@a.co", UserRole.HOUSE_OWNER, apt_a.id),
                "owner2": mk("owner2@a.co", UserRole.HOUSE_OWNER, apt_a.id),
                "admin_b": mk("admin@b.co", UserRole.APARTMENT_ADMIN, apt_b.id),
            }
            await db.flush()

            houses = [
                House(apartment_id=apt_a.id, house_number="101", owner_id=users["owner1"].id, status=HouseStatus.ACTIVE),
                House(apartment_id=apt_a.id, house_number="102", owner_id=users["owner2"].id, status=HouseStatus.ACTIVE),
                House(apartment_id=apt_a.id, house_number="103", status=HouseStatus.ACTIVE),
                House(apartment_id=apt_b.id, house_number="B1", status=HouseStatus.ACTIVE),
            ]
            cat_a = ExpenseCategory(apartment_id=apt_a.id, name="Water", is_default=True)
            cat_b = ExpenseCategory(apartment_id=apt_b.id, name="Water", is_default=True)
            db.add_all(houses + [cat_a, cat_b])
            await db.commit()

            self.ids = {
                "apt_a": apt_a.id, "apt_b": apt_b.id,
                "h101": houses[0].id, "h102": houses[1].id, "h103": houses[2].id, "hb1": houses[3].id,
                "cat_a": cat_a.id, "cat_b": cat_b.id,
                **{f"user_{k}": v.id for k, v in users.items()},
            }
            self.emails = {k: v.email for k, v in users.items()}
        return self

    async def headers(self, who: str, apartment_context: int | None = None) -> dict:
        res = await self.client.post("/auth/login", json={"email": self.emails[who], "password": PASSWORD})
        assert res.status_code == 200, res.text
        h = {"Authorization": f"Bearer {res.json()['access_token']}"}
        if apartment_context:
            h["X-Apartment-Context"] = str(apartment_context)
        return h


@pytest.fixture
async def world(client):
    return await World(client).build()
