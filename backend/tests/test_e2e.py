import json

import pytest

from fastapi.testclient import TestClient
from app.main import app
from scripts.seed import run as seed

c = TestClient(app)


@pytest.fixture(scope="module", autouse=True)
def _seed():
    seed()


def H(email="demo@supplymate.id", pw="demo12345"):
    t = c.post("/api/auth/login", json={"email": email, "password": pw}).json()["access_token"]
    return {"Authorization": f"Bearer {t}"}


def chat(msg, sid=None):
    r = c.post("/api/agent/chat", json={"message": msg, "session_id": sid}, headers=H())
    assert r.status_code == 200
    return [json.loads(l) for l in r.text.splitlines() if l.strip()]


def prod(sku):
    return next(p for p in c.get("/api/inventory", headers=H()).json()["items"] if p["sku"] == sku)


def test_inventory_crud_and_rules():
    h = H()
    body = dict(sku="TEST-1", name="Produk Uji", category="Uji", unit="pcs", purchase_price=1000, selling_price=2000, minimum_stock=5, quantity=10)
    p = c.post("/api/inventory", json=body, headers=h).json()
    assert p["quantity"] == 10 and p["status"] == "In Stock"
    assert c.post("/api/inventory", json=body, headers=h).status_code == 409  # SKU ganda
    assert c.post("/api/inventory", json={**body, "sku": "bad sku!"}, headers=h).status_code == 422
    assert c.post(f"/api/inventory/{p['id']}/adjust", json={"delta": -50, "reason": "uji minus"}, headers=h).status_code == 409
    assert c.post(f"/api/inventory/{p['id']}/adjust", json={"delta": -6, "reason": "uji kurangi"}, headers=h).json()["status"] == "Low Stock"
    d = c.get(f"/api/inventory/{p['id']}", headers=h).json()
    assert [m["quantity"] for m in d["movements"]][:2] == [-6, 10]
    assert c.put(f"/api/inventory/{p['id']}", json={**body, "name": "Diubah"}, headers=h).json()["name"] == "Diubah"
    assert c.delete(f"/api/inventory/{prod('KOP-ARB')['id']}", headers=h).status_code == 409  # dipakai pesanan
    assert c.delete(f"/api/inventory/{p['id']}", headers=h).status_code == 200
    assert c.get(f"/api/inventory/{p['id']}", headers=h).status_code == 404
    assert c.get("/api/inventory?status=Low Stock&sort=quantity", headers=h).json()["summary"]["low_stock"] == 3


def test_orders_stock_rules_and_flow():
    h = H()
    gula = prod("GUL-ARN")
    o = c.post("/api/orders", json={"customer_name": "Pelanggan Uji", "items": [{"product_id": gula["id"], "quantity": 3}]}, headers=h).json()
    assert o["status"] == "New" and o["total_amount"] == 3 * 40000
    assert c.put(f"/api/orders/{o['id']}", json={"status": "Shipped"}, headers=h).status_code == 409  # lompat status
    for s in ["Processing", "Packaging", "Ready to Ship"]:
        assert c.put(f"/api/orders/{o['id']}", json={"status": s}, headers=h).status_code == 200
    assert c.get(f"/api/orders/{o['id']}", headers=h).json()["shipment"]["status"] == "Ready"  # shipment otomatis
    before = prod("GUL-ARN")["quantity"]
    r = c.put(f"/api/orders/{o['id']}", json={"status": "Shipped"}, headers=h).json()
    assert prod("GUL-ARN")["quantity"] == before - 3 and r["shipment"]["status"] == "In Transit"
    assert c.put(f"/api/orders/{o['id']}", json={"status": "Cancelled"}, headers=h).status_code == 409
    # stok kurang -> tidak boleh dikirim
    kop = prod("KOP-ARB")
    o2 = c.post("/api/orders", json={"customer_name": "Uji Kurang", "items": [{"product_id": kop["id"], "quantity": 999}]}, headers=h).json()
    assert o2["stock_short"] is True and o2["at_risk"] is True
    for s in ["Processing", "Packaging", "Ready to Ship"]:
        c.put(f"/api/orders/{o2['id']}", json={"status": s}, headers=h)
    assert c.put(f"/api/orders/{o2['id']}", json={"status": "Shipped"}, headers=h).status_code == 409
    assert prod("KOP-ARB")["quantity"] == kop["quantity"]  # tidak berubah saat gagal
    c.put(f"/api/orders/{o2['id']}", json={"status": "Cancelled"}, headers=h)
    # pengiriman Delivered menyelesaikan pesanan
    sid = c.get(f"/api/orders/{o['id']}", headers=h).json()["shipment"]["id"]
    assert c.put(f"/api/shipments/{sid}", json={"status": "Delivered"}, headers=h).status_code == 200
    assert c.get(f"/api/orders/{o['id']}", headers=h).json()["status"] == "Completed"


