"""Orkestrasi AI Agent 'Supply Chain Orchestrator'.
Alur: request -> intent -> pilih tools -> ambil data -> analisis -> rencana -> approval (manusia) -> eksekusi -> verifikasi.
Event dikirim sebagai stream NDJSON dan mencerminkan kejadian backend yang sebenarnya (bukan animasi palsu).
Mode LIVE: Gemini function calling (butuh GEMINI_API_KEY). Mode DEMO: perencana berbasis aturan yang memanggil
tools yang SAMA persis; diberi label 'Demo Mode' dan tidak mengaku sebagai model AI."""
import json
import logging
import math
from typing import Iterator

import httpx

from .agent_tools import DECLARATIONS, REGISTRY, ToolError
from .config import settings
from .database import SessionLocal
from .models import AgentLog, AgentMessage, AgentSession, Product, SupplierProduct
from .utils import rp

log = logging.getLogger("supplymate.agent")
STEPS = [("understanding", "Memahami permintaan"), ("tool_selection", "Memilih tools"), ("retrieval", "Mengambil data"),
         ("analysis", "Menganalisis kondisi"), ("planning", "Menyusun rencana tindakan"), ("approval", "Menunggu persetujuan manusia"),
         ("execution", "Mengeksekusi tindakan yang disetujui"), ("verification", "Memverifikasi hasil")]
KEYS = [k for k, _ in STEPS]
KIND_STEP = {"read": "retrieval", "analysis": "analysis", "planning": "planning", "execution": "approval"}
SYSTEM = """Kamu adalah Supply Chain Orchestrator, asisten operasional untuk UMKM Indonesia. Jawab dalam Bahasa Indonesia.
Aturan: (1) Gunakan tools untuk mengambil data; JANGAN mengarang angka, supplier, atau fakta. (2) Pisahkan jelas bagian
'Fakta (dari data)', 'Prediksi', dan 'Rekomendasi'. (3) Sebutkan tools/sumber data yang dipakai. (4) Jika data tidak cukup,
katakan terus terang. (5) Kamu tidak boleh menyetujui atau mengeksekusi tindakan; create_purchase_order hanya membuat
permintaan persetujuan untuk manusia. (6) Jika sebuah tool gagal, jelaskan dan lanjutkan dengan data yang ada."""


def mode() -> str:
    return "live" if settings.gemini_api_key else "demo"


class State:
    def __init__(self, db, bid, session_id):
        self.db, self.bid, self.sid = db, bid, session_id
        self.cur, self.started, self.used, self.out, self.approvals, self.notes = -1, set(), [], {}, [], []

    def enter(self, key):
        idx = KEYS.index(key)
        if idx <= self.cur:
            return
        if self.cur >= 0:
            yield {"type": "step", "key": KEYS[self.cur], "status": "done"}
        self.cur = idx
        self.started.add(key)
        yield {"type": "step", "key": key, "status": "running"}

    def call(self, name, args):
        if name not in REGISTRY:
            return {"error": f"Tool {name} tidak tersedia."}
        kind, fn = REGISTRY[name]
        yield from self.enter(KIND_STEP[kind])
        yield {"type": "tool", "name": name, "kind": kind, "status": "running", "input": args}
        try:
            out, status = fn(self.db, self.bid, args, {"session_id": self.sid}), "success"
        except ToolError as e:
            self.db.rollback(); out, status = {"error": str(e)}, "error"
        except Exception:  # noqa: BLE001 - tool tidak boleh menjatuhkan seluruh agent
            log.exception("tool %s gagal", name); self.db.rollback()
            out, status = {"error": "Terjadi kesalahan internal pada tool ini."}, "error"
        self.db.add(AgentLog(session_id=self.sid, tool_name=name, input_data=args, output_data=json.loads(json.dumps(out, default=str)), execution_status=status))
        self.db.commit()
        self.used.append(name)
        if status == "success":
            self.out[name] = out
            if name in ("create_purchase_order", "propose_minimum_stock_update"):
                self.approvals.append(out["approval_id"])
        yield {"type": "tool", "name": name, "kind": kind, "status": status, "summary": out.get("summary") or out.get("error", "")}
        return out


# ---------------- DEMO MODE ----------------
def classify(msg: str) -> str:
    m = msg.lower()
    has = lambda *k: any(x in m for x in k)  # noqa: E731
    if has("stok minimum", "minimum stok", "batas minimum") and has(
            "evaluasi", "sesuaikan", "penyesuaian", "ubah", "usul", "tinjau", "atur", "naikkan", "turunkan", "rekomendasi"):
        return "minstock"
    if has("analisis", "kondisi", "supply chain", "rencana tindakan", "keterlambatan", "minggu ini", "ringkasan", "evaluasi"):
        return "full"
    if has("restock", "stok", "habis", "kurang", "belanja"):
        return "restock"
    if has("pengadaan", "procurement", "purchase", "po "):
        return "procurement"
    if has("supplier", "pemasok", "harga", "lead time"):
        return "supplier"
    if has("pesanan", "order"):
        return "orders"
    if has("kirim", "pengiriman", "resi", "kurir"):
        return "delivery"
    if has("prediksi", "forecast", "permintaan", "demand"):
        return "forecast"
    return "help"


