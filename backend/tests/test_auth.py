from sqlalchemy import update

from app.core.database import AsyncSessionLocal
from app.models import Apartment, ApartmentStatus, User, UserStatus
from tests.conftest import PASSWORD


async def test_login_returns_profile_and_permissions(client, world):
    res = await client.post("/auth/login", json={"email": "admin@a.co", "password": PASSWORD})
    assert res.status_code == 200
    body = res.json()
    assert body["role"] == "apartment_admin"
    assert "users:manage" in body["permissions"]
    assert body["must_change_password"] is False


async def test_login_is_case_insensitive_on_email(client, world):
    res = await client.post("/auth/login", json={"email": "ADMIN@A.CO", "password": PASSWORD})
    assert res.status_code == 200


async def test_wrong_password_and_lockout(client, world):
    for _ in range(5):
        res = await client.post("/auth/login", json={"email": "admin@a.co", "password": "nope"})
        assert res.status_code == 401
    res = await client.post("/auth/login", json={"email": "admin@a.co", "password": PASSWORD})
    assert res.status_code == 429


async def test_unverified_social_login_endpoints_are_gone(client, world):
    for path in ("/auth/clerk-login", "/auth/google-login"):
        res = await client.post(path, json={"email": "super@x.co"})
        assert res.status_code in (404, 405)


async def test_requests_without_token_are_rejected(client, world):
    assert (await client.get("/houses")).status_code == 401
    bad = {"Authorization": "Bearer not-a-token"}
    assert (await client.get("/houses", headers=bad)).status_code == 401


async def test_new_user_must_change_password_before_using_api(client, world):
    admin = await world.headers("admin")
    res = await client.post("/users", headers=admin, json={
        "email": "new@a.co", "full_name": "New Viewer", "role": "viewer",
    })
    assert res.status_code == 201, res.text
    temp = res.json()["temporary_password"]
    assert res.json()["user"]["must_change_password"] is True

    login = await client.post("/auth/login", json={"email": "new@a.co", "password": temp})
    assert login.status_code == 200
    assert login.json()["must_change_password"] is True
    h = {"Authorization": f"Bearer {login.json()['access_token']}"}

    blocked = await client.get("/houses", headers=h)
    assert blocked.status_code == 403
    assert blocked.json()["detail"] == "PASSWORD_CHANGE_REQUIRED"
    assert (await client.get("/auth/me", headers=h)).status_code == 200

    weak = await client.post("/auth/change-password", headers=h,
                             json={"current_password": temp, "new_password": "short"})
    assert weak.status_code == 400

    ok = await client.post("/auth/change-password", headers=h,
                           json={"current_password": temp, "new_password": "BrandNew123"})
    assert ok.status_code == 200
    assert ok.json()["must_change_password"] is False
    assert (await client.get("/houses", headers=h)).status_code == 200


async def test_inactive_user_cannot_log_in_or_use_token(client, world):
    h = await world.headers("viewer")
    async with AsyncSessionLocal() as db:
        await db.execute(update(User).where(User.id == world.ids["user_viewer"]).values(status=UserStatus.INACTIVE))
        await db.commit()
    assert (await client.get("/houses", headers=h)).status_code == 403
    res = await client.post("/auth/login", json={"email": "viewer@a.co", "password": PASSWORD})
    assert res.status_code == 403


async def test_suspended_apartment_blocks_its_users(client, world):
    h = await world.headers("admin")
    async with AsyncSessionLocal() as db:
        await db.execute(update(Apartment).where(Apartment.id == world.ids["apt_a"])
                         .values(status=ApartmentStatus.SUSPENDED))
        await db.commit()
    assert (await client.get("/houses", headers=h)).status_code == 403
    res = await client.post("/auth/login", json={"email": "admin@a.co", "password": PASSWORD})
    assert res.status_code == 403
