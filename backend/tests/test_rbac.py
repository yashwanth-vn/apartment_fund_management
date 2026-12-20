import pytest


async def test_admin_creates_users_but_not_other_admins(client, world):
    admin = await world.headers("admin")
    for role in ("treasurer", "viewer", "house_owner"):
        res = await client.post("/users", headers=admin, json={
            "email": f"{role}2@a.co", "full_name": role, "role": role, "password": "GoodPass123",
        })
        assert res.status_code == 201, res.text
        assert res.json()["temporary_password"] == "GoodPass123"

    res = await client.post("/users", headers=admin, json={
        "email": "admin2@a.co", "full_name": "x", "role": "apartment_admin",
    })
    assert res.status_code == 403
    res = await client.post("/users", headers=admin, json={
        "email": "super2@a.co", "full_name": "x", "role": "super_admin",
    })
    assert res.status_code == 403


async def test_super_admin_can_create_apartment_admin(client, world):
    sup = await world.headers("super", apartment_context=world.ids["apt_a"])
    res = await client.post("/users", headers=sup, json={
        "email": "admin2@a.co", "full_name": "Second Admin", "role": "apartment_admin",
    })
    assert res.status_code == 201


async def test_duplicate_email_rejected(client, world):
    admin = await world.headers("admin")
    res = await client.post("/users", headers=admin, json={
        "email": "Viewer@A.co", "full_name": "x", "role": "viewer",
    })
    assert res.status_code == 400


@pytest.mark.parametrize("who", ["treasurer", "viewer", "owner1"])
async def test_non_admins_cannot_manage_users(client, world, who):
    h = await world.headers(who)
    res = await client.post("/users", headers=h, json={"email": "z@a.co", "full_name": "z", "role": "viewer"})
    assert res.status_code == 403
    res = await client.post(f"/users/{world.ids['user_owner2']}/reset-password", headers=h, json={})
    assert res.status_code == 403


async def test_admin_cannot_manage_self_or_peer_admin(client, world):
    admin = await world.headers("admin")
    res = await client.patch(f"/users/{world.ids['user_admin']}", headers=admin, json={"status": "inactive"})
    assert res.status_code == 400
    res = await client.patch(f"/users/{world.ids['user_admin_b']}", headers=admin, json={"status": "inactive"})
    assert res.status_code == 404  # other apartment is invisible


async def test_reset_password_forces_change(client, world):
    admin = await world.headers("admin")
    res = await client.post(f"/users/{world.ids['user_viewer']}/reset-password", headers=admin, json={})
    assert res.status_code == 200
    temp = res.json()["temporary_password"]
    login = await client.post("/auth/login", json={"email": "viewer@a.co", "password": temp})
    assert login.json()["must_change_password"] is True


async def test_viewer_reads_everything_but_writes_nothing(client, world):
    v = await world.headers("viewer")
    for path in ("/houses", "/owners", "/users", "/contributions", "/expenses", "/ledger",
                 "/settlements", "/notices", "/reports/dashboard-stats",
                 f"/reports/owner-statement?house_id={world.ids['h102']}"):
        res = await client.get(path, headers=v)
        assert res.status_code == 200, (path, res.text)
    assert len((await client.get("/houses", headers=v)).json()) == 3

    writes = [
        ("post", "/expenses", {"category_id": world.ids["cat_a"], "description": "x", "amount": 10,
                               "paid_to": "y", "expense_date": "2026-01-01"}),
        ("post", "/contributions", {"house_id": world.ids["h101"], "amount": 10, "payment_mode": "cash",
                                    "payment_date": "2026-01-01"}),
        ("post", "/houses", {"house_number": "999"}),
        ("post", "/notices", {"title": "t", "content": "c"}),
        ("post", "/categories", {"name": "New"}),
        ("post", "/settlements/confirm", None),
        ("get", "/settlements/preview", None),
        ("get", "/audit-logs", None),
    ]
    for method, path, body in writes:
        res = await client.request(method, path, headers=v, json=body)
        assert res.status_code == 403, (path, res.status_code)