PLANS = {
    "full": ["get_inventory", "get_pending_orders", "get_suppliers", "get_sales_history", "forecast_demand", "check_stock_allocation",
             "compare_suppliers", "detect_supply_chain_risks", "create_supply_chain_action_plan"],
    "restock": ["get_inventory", "get_procurement_history", "forecast_demand", "create_restock_plan", "create_procurement_plan"],
    "procurement": ["get_procurement_history", "create_procurement_plan"],
    "supplier": ["get_suppliers", "compare_suppliers"],
    "orders": ["get_pending_orders", "get_inventory", "check_stock_allocation", "create_order_fulfillment_plan"],
    "delivery": ["get_distribution_status", "detect_supply_chain_risks"],
    "forecast": ["get_sales_history", "forecast_demand"],
    "minstock": ["get_inventory", "get_sales_history", "forecast_demand"],
}
INTENT_LABEL = {"full": "Analisis menyeluruh supply chain", "restock": "Rekomendasi restock", "procurement": "Perencanaan pengadaan",
                "supplier": "Perbandingan supplier", "orders": "Analisis pemenuhan pesanan", "delivery": "Status & risiko pengiriman",
                "forecast": "Prediksi permintaan", "minstock": "Evaluasi stok minimum", "help": "Bantuan"}
HELP = ("Saya Supply Chain Orchestrator. Saya bisa menganalisis stok, pesanan, supplier, dan pengiriman Anda, memprediksi kebutuhan, "
        "menyusun rencana restock/pengadaan, dan menyiapkan permintaan persetujuan. Coba: \"Analisis kondisi supply chain bisnis saya minggu ini\", "
        "\"Buat rencana restock\", \"Bandingkan supplier\", atau \"Apakah stok cukup untuk pesanan yang belum selesai?\".")


SAFETY_DAYS = 7  # cadangan di luar lead time supplier
DEFAULT_LEAD_DAYS = 7  # dipakai bila produk belum punya data supplier


def min_stock_proposals(st: State) -> list[dict]:
    """Usulan batas minimum = rata-rata penjualan harian x (lead time terlama + cadangan).
    Hanya untuk produk dengan data penjualan cukup dan selisihnya minimal 20%."""
    forecasts = st.out.get("forecast_demand", {}).get("forecasts", [])
    sold = {s["product_id"]: s["total_qty"] for s in st.out.get("get_sales_history", {}).get("sales", [])}
    out = []
    for fc in forecasts:
        p = st.db.get(Product, fc["product_id"])
        if not p or p.id not in sold:
            continue
        leads = [x for (x,) in st.db.query(SupplierProduct.lead_time_days).filter(SupplierProduct.product_id == p.id) if x is not None]
        lead = max(leads) if leads else DEFAULT_LEAD_DAYS
        daily = sold[p.id] / 30
        new = math.ceil(daily * (lead + SAFETY_DAYS))
        if abs(new - p.minimum_stock) < max(1, 0.2 * p.minimum_stock):
            continue
        source = f"lead time {lead} hari" if leads else f"asumsi lead time {lead} hari (belum ada data supplier)"
        out.append({"product_id": p.id, "recommended_minimum": new,
                    "reasoning": f"Rata-rata terjual {daily:.2f} {p.unit}/hari (30 hari, {fc['based_on_orders']} pesanan) x "
                                 f"({source} + cadangan {SAFETY_DAYS} hari) = {new} {p.unit}. Minimum saat ini {p.minimum_stock}."})
    return out