def test_procurement_manual_flow_and_receive_once():
    h = H()
    sup = next(s for s in c.get("/api/suppliers", headers=h).json() if s["name"].startswith("Supplier Kemasan"))
    tut = prod("TUT-CUP")
    p = c.post("/api/procurements", json={"supplier_id": sup["id"], "items": [{"product_id": tut["id"], "quantity": 100}]}, headers=h).json()
    assert p["status"] == "Draft" and p["total_cost"] == 100 * 140  # harga dari data supplier
    assert c.post(f"/api/procurements/{p['id']}/approve", headers=h).status_code == 409  # belum diajukan
    for step, st in [("submit", "Pending Approval"), ("approve", "Approved"), ("order", "Ordered")]:
        assert c.post(f"/api/procurements/{p['id']}/{step}", headers=h).json()["status"] == st
    assert c.post(f"/api/procurements/{p['id']}/receive", headers=h).json()["status"] == "Received"
    assert prod("TUT-CUP")["quantity"] == tut["quantity"] + 100
    assert c.post(f"/api/procurements/{p['id']}/receive", headers=h).status_code == 409  # tidak bisa dua kali


def test_agent_full_flow_approval_execution_verification():
    h = H()
    ev = chat("Analisis kondisi supply chain bisnis saya minggu ini. Periksa stok, pesanan yang belum dipenuhi, dan supplier. Buatkan rencana tindakan.")
    types = [e["type"] for e in ev]
    assert types[0] == "session" and types[-1] == "done" and ev[0]["mode"] == "demo"
    steps = [e["key"] for e in ev if e["type"] == "step" and e["status"] == "running"]
    assert steps == ["understanding", "tool_selection", "retrieval", "analysis", "planning", "approval"]
    tools = [e["name"] for e in ev if e["type"] == "tool" and e["status"] == "success"]
    assert "get_inventory" in tools and "create_supply_chain_action_plan" in tools and tools.count("create_purchase_order") == 2
    assert "get_distribution_status" not in tools  # tidak memanggil semua tools
    msg = next(e for e in ev if e["type"] == "message")
    assert "Demo Mode" in msg["text"] and "**Fakta" in msg["text"] and "**Rekomendasi" in msg["text"] and "Kopi Arabika" in msg["text"]
    ids = msg["meta"]["approvals"]; sid = ev[0]["session_id"]
    assert len(ids) == 2
    aps = {a["id"]: a for a in c.get("/api/approvals?status=pending", headers=h).json()["items"]}
    assert set(ids) <= set(aps)
    kop = next(a for a in aps.values() if any(i["product_name"] == "Kopi Arabika" for i in a["payload"]["items"]))
    assert kop["payload"]["supplier_name"].startswith("Supplier Minuman")  # tercepat karena pesanan kekurangan stok kopi
    assert kop["payload"]["items"][0]["quantity"] == 32
    # procurement AI = Pending Approval, tidak bisa dilewati lewat jalur manual
    pid = kop["payload"]["procurement_id"]
    assert c.get(f"/api/procurements/{pid}", headers=h).json()["status"] == "Pending Approval"
    assert c.post(f"/api/procurements/{pid}/approve", headers=h).status_code == 409
    # chat ulang tidak menggandakan pengajuan
    ev2 = chat("Analisis kondisi supply chain bisnis saya minggu ini", sid)
    assert len([e for e in ev2 if e["type"] == "tool" and e["name"] == "create_purchase_order" and e["status"] == "success"]) == 0
    assert len(c.get("/api/approvals?status=pending", headers=h).json()["items"]) == 2
    # staf tidak boleh approve
    c.post("/api/settings/team", json={"name": "Staf Uji", "email": "staf@x.id", "password": "rahasia123", "role": "staff"}, headers=h)
    hs = H("staf@x.id", "rahasia123")
    assert c.post(f"/api/approvals/{kop['id']}/approve", headers=hs).status_code == 403
    assert c.get("/api/approvals", headers=hs).json()["can_approve"] is False
    # edit & approve
    e = c.put(f"/api/approvals/{kop['id']}/edit", json={"items": [{"product_id": kop["payload"]["items"][0]["product_id"], "quantity": 40}]}, headers=h).json()
    assert e["payload"]["items"][0]["quantity"] == 40 and e["payload"]["estimated_cost"] == 40 * 125000
    r = c.post(f"/api/approvals/{kop['id']}/approve", headers=h).json()
    assert r["status"] == "executed" and r["approved_by"] == "Pemilik Demo" and r["execution_result"]["verification"]["verified"] is True
    done = c.get(f"/api/procurements/{pid}", headers=h).json()
    assert done["status"] == "Ordered" and done["items"][0]["quantity"] == 40 and done["total_cost"] == 40 * 125000
    assert c.post(f"/api/approvals/{kop['id']}/approve", headers=h).status_code == 409  # tidak bisa dijalankan ulang
    assert c.post(f"/api/approvals/{kop['id']}/reject", headers=h).status_code == 409
    # tolak
    other = next(i for i in ids if i != kop["id"])
    rj = c.post(f"/api/approvals/{other}/reject", json={"reason": "uji"}, headers=h).json()
    assert rj["status"] == "rejected"
    assert c.get(f"/api/procurements/{aps[other]['payload']['procurement_id']}", headers=h).json()["status"] == "Rejected"
    assert c.post(f"/api/approvals/{other}/approve", headers=h).status_code == 409  # ditolak tidak bisa dieksekusi
    # jejak audit
    d = c.get(f"/api/agent/sessions/{sid}", headers=h).json()
    names = [l["tool_name"] for l in d["logs"]]
    for n in ("get_inventory", "create_purchase_order", "approve_action", "execute_approved_action", "verify_execution", "edit_action", "reject_action"):
        assert n in names, n
    assert c.get("/api/agent/status", headers=h).json()["mode"] == "demo"