async def test_treasurer_handles_money_but_cannot_reverse(client, world):
    t = await world.headers("treasurer")
    res = await client.post("/expenses", headers=t, json={
        "category_id": world.ids["cat_a"], "description": "Pump", "amount": 90,
        "paid_to": "Plumber", "expense_date": "2026-01-01"})
    assert res.status_code == 201
    res = await client.post("/contributions", headers=t, json={
        "house_id": world.ids["h101"], "amount": 500, "payment_mode": "upi", "payment_date": "2026-01-02"})
    assert res.status_code == 201
    contribution_id = res.json()["id"]
    res = await client.post("/settlements/confirm", headers=t)
    assert res.status_code == 201
    settlement_id = res.json()["id"]

    assert (await client.post(f"/settlements/{settlement_id}/reverse", headers=t)).status_code == 403
    assert (await client.post(f"/contributions/{contribution_id}/reverse", headers=t,
                              json={"reason": "x"})).status_code == 403
    assert (await client.post("/houses", headers=t, json={"house_number": "999"})).status_code == 403
    assert (await client.post("/notices", headers=t, json={"title": "t", "content": "c"})).status_code == 403


async def test_owner_is_scoped_to_own_house(client, world):
    o = await world.headers("owner1")
    houses = (await client.get("/houses", headers=o)).json()
    assert [h["house_number"] for h in houses] == ["101"]

    assert (await client.get(f"/ledger?house_id={world.ids['h102']}", headers=o)).status_code == 403
    assert (await client.get(f"/houses/{world.ids['h102']}", headers=o)).status_code == 403
    assert (await client.get(f"/reports/owner-statement?house_id={world.ids['h102']}", headers=o)).status_code == 403
    assert (await client.get("/reports/owner-statement", headers=o)).status_code == 200
    assert (await client.get("/owners", headers=o)).status_code == 403
    assert (await client.get("/users", headers=o)).status_code == 403

    admin = await world.headers("admin")
    await client.post("/contributions", headers=admin, json={
        "house_id": world.ids["h102"], "amount": 100, "payment_mode": "cash", "payment_date": "2026-01-01"})
    assert (await client.get("/contributions", headers=o)).json() == []


async def test_tenant_isolation_between_apartments(client, world):
    b = await world.headers("admin_b")
    houses = (await client.get("/houses", headers=b)).json()
    assert [h["house_number"] for h in houses] == ["B1"]
    assert (await client.get(f"/houses/{world.ids['h101']}", headers=b)).status_code == 404
    res = await client.post("/contributions", headers=b, json={
        "house_id": world.ids["h101"], "amount": 10, "payment_mode": "cash", "payment_date": "2026-01-01"})
    assert res.status_code == 404
    res = await client.post("/expenses", headers=b, json={
        "category_id": world.ids["cat_a"], "description": "x", "amount": 1, "paid_to": "y",
        "expense_date": "2026-01-01"})
    assert res.status_code == 404
    # Apartment admins cannot switch context with the header
    h = {**b, "X-Apartment-Context": str(world.ids["apt_a"])}
    assert [x["house_number"] for x in (await client.get("/houses", headers=h)).json()] == ["B1"]


async def test_super_admin_needs_context_and_platform_routes_are_restricted(client, world):
    sup = await world.headers("super")
    assert (await client.get("/houses", headers=sup)).status_code == 400
    sup_a = await world.headers("super", apartment_context=world.ids["apt_a"])
    assert len((await client.get("/houses", headers=sup_a)).json()) == 3

    admin = await world.headers("admin")
    assert (await client.get("/super-admin/apartments", headers=admin)).status_code == 403
    assert (await client.get("/super-admin/apartments", headers=sup)).status_code == 200


async def test_create_apartment_returns_admin_credentials_and_delete_needs_code(client, world):
    sup = await world.headers("super")
    res = await client.post("/super-admin/apartments", headers=sup, json={
        "name": "New Apt", "code": "newapt", "address": "z", "contact_email": "n@n.co",
        "contact_phone": "3", "admin_email": "boss@n.co", "admin_name": "Boss"})
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["apartment"]["code"] == "NEWAPT"
    login = await client.post("/auth/login", json={"email": "boss@n.co", "password": body["temporary_password"]})
    assert login.json()["must_change_password"] is True

    apt_id = body["apartment"]["id"]
    res = await client.request("DELETE", f"/super-admin/apartments/{apt_id}", headers=sup, json={"confirm_code": "WRONG"})
    assert res.status_code == 400
    res = await client.request("DELETE", f"/super-admin/apartments/{apt_id}", headers=sup, json={"confirm_code": "newapt"})
    assert res.status_code == 200


async def test_audit_log_records_user_management(client, world):
    admin = await world.headers("admin")
    await client.post("/users", headers=admin, json={"email": "q@a.co", "full_name": "Q", "role": "viewer"})
    logs = (await client.get("/audit-logs", headers=admin)).json()
    actions = {l["action"] for l in logs}
    assert {"CREATE_USER", "LOGIN"} <= actions