def demo_run(st: State, message: str):
    intent = classify(message)
    yield from st.enter("understanding")
    yield {"type": "intent", "intent": intent, "label": INTENT_LABEL[intent]}
    if intent == "help":
        return HELP, intent
    tools = PLANS[intent]
    yield from st.enter("tool_selection")
    yield {"type": "tools_selected", "tools": tools + (["create_purchase_order"] if intent in ("full", "restock", "procurement") else [])
           + (["propose_minimum_stock_update"] if intent == "minstock" else [])}
    for t in tools:
        args = {"product_ids": [x["product_id"] for x in st.out.get("get_inventory", {}).get("products", []) if x["status"] in ("Low Stock", "Out of Stock")]} if t == "compare_suppliers" else {}
        yield from st.call(t, args)
    if intent == "minstock":
        for prop in min_stock_proposals(st):
            yield from st.call("propose_minimum_stock_update", prop)
    if intent in ("full", "restock", "procurement"):
        pos = (st.out.get("create_supply_chain_action_plan") or st.out.get("create_procurement_plan") or {}).get("purchase_orders", [])
        for po in pos:
            names = ", ".join(i["product"] for i in po["items"])
            yield from st.call("create_purchase_order", {
                "supplier_id": po["supplier_id"], "items": [{"product_id": i["product_id"], "quantity": i["quantity"]} for i in po["items"]],
                "reasoning": " | ".join(f"{i['product']}: {i['reason']}" for i in po["items"]),
                "expected_impact": f"Stok {names} kembali di atas minimum setelah barang diterima (estimasi {rp(po['estimated_cost'])})."})
    return compose(intent, st), intent


def compose(intent: str, st: State) -> str:
    o, L = st.out, []
    inv = o.get("get_inventory", {}).get("products", [])
    low = [p for p in inv if p["status"] in ("Low Stock", "Out of Stock")]
    alloc = [r for r in (o.get("check_stock_allocation") or {}).get("orders", []) if not r["can_fulfill"]]
    risks = (o.get("detect_supply_chain_risks") or {}).get("risks", [])
    L.append(f"**{INTENT_LABEL[intent]} selesai** (Demo Mode: dijalankan perencana berbasis aturan data, bukan model AI).")
    L.append("\n**Fakta (dari data)**")
    if inv:
        L.append(f"- {len(low)} dari {len(inv)} produk di bawah batas minimum" + (": " + ", ".join(f"{p['name']} {p['quantity']}/{p['minimum_stock']} {p['unit']}" for p in low) if low else "."))
    if "check_stock_allocation" in o:
        L.append(f"- {len(alloc)} pesanan tidak bisa dipenuhi dengan stok saat ini" + (":" if alloc else "."))
        for r in alloc:
            L.append(f"  - Pesanan #{r['order_id']} {r['customer']}: " + "; ".join(f"{s['product']} butuh {s['needed']}, tersedia {s['available']} {s['unit']}" for s in r["shortages"]))
    for r in risks:
        if r["type"] in ("Delivery Delay", "Order Overdue"):
            L.append(f"- {r['subject']}: {r['detail']}")
    if "get_distribution_status" in o and intent == "delivery":
        for s in o["get_distribution_status"]["shipments"]:
            L.append(f"- {s['code'] or s['shipment_id']} ({s['customer']}): {s['status']}")
    for c in (o.get("compare_suppliers") or {}).get("comparisons", []):
        if c.get("cheapest"):
            L.append(f"- {c['product']}: termurah {c['cheapest']}, tercepat {c['fastest']}.")
        else:
            L.append(f"- {c['product']}: {c.get('note', 'data supplier terbatas')}")
    if intent == "supplier" and not o.get("compare_suppliers", {}).get("comparisons"):
        L.append("- Tidak ada produk stok rendah untuk dibandingkan saat ini.")
    if "forecast_demand" in o:
        fc = o["forecast_demand"]
        L.append("\n**Prediksi**")
        for x in fc["forecasts"]:
            L.append(f"- {x['product']}: perkiraan {x['forecast_qty']} {x['unit']} dalam {x['horizon_days']} hari ({x['method']}).")
        if fc["insufficient_data"]:
            L.append(f"- Data penjualan belum cukup untuk memprediksi {len(fc['insufficient_data'])} produk (perlu minimal 2 pesanan terkirim dalam 30 hari). Rekomendasi memakai batas minimum stok.")
    recs = []
    for it in (o.get("create_restock_plan") or {}).get("items", []):
        if it.get("supplier"):
            recs.append(f"Restock {it['product']} sebanyak {it['quantity']} {it['unit']} dari {it['supplier']} ({it.get('lead_time_days', '?')} hari, {rp(it['unit_price'])}/{it['unit']}); {it['selection_reason']}.")
        else:
            recs.append(f"Restock {it['product']} {it['quantity']} {it['unit']}, tetapi {it['selection_reason']}. Tambahkan data supplier dulu.")
    if not recs:
        for po in (o.get("create_procurement_plan") or o.get("create_supply_chain_action_plan") or {}).get("purchase_orders", []):
            recs.append(f"Ajukan PO ke {po['supplier']}: " + ", ".join(f"{i['product']} {i['quantity']} {i['unit']}" for i in po["items"]) + f" (est. {rp(po['estimated_cost'])}).")
    for p in (o.get("create_order_fulfillment_plan") or {}).get("priorities", [])[:6]:
        recs.append(f"Pesanan #{p['order_id']} {p['customer']}: {p['action']}.")
    if recs:
        L.append("\n**Rekomendasi**")
        L += [f"{n}. {r}" for n, r in enumerate(recs, 1)]
    created = [(a, st.out.get('create_purchase_order')) for a in st.approvals]
    if st.approvals:
        L.append("\n**Menunggu persetujuan Anda**")
        L.append(f"- {len(st.approvals)} draft Purchase Order sudah masuk Approval Center (status Pending Approval). Tidak ada yang dieksekusi sebelum Anda menyetujui.")
    for n in st.notes:
        L.append(f"- Catatan: {n}")
    L.append("\n**Sumber data**: " + ", ".join(dict.fromkeys(st.used)))
    return "\n".join(L)