def test_other_intents_and_help():
    ev = chat("Bandingkan supplier untuk saya")
    assert not any(e.get("name") == "create_purchase_order" for e in ev)
    assert any(e["type"] == "tool" and e["name"] == "compare_suppliers" for e in ev)
    msg = next(e for e in ev if e["type"] == "message")["text"]
    assert "tercepat" in msg or "data" in msg
    ev = chat("halo apa kabar")
    assert not any(e["type"] == "tool" for e in ev) and "Supply Chain Orchestrator" in next(e for e in ev if e["type"] == "message")["text"]


def test_tenant_isolation_everywhere():
    c.post("/api/auth/register", json=dict(name="Rina", email="rina@x.id", password="rahasia123", business_name="Toko Rina"))
    hr = H("rina@x.id", "rahasia123")
    hd = H()
    some_prod = c.get("/api/inventory", headers=hd).json()["items"][0]["id"]
    some_order = c.get("/api/orders", headers=hd).json()["items"][0]["id"]
    some_sup = c.get("/api/suppliers", headers=hd).json()[0]["id"]
    some_proc = c.get("/api/procurements", headers=hd).json()["items"][0]["id"]
    some_ap = c.get("/api/approvals", headers=hd).json()["items"][0]["id"]
    for url in [f"/api/inventory/{some_prod}", f"/api/orders/{some_order}", f"/api/suppliers/{some_sup}", f"/api/procurements/{some_proc}"]:
        assert c.get(url, headers=hr).status_code == 404, url
    assert c.post(f"/api/approvals/{some_ap}/approve", headers=hr).status_code == 404
    assert c.put(f"/api/orders/{some_order}", json={"status": "Cancelled"}, headers=hr).status_code == 404
    assert c.get("/api/inventory", headers=hr).json()["items"] == [] and c.get("/api/approvals", headers=hr).json()["items"] == []
    assert c.post("/api/orders", json={"customer_name": "X Y", "items": [{"product_id": some_prod, "quantity": 1}]}, headers=hr).status_code == 404


