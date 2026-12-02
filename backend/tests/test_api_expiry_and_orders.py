"""Expiry dates (batches, first-expiry-first-out, alerts, write-offs) and sending orders (PDF, supplier phone).

Test data (conftest.py): product 1 FOODS_1_001 has 10 on hand and supplier 1.
"""

from __future__ import annotations

from datetime import date, timedelta

from sqlalchemy import func, select

from app.models import StockBatch
from app.services import demo_shop
from tests.conftest import login

TODAY = date.today()


def received_order(client, quantity, expiry):
    po = client.post("/api/v1/purchase-orders", json={"supplier_id": 1, "lines": [{"product_id": 1, "quantity": quantity}]}).json()
    assert client.post(f"/api/v1/purchase-orders/{po['id']}/submit").status_code == 200
    line = po["lines"][0]
    return client.post(f"/api/v1/purchase-orders/{po['id']}/receive",
                       json={"lines": [{"item_id": line["id"], "quantity": quantity, "expiry_date": str(expiry)}]})


def sell(client, units):
    return client.post("/api/v1/sales", json={"sales_date": str(TODAY), "items": [{"product_id": 1, "units": units}]})


def test_received_stock_keeps_its_expiry_date_and_sales_use_the_earliest_first(client):
    client.patch("/api/v1/products/1", json={"tracks_expiry": True})
    assert client.get("/api/v1/products/1").json()["tracks_expiry"] is True
    assert received_order(client, 6, TODAY + timedelta(days=30)).status_code == 200
    received = received_order(client, 4, TODAY + timedelta(days=3))
    assert received.status_code == 200 and received.json()["lines"][0]["tracks_expiry"] is True

    soon = client.get("/api/v1/inventory/expiry", params={"within_days": 7}).json()
    assert [(b["sku"], b["quantity_remaining"], b["days_left"]) for b in soon] == [("FOODS_1_001", 4, 3)]
    assert len(client.get("/api/v1/inventory/expiry", params={"within_days": 60}).json()) == 2

    assert sell(client, 5).status_code == 201                         # 4 from the batch expiring first, then 1
    left = {b["days_left"]: b["quantity_remaining"] for b in client.get("/api/v1/inventory/expiry", params={"within_days": 60}).json()}
    assert left == {30: 5}


def test_expired_stock_can_be_written_off_and_is_logged(client, api):
    with api.app.state.make_session() as s:
        s.add(StockBatch(product_id=1, expiry_date=TODAY - timedelta(days=1), quantity_received=3, quantity_remaining=3))
        s.commit()
    batch = client.get("/api/v1/inventory/expiry").json()[0]
    assert batch["days_left"] == -1
    viewer = login(api, "viewer")
    assert api.post(f"/api/v1/inventory/expiry/{batch['batch_id']}/write-off", headers=viewer).status_code == 403

    txn = client.post(f"/api/v1/inventory/expiry/{batch['batch_id']}/write-off")
    assert txn.status_code == 201, txn.text
    assert txn.json()["quantity"] == -3 and "Expired" in txn.json()["reason"]
    assert client.get("/api/v1/inventory/1").json()["on_hand"] == 7
    assert client.get("/api/v1/inventory/expiry").json() == []
    assert client.post(f"/api/v1/inventory/expiry/{batch['batch_id']}/write-off").status_code == 409


def test_a_delivery_with_a_past_expiry_date_is_refused(client):
    response = received_order(client, 2, TODAY - timedelta(days=2))
    assert response.status_code == 400 and "already passed" in response.json()["detail"]
    assert client.get("/api/v1/inventory/1").json()["on_hand"] == 10                # nothing was received


def test_orders_download_as_a_pdf_for_the_supplier(client):
    client.patch("/api/v1/suppliers/1", json={"phone": "9841234567"})
    po = client.post("/api/v1/purchase-orders", json={"supplier_id": 1, "lines": [{"product_id": 1, "quantity": 12}]}).json()
    pdf = client.get(f"/api/v1/purchase-orders/{po['id']}/pdf")
    assert pdf.status_code == 200 and pdf.headers["content-type"] == "application/pdf"
    assert pdf.content.startswith(b"%PDF") and po["po_number"] in pdf.headers["content-disposition"]


def test_suppliers_have_a_phone_for_whatsapp(client):
    assert client.patch("/api/v1/suppliers/1", json={"phone": "+977 984-1234567"}).json()["phone"] == "+977 984-1234567"
    assert client.patch("/api/v1/suppliers/1", json={"phone": "call me"}).status_code == 422


def test_demo_shops_get_expiry_batches_for_perishables(db):
    data = demo_shop.generate(date(2026, 10, 31), days=120)
    demo_shop.load(db, data)
    db.commit()
    assert db.scalar(select(func.count()).select_from(StockBatch)) > 0
    assert demo_shop.add_expiry_batches(db) == 0                                        # only once
