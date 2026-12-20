from decimal import Decimal

from app.core.money import split_evenly


async def add_expense(client, h, world, amount, desc="Exp"):
    res = await client.post("/expenses", headers=h, json={
        "category_id": world.ids["cat_a"], "description": desc, "amount": amount,
        "paid_to": "Vendor", "expense_date": "2026-01-01"})
    assert res.status_code == 201, res.text
    return res.json()


async def balances(client, h):
    return {x["house_number"]: x["balance"] for x in (await client.get("/houses", headers=h)).json()}


def test_split_evenly_adds_up():
    for total, n in [("100.00", 3), ("0.01", 4), ("999999.99", 7), ("10", 1)]:
        shares = split_evenly(Decimal(total), n)
        assert sum(shares) == Decimal(total)
        assert max(shares) - min(shares) <= Decimal("0.01")


async def test_settlement_splits_exactly(client, world):
    admin = await world.headers("admin")
    await add_expense(client, admin, world, 60)
    await add_expense(client, admin, world, 40)

    preview = (await client.get("/settlements/preview", headers=admin)).json()
    assert preview["total_amount"] == 100.0
    assert preview["active_houses_count"] == 3
    assert preview["per_house_share"] == 33.33
    assert preview["houses_with_extra_cent"] == 1

    res = await client.post("/settlements/confirm", headers=admin)
    assert res.status_code == 201
    b = await balances(client, admin)
    assert sorted(b.values()) == [-33.34, -33.33, -33.33]
    assert round(sum(b.values()), 2) == -100.0

    expenses = (await client.get("/expenses", headers=admin)).json()
    assert {e["status"] for e in expenses} == {"settled"}
    assert (await client.post("/settlements/confirm", headers=admin)).status_code == 400


async def test_reversal_refunds_only_houses_that_were_charged(client, world):
    admin = await world.headers("admin")
    await add_expense(client, admin, world, 100)
    settlement = (await client.post("/settlements/confirm", headers=admin)).json()

    # A house added after the settlement must not receive a refund
    assert (await client.post("/houses", headers=admin, json={"house_number": "104"})).status_code == 201
    # A house deactivated after the settlement must still get its refund
    res = await client.patch(f"/houses/{world.ids['h103']}", headers=admin, json={"status": "inactive"})
    assert res.status_code == 200

    res = await client.post(f"/settlements/{settlement['id']}/reverse", headers=admin)
    assert res.status_code == 200
    assert res.json()["status"] == "reversed"
    assert await balances(client, admin) == {"101": 0.0, "102": 0.0, "103": 0.0, "104": 0.0}
    assert (await client.post(f"/settlements/{settlement['id']}/reverse", headers=admin)).status_code == 400

    expenses = (await client.get("/expenses?status_filter=unsettled", headers=admin)).json()
    assert len(expenses) == 1


async def test_running_balance_and_contribution_reversal(client, world):
    admin = await world.headers("admin")
    pay = lambda amt: client.post("/contributions", headers=admin, json={
        "house_id": world.ids["h101"], "amount": amt, "payment_mode": "cash", "payment_date": "2026-01-01"})
    first = (await pay(100.10)).json()
    await pay(0.20)
    ledger = (await client.get(f"/ledger?house_id={world.ids['h101']}", headers=admin)).json()
    assert ledger[0]["running_balance"] == 100.30  # newest first; no float drift

    res = await client.post(f"/contributions/{first['id']}/reverse", headers=admin, json={"reason": "Bounced cheque"})
    assert res.status_code == 200
    assert res.json()["reversed_at"] is not None
    assert (await balances(client, admin))["101"] == 0.20
    again = await client.post(f"/contributions/{first['id']}/reverse", headers=admin, json={"reason": "x"})
    assert again.status_code == 400

    stats = (await client.get("/reports/dashboard-stats", headers=admin)).json()
    assert stats["total_contributions"] == 0.20


async def test_amount_validation(client, world):
    admin = await world.headers("admin")
    for bad in (0, -5, 10.123, "abc"):
        res = await client.post("/expenses", headers=admin, json={
            "category_id": world.ids["cat_a"], "description": "x", "amount": bad,
            "paid_to": "y", "expense_date": "2026-01-01"})
        assert res.status_code == 422, bad


async def test_expense_edit_delete_only_while_unsettled(client, world):
    admin = await world.headers("admin")
    e1 = await add_expense(client, admin, world, 10)
    res = await client.patch(f"/expenses/{e1['id']}", headers=admin, json={"amount": 12.5, "description": "Fixed"})
    assert res.status_code == 200
    assert res.json()["amount"] == 12.5
    assert (await client.patch(f"/expenses/{e1['id']}", headers=admin, json={"amount": None})).status_code == 400

    await client.post("/settlements/confirm", headers=admin)
    assert (await client.patch(f"/expenses/{e1['id']}", headers=admin, json={"amount": 1})).status_code == 400
    assert (await client.delete(f"/expenses/{e1['id']}", headers=admin)).status_code == 400

    e2 = await add_expense(client, admin, world, 5)
    assert (await client.delete(f"/expenses/{e2['id']}", headers=admin)).status_code == 200