def test_reports_and_csv():
    h = H()
    for k in ["inventory", "sales", "procurement", "fulfillment", "distribution", "ai_activity"]:
        r = c.get(f"/api/reports/{k}", headers=h)
        assert r.status_code == 200 and r.json()["columns"], k
        assert c.get(f"/api/reports/{k}/csv", headers=h).headers["content-type"].startswith("text/csv")
    assert len(c.get("/api/reports/inventory?category=Kemasan", headers=h).json()["rows"]) == 2
    assert c.get("/api/reports/inventory", headers={}).status_code == 401
    assert c.get("/api/reports/bukan", headers=h).status_code == 404


def test_fresh_account_empty_states():
    """Akun baru tanpa data demo: dashboard, tracking, laporan, dan AI tidak error & tidak bocor data lain."""
    c.post("/api/auth/register", json=dict(name="Budi", email="budi@kosong.id", password="rahasia123", business_name="Warung Budi"))
    hb = H("budi@kosong.id", "rahasia123")

    summary = c.get("/api/dashboard/summary", headers=hb).json()
    assert summary["total_products"] == 0 and summary["supplier_count"] == 0 and summary["fulfillment_rate"] is None
    assert c.get("/api/shipments/tracking", headers=hb).json()["shipments"] == []

    for k in ["inventory", "sales", "procurement", "fulfillment", "distribution", "ai_activity"]:
        rep = c.get(f"/api/reports/{k}", headers=hb)
        assert rep.status_code == 200 and rep.json()["rows"] == [] and rep.json()["chart"]["data"] == [], k
        assert c.get(f"/api/reports/{k}/csv", headers=hb).status_code == 200

    r = c.post("/api/agent/chat", json={"message": "Analisis kondisi supply chain bisnis saya minggu ini"}, headers=hb)
    assert r.status_code == 200
    evs = [json.loads(l) for l in r.text.splitlines() if l.strip()]
    msg = next(e for e in evs if e["type"] == "message")
    assert msg["meta"]["approvals"] == [] and "Belum" in msg["text"] or "0" in msg["text"]


