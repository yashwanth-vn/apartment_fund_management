from datetime import date

PAY = {"amount": "1500.00", "utr": "412345678901", "payment_date": date.today().isoformat()}


async def _enable_upi(client, world):
    admin = await world.headers("admin")
    res = await client.put("/apartments/my-apartment/upi", headers=admin,
                           json={"upi_id": "society@okhdfcbank", "upi_payee_name": "Apt A Society"})
    assert res.status_code == 200, res.text
    assert res.json()["upi_id"] == "society@okhdfcbank"
    return admin


async def test_upi_settings_rules(client, world):
    owner = await world.headers("owner1")
    treasurer = await world.headers("treasurer")
    body = {"upi_id": "x@ybl"}
    assert (await client.put("/apartments/my-apartment/upi", headers=owner, json=body)).status_code == 403
    assert (await client.put("/apartments/my-apartment/upi", headers=treasurer, json=body)).status_code == 403

    admin = await world.headers("admin")
    assert (await client.put("/apartments/my-apartment/upi", headers=admin, json={"upi_id": "not a upi"})).status_code == 422
    await _enable_upi(client, world)
    # Owners can read it, to pay.
    assert (await client.get("/apartments/my-apartment", headers=owner)).json()["upi_id"] == "society@okhdfcbank"
    # null turns it off
    off = await client.put("/apartments/my-apartment/upi", headers=admin, json={"upi_id": None})
    assert off.json()["upi_id"] is None and off.json()["upi_payee_name"] is None


async def test_owner_cannot_pay_before_upi_is_set(client, world):
    owner = await world.headers("owner1")
    res = await client.post("/payments", headers=owner, json=PAY)
    assert res.status_code == 400


async def test_payment_approve_credits_ledger(client, world):
    admin = await _enable_upi(client, world)
    owner = await world.headers("owner1")

    res = await client.post("/payments", headers=owner, json={**PAY, "utr": " 4123 4567 8901 "})
    assert res.status_code == 201, res.text
    p = res.json()
    assert p["status"] == "pending" and p["utr"] == "412345678901" and p["house_number"] == "101"

    # Pending money is not in the balance yet.
    house = (await client.get("/houses", headers=owner)).json()[0]
    assert house["balance"] == 0

    # Same UTR twice is refused.
    assert (await client.post("/payments", headers=owner, json=PAY)).status_code == 400

    # Staff see it; owners only see their own house.
    pending = (await client.get("/payments?status_filter=pending", headers=admin)).json()
    assert [x["id"] for x in pending] == [p["id"]]
    owner2 = await world.headers("owner2")
    assert (await client.get("/payments", headers=owner2)).json() == []

    # Owners and viewers cannot approve.
    assert (await client.post(f"/payments/{p['id']}/approve", headers=owner)).status_code == 403
    viewer = await world.headers("viewer")
    assert (await client.post(f"/payments/{p['id']}/approve", headers=viewer)).status_code == 403

    treasurer = await world.headers("treasurer")
    ok = await client.post(f"/payments/{p['id']}/approve", headers=treasurer)
    assert ok.status_code == 200, ok.text
    assert ok.json()["status"] == "approved" and ok.json()["contribution_id"]
    assert (await client.post(f"/payments/{p['id']}/approve", headers=admin)).status_code == 400

    house = (await client.get("/houses", headers=owner)).json()[0]
    assert house["balance"] == 1500
    contribs = (await client.get("/contributions", headers=owner)).json()
    assert contribs[0]["payment_mode"] == "upi" and contribs[0]["reference_number"] == "412345678901"


async def test_payment_reject_and_isolation(client, world):
    admin = await _enable_upi(client, world)
    owner = await world.headers("owner1")
    p = (await client.post("/payments", headers=owner, json=PAY)).json()

    # Another apartment's admin cannot touch it.
    other = await world.headers("admin_b")
    assert (await client.post(f"/payments/{p['id']}/reject", headers=other, json={"reason": "x"})).status_code == 404
    assert (await client.get("/payments", headers=other)).json() == []

    res = await client.post(f"/payments/{p['id']}/reject", headers=admin, json={"reason": "Not received"})
    assert res.json()["status"] == "rejected" and res.json()["rejection_reason"] == "Not received"
    house = (await client.get("/houses", headers=owner)).json()[0]
    assert house["balance"] == 0


async def test_payment_validation(client, world):
    await _enable_upi(client, world)
    owner = await world.headers("owner1")
    for bad in ({"amount": "0"}, {"amount": "-5"}, {"utr": "12"}, {"utr": "abc$%^def"},
                {"payment_date": "2099-01-01"}):
        assert (await client.post("/payments", headers=owner, json={**PAY, **bad})).status_code == 422, bad
    # Staff do not submit payments; they record contributions directly.
    admin = await world.headers("admin")
    assert (await client.post("/payments", headers=admin, json=PAY)).status_code == 403
