from fastapi.testclient import TestClient
from app.main import app
from scripts.seed import run as seed

c = TestClient(app)


def _login(email, pw):
    t = c.post("/api/auth/login", json={"email": email, "password": pw}).json()["access_token"]
    return {"Authorization": f"Bearer {t}"}


def test_endpoints_require_auth():
    assert c.get("/api/dashboard/summary").status_code == 401
    assert c.get("/api/shipments/tracking").status_code == 401


def test_summary_demo_data_and_tenant_isolation():
    seed(); seed()  # idempoten: dua kali tidak menggandakan data
    h = _login("demo@supplymate.id", "demo12345")
    d = c.get("/api/dashboard/summary", headers=h).json()
    assert d["total_products"] == 7 and d["business_is_demo"] is True
    assert d["low_stock_count"] == 3 and d["out_of_stock_count"] == 0 and d["overstock_count"] == 1
    assert d["supplier_count"] == 3 and d["pending_orders"] == 4  # New, Processing x2, Ready to Ship
    assert d["health_score"] == 43
    assert len(d["at_risk_orders"]) == 1 and "Kopi Arabika" in d["at_risk_orders"][0]["reasons"][0]
    assert d["shipments_total"] == 7 and d["shipments_delayed"] == 1 and d["shipments_delivered"] == 2
    assert d["fulfillment_rate"] == 22 and d["delivery_performance"] == 67
    assert d["pending_procurement"] == 1 and len(d["incoming_supplies"]) == 2
    assert any("Kopi Arabika" in i["text"] and "tercepat" in i["text"] for i in d["insights"])
    c.post("/api/auth/register", json=dict(name="Sari", email="sari@x.id", password="rahasia123", business_name="Toko Sari"))
    e = c.get("/api/dashboard/summary", headers=_login("sari@x.id", "rahasia123")).json()
    assert e["total_products"] == 0 and e["health_score"] is None and e["at_risk_orders"] == []
    assert c.get("/api/shipments/tracking", headers=_login("sari@x.id", "rahasia123")).json()["shipments"] == []


def test_tracking_is_labeled_demo_and_deterministic():
    h = _login("demo@supplymate.id", "demo12345")
    a = c.get("/api/shipments/tracking", headers=h).json()
    b = c.get("/api/shipments/tracking", headers=h).json()
    assert a == b and a["tracking_mode"] == "demo" and "bukan koordinat GPS" in a["note"]
    by = {s["status"]: s for s in a["shipments"]}
    assert by["Delivered"]["progress"] == 1.0 and by["Preparing"]["progress"] == 0.0
    assert 0.3 <= by["In Transit"]["progress"] <= 0.75 and all(0 <= s["route_key"] <= 2 for s in a["shipments"])
