PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32


async def test_upload_receipt(client, world):
    admin = await world.headers("admin")
    res = await client.post("/uploads", headers=admin, files={"file": ("r.png", PNG, "image/png")})
    assert res.status_code == 201, res.text
    url = res.json()["url"]
    assert url.startswith(f"/uploads/apt{world.ids['apt_a']}/") and url.endswith(".png")

    bad = await client.post("/uploads", headers=admin, files={"file": ("r.exe", b"MZ...", "application/octet-stream")})
    assert bad.status_code == 400
    fake = await client.post("/uploads", headers=admin, files={"file": ("r.pdf", b"not a pdf", "application/pdf")})
    assert fake.status_code == 400

    viewer = await world.headers("viewer")
    assert (await client.post("/uploads", headers=viewer, files={"file": ("r.png", PNG, "image/png")})).status_code == 403


async def test_house_crud_rules(client, world):
    admin = await world.headers("admin")
    res = await client.post("/houses", headers=admin, json={"house_number": "101"})
    assert res.status_code == 400  # duplicate number

    res = await client.post("/houses", headers=admin, json={
        "house_number": "201", "owner_name": "Neha", "owner_email": "neha@a.co"})
    assert res.status_code == 201
    assert res.json()["temporary_password"]
    new_id = res.json()["id"]

    # owner already assigned elsewhere
    res = await client.patch(f"/houses/{world.ids['h103']}", headers=admin, json={"owner_id": world.ids["user_owner1"]})
    assert res.status_code == 400
    # unassign
    res = await client.patch(f"/houses/{new_id}", headers=admin, json={"owner_id": 0})
    assert res.json()["owner_id"] is None

    assert (await client.delete(f"/houses/{new_id}", headers=admin)).status_code == 200

    await client.post("/contributions", headers=admin, json={
        "house_id": world.ids["h101"], "amount": 1, "payment_mode": "cash", "payment_date": "2026-01-01"})
    assert (await client.delete(f"/houses/{world.ids['h101']}", headers=admin)).status_code == 400


async def test_category_rules(client, world):
    admin = await world.headers("admin")
    assert (await client.post("/categories", headers=admin, json={"name": "water"})).status_code == 400
    cat = (await client.post("/categories", headers=admin, json={"name": "Lift"})).json()
    assert (await client.patch(f"/categories/{cat['id']}", headers=admin, json={"name": "Elevator"})).json()["name"] == "Elevator"
    assert (await client.delete(f"/categories/{cat['id']}", headers=admin)).status_code == 200

    await client.post("/expenses", headers=admin, json={
        "category_id": world.ids["cat_a"], "description": "x", "amount": 1, "paid_to": "y",
        "expense_date": "2026-01-01"})
    assert (await client.delete(f"/categories/{world.ids['cat_a']}", headers=admin)).status_code == 400


async def test_owner_create_links_existing_house(client, world):
    admin = await world.headers("admin")
    res = await client.post("/owners", headers=admin, json={
        "email": "o3@a.co", "full_name": "Owner Three", "house_number": "103"})
    assert res.status_code == 201, res.text
    assert res.json()["house_id"] == world.ids["h103"]
    res = await client.post("/owners", headers=admin, json={
        "email": "o4@a.co", "full_name": "Owner Four", "house_number": "101"})
    assert res.status_code == 400  # already owned


async def test_notices(client, world):
    admin = await world.headers("admin")
    n = (await client.post("/notices", headers=admin, json={"title": "Water cut", "content": "Sunday"})).json()
    owner = await world.headers("owner1")
    assert len((await client.get("/notices", headers=owner)).json()) == 1
    assert (await client.patch(f"/notices/{n['id']}", headers=owner, json={"title": "x"})).status_code == 403
    assert (await client.delete(f"/notices/{n['id']}", headers=admin)).status_code == 200