# ---------------- LIVE MODE (Gemini) ----------------
def gemini_run(st: State, message: str, history: list[dict]):
    contents = history + [{"role": "user", "parts": [{"text": message}]}]
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{settings.gemini_model}:generateContent"
    first = True
    for _ in range(10):
        r = httpx.post(url, headers={"x-goog-api-key": settings.gemini_api_key, "Content-Type": "application/json"}, timeout=60,
                       json={"systemInstruction": {"parts": [{"text": SYSTEM}]}, "contents": contents, "tools": [{"functionDeclarations": DECLARATIONS}]})
        r.raise_for_status()
        cand = (r.json().get("candidates") or [{}])[0].get("content", {})
        parts = cand.get("parts", [])
        if first:
            first = False
            yield from st.enter("understanding")
        calls = [p["functionCall"] for p in parts if "functionCall" in p]
        if not calls:
            return "".join(p.get("text", "") for p in parts) or "Maaf, model tidak mengembalikan jawaban.", "live"
        yield from st.enter("tool_selection")
        yield {"type": "tools_selected", "tools": [c["name"] for c in calls]}
        contents.append({"role": "model", "parts": parts})
        resp = []
        for c in calls:
            out = yield from st.call(c["name"], dict(c.get("args") or {}))
            resp.append({"functionResponse": {"name": c["name"], "response": {"result": json.loads(json.dumps(out, default=str))}}})
        contents.append({"role": "user", "parts": resp})
    return "Proses dihentikan karena terlalu banyak langkah. Coba perjelas permintaan Anda.", "live"


# ---------------- ENTRY ----------------
def run_chat(business_id: int, user_id: int, message: str, session_id: int | None) -> Iterator[dict]:
    db = SessionLocal()
    try:
        sess = db.get(AgentSession, session_id) if session_id else None
        if sess and (sess.business_id != business_id or sess.user_id != user_id):
            sess = None
        if not sess:
            sess = AgentSession(user_id=user_id, business_id=business_id, session_title=message[:60])
            db.add(sess); db.commit()
        db.add(AgentMessage(session_id=sess.id, role="user", content=message)); db.commit()
        yield {"type": "session", "session_id": sess.id, "mode": mode()}
        st = State(db, business_id, sess.id)
        used_mode = mode()
        try:
            if used_mode == "live":
                hist = [{"role": "user" if m.role == "user" else "model", "parts": [{"text": m.content}]}
                        for m in db.query(AgentMessage).filter(AgentMessage.session_id == sess.id).order_by(AgentMessage.id.desc()).limit(9).all()[::-1][:-1]]
                try:
                    text, _ = yield from gemini_run(st, message, hist)
                except Exception as e:  # noqa: BLE001
                    log.warning("Gemini gagal: %s", type(e).__name__)
                    used_mode = "demo"
                    st = State(db, business_id, sess.id)
                    yield {"type": "notice", "text": "Model AI tidak dapat dihubungi, beralih ke Demo Mode (perencana berbasis aturan)."}
                    text, _ = yield from demo_run(st, message)
            else:
                text, _ = yield from demo_run(st, message)
        except Exception:  # noqa: BLE001
            log.exception("agent error")
            db.rollback()
            text = "Maaf, terjadi kesalahan saat memproses permintaan. Tidak ada tindakan yang dijalankan."
        if st.cur >= 0:
            yield {"type": "step", "key": KEYS[st.cur], "status": "done" if st.approvals == [] or KEYS[st.cur] != "approval" else "waiting"}
        if st.approvals and "approval" not in st.started:
            yield {"type": "step", "key": "approval", "status": "waiting"}
        for k in KEYS[:6]:
            if k not in st.started and not (k == "approval" and st.approvals):
                yield {"type": "step", "key": k, "status": "skipped"}
        meta = {"mode": used_mode, "tools": list(dict.fromkeys(st.used)), "approvals": st.approvals}
        db.add(AgentMessage(session_id=sess.id, role="assistant", content=text, meta=meta)); db.commit()
        yield {"type": "message", "text": text, "meta": meta}
        yield {"type": "done"}
    finally:
        db.close()