def test_full_8_step_integration_on_fresh_business():
    """Skenario integrasi utama 8 langkah dari akun baru hingga pengiriman selesai."""
    c.post("/api/auth/register", json=dict(name="Siti", email="siti@integrasi.id", password="rahasia123", business_name="Kopi Siti"))
    hs = H("siti@integrasi.id", "rahasia123")

    # 1. Tambah produk & supplier
    p = c.post("/api/inventory", json=dict(
        sku="SITI-KOP", name="Biji Kopi Siti", category="Bahan Baku", unit="kg",
        purchase_price=90000, selling_price=140000, minimum_stock=10, quantity=2,
    ), headers=hs).json()
    sup = c.post("/api/suppliers", json={
        "name": "Supplier Nusantara", "contact_person": "Andi", "phone": "08123456789",
        "offers": [{"product_id": p["id"], "price": 90000, "lead_time_days": 2, "availability": "Tersedia"}],
    }, headers=hs).json()
    assert sup["offers"][0]["product_id"] == p["id"]

    # 2. Buat pesanan pelanggan (melebihi stok saat ini)
    order = c.post("/api/orders", json={"customer_name": "Kafe Pagi", "items": [{"product_id": p["id"], "quantity": 5}]}, headers=hs).json()
    assert order["stock_short"] is True

    # 3 & 4. Jalankan analisis AI -> AI membuat draft PO (Pending Approval)
    r = c.post("/api/agent/chat", json={"message": "Analisis kondisi supply chain bisnis saya dan buat rencana tindakan"}, headers=hs)
    assert r.status_code == 200
    evs = [json.loads(l) for l in r.text.splitlines() if l.strip()]
    ap_ids = next(e for e in evs if e["type"] == "message")["meta"]["approvals"]
    assert len(ap_ids) == 1

    # 5. Owner menyetujui Purchase Order
    approved = c.post(f"/api/approvals/{ap_ids[0]}/approve", headers=hs).json()
    assert approved["status"] == "executed"
    proc_id = approved["payload"]["procurement_id"]

    # 6. Barang diterima & stok bertambah
    rec = c.post(f"/api/procurements/{proc_id}/receive", headers=hs).json()
    assert rec["status"] == "Received"
    prod_after_rec = c.get(f"/api/inventory/{p['id']}", headers=hs).json()
    assert prod_after_rec["quantity"] > 2

    # 7. Pesanan diproses dan dikirim
    for st in ["Processing", "Packaging", "Ready to Ship", "Shipped"]:
        res = c.put(f"/api/orders/{order['id']}", json={"status": st}, headers=hs)
        assert res.status_code == 200, st
    ship_id = c.get(f"/api/orders/{order['id']}", headers=hs).json()["shipment"]["id"]

    # 8. Status pengiriman diperbarui sampai diterima pelanggan
    done_ship = c.put(f"/api/shipments/{ship_id}", json={"status": "Delivered"}, headers=hs).json()
    assert done_ship["status"] == "Delivered"
    assert c.get(f"/api/orders/{order['id']}", headers=hs).json()["status"] == "Completed"


def test_minimum_stock_approval_lifecycle():
    """Aksi AI kedua (update_minimum_stock): propose -> staff 403 -> edit -> approve -> execute -> verify."""
    from app.agent_tools import propose_minimum_stock_update
    from app.database import SessionLocal

    h = H()
    bid = c.get("/api/auth/me", headers=h).json()["business"]["id"]
    kop = prod("KOP-ARB")
    db = SessionLocal()
    try:
        out = propose_minimum_stock_update(db, bid, {
            "product_id": kop["id"],
            "recommended_minimum": 30,
            "reasoning": "Permintaan kopi meningkat.",
        }, {})
    finally:
        db.close()

    aid = out["approval_id"]
    # Staff tidak boleh approve
    hs = H("staf@x.id", "rahasia123")
    assert c.post(f"/api/approvals/{aid}/approve", headers=hs).status_code == 403

    # Owner edit minimum lalu approve
    ed = c.put(f"/api/approvals/{aid}/edit", json={"recommended_minimum": 35}, headers=h).json()
    assert ed["payload"]["recommended_minimum"] == 35
    res = c.post(f"/api/approvals/{aid}/approve", headers=h).json()
    assert res["status"] == "executed" and res["execution_result"]["verification"]["verified"] is True
    assert prod("KOP-ARB")["minimum_stock"] == 35
    assert c.post(f"/api/approvals/{aid}/approve", headers=h).status_code == 409
