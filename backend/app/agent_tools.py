"""Tools AI Agent. Semua membaca/menulis data aplikasi nyata (per business_id).
Kategori: read | analysis | planning | execution. Tools approve_action / execute_approved_action / verify_execution
SENGAJA tidak diekspos ke model: hanya dipanggil backend setelah manusia menyetujui (lihat services_approvals.py)."""
import math
from collections import Counter, defaultdict
from datetime import timedelta

from sqlalchemy.orm import Session, joinedload

from .models import (ApprovalRequest, InventoryMovement, Order, Procurement, ProcurementItem, Product, Shipment,
                     Supplier, SupplierProduct)
from .stock import stock_status
from .utils import f, fo, rp, utcnow

OPEN_ORDER = ("New", "Processing", "Packaging", "Ready to Ship")
COUNTED_INCOMING = ("Pending Approval", "Approved", "Ordered")
SALES_STATUSES = ("Shipped", "Completed")


class ToolError(Exception):
    """Kesalahan yang aman ditampilkan ke pengguna/agent."""


def _products(db: Session, bid: int):
    return db.query(Product).options(joinedload(Product.inventory)).filter(Product.business_id == bid).order_by(Product.name).all()


def _qty(p: Product) -> int:
    return p.inventory.quantity if p.inventory else 0


def _incoming(db, bid) -> dict:
    out = defaultdict(int)
    q = (db.query(ProcurementItem.product_id, ProcurementItem.quantity).join(Procurement)
         .filter(Procurement.business_id == bid, Procurement.status.in_(COUNTED_INCOMING)))
    for pid, qty in q:
        out[pid] += qty
    return out


def _sales(db, bid, days):
    since = utcnow() - timedelta(days=days)
    rows = (db.query(Order).options(joinedload(Order.items))
            .filter(Order.business_id == bid, Order.status.in_(SALES_STATUSES), Order.order_date >= since).all())
    agg = defaultdict(lambda: {"total_qty": 0, "orders": set(), "by_day": defaultdict(int)})
    for o in rows:
        for i in o.items:
            a = agg[i.product_id]
            a["total_qty"] += i.quantity; a["orders"].add(o.id); a["by_day"][o.order_date.date().isoformat()] += i.quantity
    return agg


def _allocation(db, bid):
    prods = {p.id: p for p in _products(db, bid)}
    left = {pid: _qty(p) for pid, p in prods.items()}
    orders = (db.query(Order).options(joinedload(Order.items))
              .filter(Order.business_id == bid, Order.status.in_(OPEN_ORDER)).order_by(Order.order_date).all())
    res = []
    for o in orders:
        short = [{"product_id": i.product_id, "product": prods[i.product_id].name, "unit": prods[i.product_id].unit,
                  "needed": i.quantity, "available": left.get(i.product_id, 0)}
                 for i in o.items if i.product_id in prods and i.quantity > left.get(i.product_id, 0)]
        if not short:
            for i in o.items:
                left[i.product_id] -= i.quantity
        res.append({"order_id": o.id, "customer": o.customer_name, "status": o.status, "can_fulfill": not short,
                    "shortages": short, "order_date": o.order_date.date().isoformat()})
    return res


# ---------------- READ ----------------
def get_inventory(db, bid, a, c):
    rows = [{"product_id": p.id, "sku": p.sku, "name": p.name, "category": p.category, "unit": p.unit, "quantity": _qty(p),
             "minimum_stock": p.minimum_stock, "status": stock_status(_qty(p), p.minimum_stock),
             "purchase_price": f(p.purchase_price)} for p in _products(db, bid)]
    cnt = Counter(r["status"] for r in rows)
    return {"products": rows, "summary": f"{len(rows)} produk; {cnt['Low Stock']} stok rendah, {cnt['Out of Stock']} habis, {cnt['Overstock']} overstock"}


def get_pending_orders(db, bid, a, c):
    prods = {p.id: p for p in _products(db, bid)}
    rows = (db.query(Order).options(joinedload(Order.items)).filter(Order.business_id == bid, Order.status.in_(OPEN_ORDER))
            .order_by(Order.order_date).all())
    out = [{"order_id": o.id, "customer": o.customer_name, "status": o.status, "order_date": o.order_date.date().isoformat(),
            "estimated_completion": o.estimated_completion.date().isoformat() if o.estimated_completion else None,
            "total_amount": f(o.total_amount),
            "items": [{"product": prods[i.product_id].name if i.product_id in prods else "?", "quantity": i.quantity} for i in o.items]} for o in rows]
    return {"orders": out, "summary": f"{len(out)} pesanan belum selesai"}


def get_suppliers(db, bid, a, c):
    prods = {p.id: p for p in _products(db, bid)}
    out = []
    for s in db.query(Supplier).filter(Supplier.business_id == bid).order_by(Supplier.name):
        offers = db.query(SupplierProduct).filter(SupplierProduct.supplier_id == s.id).all()
        out.append({"supplier_id": s.id, "name": s.name, "notes": s.notes,
                    "offers": [{"product_id": o.product_id, "product": prods[o.product_id].name if o.product_id in prods else "?",
                                "price": fo(o.price), "lead_time_days": o.lead_time_days} for o in offers]})
    return {"suppliers": out, "summary": f"{len(out)} supplier"}


def get_sales_history(db, bid, a, c):
    days = int(a.get("days", 30))
    prods = {p.id: p for p in _products(db, bid)}
    agg = _sales(db, bid, days)
    rows = [{"product_id": pid, "product": prods[pid].name if pid in prods else "?", "unit": prods[pid].unit if pid in prods else "",
             "total_qty": v["total_qty"], "order_count": len(v["orders"])} for pid, v in agg.items()]
    return {"days": days, "sales": rows, "summary": f"{len(rows)} produk terjual dalam {days} hari (pesanan Shipped/Completed)"}


def get_inventory_movements(db, bid, a, c):
    q = (db.query(InventoryMovement, Product).join(Product, InventoryMovement.product_id == Product.id)
         .filter(Product.business_id == bid, InventoryMovement.created_at >= utcnow() - timedelta(days=int(a.get("days", 30)))))
    if a.get("product_id"):
        q = q.filter(Product.id == int(a["product_id"]))
    rows = [{"product": p.name, "type": m.movement_type, "quantity": m.quantity, "description": m.description,
             "date": m.created_at.date().isoformat()} for m, p in q.order_by(InventoryMovement.created_at.desc()).limit(50)]
    return {"movements": rows, "summary": f"{len(rows)} pergerakan stok"}


def get_procurement_history(db, bid, a, c):
    sup = {s.id: s.name for s in db.query(Supplier).filter(Supplier.business_id == bid)}
    prods = {p.id: p.name for p in _products(db, bid)}
    rows = (db.query(Procurement).options(joinedload(Procurement.items)).filter(Procurement.business_id == bid)
            .order_by(Procurement.created_at.desc()).limit(20).all())
    out = [{"procurement_id": p.id, "supplier": sup.get(p.supplier_id), "status": p.status, "total_cost": f(p.total_cost),
            "items": [f"{prods.get(i.product_id, '?')} x{i.quantity}" for i in p.items]} for p in rows]
    return {"procurements": out, "summary": f"{len(out)} pengadaan terakhir"}


def get_distribution_status(db, bid, a, c):
    rows = (db.query(Shipment, Order).join(Order, Shipment.order_id == Order.id).filter(Order.business_id == bid).all())
    out = [{"shipment_id": s.id, "code": s.tracking_number, "order_id": o.id, "customer": o.customer_name, "status": s.status,
            "courier": s.courier, "estimated_delivery": s.estimated_delivery.date().isoformat() if s.estimated_delivery else None}
           for s, o in rows]
    cnt = Counter(r["status"] for r in out)
    return {"shipments": out, "summary": f"{len(out)} pengiriman; {cnt['Delayed']} Delayed, {cnt['In Transit']} In Transit"}


# ---------------- ANALYSIS ----------------
def forecast_demand(db, bid, a, c):
    days, horizon = int(a.get("days", 30)), int(a.get("horizon_days", 7))
    prods = {p.id: p for p in _products(db, bid)}
    agg = _sales(db, bid, days)
    out, insufficient = [], []
    for pid, p in prods.items():
        v = agg.get(pid)
        if v and len(v["orders"]) >= 2:
            daily = v["total_qty"] / days
            out.append({"product_id": pid, "product": p.name, "unit": p.unit, "daily_average": round(daily, 2),
                        "forecast_qty": math.ceil(daily * horizon), "horizon_days": horizon, "based_on_orders": len(v["orders"]),
                        "method": f"rata-rata penjualan {days} hari terakhir (prediksi sederhana)"})
        else:
            insufficient.append({"product_id": pid, "product": p.name, "orders_found": len(v["orders"]) if v else 0})
    return {"forecasts": out, "insufficient_data": insufficient, "horizon_days": horizon,
            "summary": f"{len(out)} produk punya cukup data; {len(insufficient)} belum cukup (perlu >= 2 pesanan terkirim)"}


def check_stock_allocation(db, bid, a, c):
    res = _allocation(db, bid)
    bad = [r for r in res if not r["can_fulfill"]]
    return {"orders": res, "summary": f"{len(res) - len(bad)} dari {len(res)} pesanan dapat dipenuhi dengan stok saat ini"}


def _offers_for(db, bid, product_id):
    rows = (db.query(SupplierProduct, Supplier).join(Supplier, SupplierProduct.supplier_id == Supplier.id)
            .filter(Supplier.business_id == bid, SupplierProduct.product_id == product_id).all())
    return [{"supplier_id": s.id, "supplier": s.name, "price": fo(o.price), "lead_time_days": o.lead_time_days} for o, s in rows]


def compare_suppliers(db, bid, a, c):
    prods = {p.id: p for p in _products(db, bid)}
    ids = [int(x) for x in a.get("product_ids", [])] or [pid for pid, p in prods.items() if stock_status(_qty(p), p.minimum_stock) in ("Low Stock", "Out of Stock")]
    out = []
    for pid in ids:
        if pid not in prods:
            raise ToolError(f"Produk {pid} tidak ditemukan.")
        offers = _offers_for(db, bid, pid)
        full = [o for o in offers if o["price"] is not None and o["lead_time_days"] is not None]
        entry = {"product_id": pid, "product": prods[pid].name, "unit": prods[pid].unit, "offers": offers,
                 "data_gaps": [o["supplier"] for o in offers if o not in full]}
        if len(full) >= 2:
            entry["cheapest"] = min(full, key=lambda o: (o["price"], o["lead_time_days"]))["supplier"]
            entry["fastest"] = min(full, key=lambda o: (o["lead_time_days"], o["price"]))["supplier"]
        else:
            entry["note"] = "Data belum cukup untuk membandingkan (butuh >= 2 supplier dengan harga dan lead time)."
        out.append(entry)
    return {"comparisons": out, "summary": f"{len(out)} produk dibandingkan"}


def detect_supply_chain_risks(db, bid, a, c):
    risks, prods = [], _products(db, bid)
    for p in prods:
        st = stock_status(_qty(p), p.minimum_stock)
        if st in ("Out of Stock", "Low Stock", "Overstock"):
            risks.append({"type": st, "severity": "high" if st == "Out of Stock" else "medium" if st == "Low Stock" else "low",
                          "subject": p.name, "detail": f"stok {_qty(p)} {p.unit}, minimum {p.minimum_stock} {p.unit}"})
    for r in _allocation(db, bid):
        if not r["can_fulfill"]:
            risks.append({"type": "Order Fulfillment", "severity": "high", "subject": f"Pesanan #{r['order_id']} {r['customer']}",
                          "detail": "; ".join(f"{s['product']} butuh {s['needed']}, tersedia {s['available']}" for s in r["shortages"])})
    for o in db.query(Order).filter(Order.business_id == bid, Order.status.in_(OPEN_ORDER), Order.estimated_completion.isnot(None)):
        if o.estimated_completion.replace(tzinfo=utcnow().tzinfo) < utcnow():
            risks.append({"type": "Order Overdue", "severity": "high", "subject": f"Pesanan #{o.id} {o.customer_name}", "detail": "melewati estimasi penyelesaian"})
    for s, o in db.query(Shipment, Order).join(Order, Shipment.order_id == Order.id).filter(Order.business_id == bid, Shipment.status == "Delayed"):
        risks.append({"type": "Delivery Delay", "severity": "medium", "subject": f"Pengiriman {s.tracking_number or s.id}", "detail": f"untuk {o.customer_name} berstatus Delayed"})
    return {"risks": risks, "summary": f"{len(risks)} risiko terdeteksi"}


# ---------------- PLANNING ----------------
def _choose_supplier(offers, urgent):
    valid = [o for o in offers if o["price"] is not None]
    if not valid:
        return None, "tidak ada supplier dengan data harga"
    if urgent:
        timed = [o for o in valid if o["lead_time_days"] is not None]
        if timed:
            best = min(timed, key=lambda o: (o["lead_time_days"], o["price"]))
            return best, "dipilih lead time tercepat karena ada pesanan yang kekurangan stok produk ini"
    best = min(valid, key=lambda o: (o["price"], o["lead_time_days"] if o["lead_time_days"] is not None else 999))
    return best, "dipilih harga terendah" if len(valid) > 1 else "satu-satunya supplier dengan data harga"


def create_restock_plan(db, bid, a, c):
    prods = _products(db, bid)
    incoming = _incoming(db, bid)
    fc = {x["product_id"]: x for x in forecast_demand(db, bid, {"horizon_days": 14}, c)["forecasts"]}
    urgent_ids = {s["product_id"] for r in _allocation(db, bid) if not r["can_fulfill"] for s in r["shortages"]}
    drafts = {i.product_id for i in db.query(ProcurementItem).join(Procurement).filter(Procurement.business_id == bid, Procurement.status == "Draft")}
    items, skipped = [], []
    for p in prods:
        qty = _qty(p)
        if stock_status(qty, p.minimum_stock) not in ("Low Stock", "Out of Stock"):
            continue
        target = p.minimum_stock * 2
        basis = f"target = 2x minimum ({p.minimum_stock * 2} {p.unit})"
        if p.id in fc:
            alt = p.minimum_stock + fc[p.id]["forecast_qty"]
            if alt > target:
                target, basis = alt, f"target = minimum + prediksi 14 hari ({fc[p.id]['forecast_qty']} {p.unit})"
        need = target - qty - incoming.get(p.id, 0)
        if need <= 0:
            skipped.append({"product": p.name, "reason": f"sudah tercakup pengadaan berjalan ({incoming.get(p.id, 0)} {p.unit})"})
            continue
        offer, why = _choose_supplier(_offers_for(db, bid, p.id), p.id in urgent_ids)
        it = {"product_id": p.id, "product": p.name, "unit": p.unit, "current_stock": qty, "minimum_stock": p.minimum_stock,
              "incoming": incoming.get(p.id, 0), "target_stock": target, "quantity": int(need), "basis": basis,
              "has_open_draft": p.id in drafts}
        if offer:
            it.update(supplier_id=offer["supplier_id"], supplier=offer["supplier"], unit_price=offer["price"], lead_time_days=offer["lead_time_days"],
                      estimated_cost=int(need) * offer["price"], selection_reason=why)
        else:
            it.update(supplier_id=None, supplier=None, selection_reason=why)
        items.append(it)
    return {"items": items, "skipped": skipped, "summary": f"{len(items)} produk perlu restock; {len(skipped)} sudah tercakup"}


def create_procurement_plan(db, bid, a, c):
    plan = create_restock_plan(db, bid, a, c)
    groups = defaultdict(list)
    for it in plan["items"]:
        if it.get("supplier_id"):
            groups[it["supplier_id"]].append(it)
    pos = [{"supplier_id": sid, "supplier": its[0]["supplier"], "estimated_cost": sum(i["estimated_cost"] for i in its),
            "max_lead_time_days": max([i["lead_time_days"] for i in its if i["lead_time_days"] is not None], default=None),
            "items": [{"product_id": i["product_id"], "product": i["product"], "unit": i["unit"], "quantity": i["quantity"],
                       "unit_price": i["unit_price"], "reason": f"stok {i['current_stock']}/{i['minimum_stock']} {i['unit']}; {i['selection_reason']}"} for i in its]}
           for sid, its in groups.items()]
    return {"purchase_orders": pos, "unsupplied": [i["product"] for i in plan["items"] if not i.get("supplier_id")],
            "skipped": plan["skipped"], "summary": f"{len(pos)} draft pengadaan diusulkan"
            + (f"; {len([i for i in plan['items'] if not i.get('supplier_id')])} produk tanpa data supplier" if any(not i.get('supplier_id') for i in plan['items']) else "")}


def create_order_fulfillment_plan(db, bid, a, c):
    res = _allocation(db, bid)
    plan = [{"priority": n + 1, "order_id": r["order_id"], "customer": r["customer"], "status": r["status"],
             "action": "Proses sekarang (stok cukup)" if r["can_fulfill"] else "Tunda sampai restock: " + "; ".join(
                 f"{s['product']} kurang {s['needed'] - s['available']} {s['unit']}" for s in r["shortages"])} for n, r in enumerate(res)]
    return {"priorities": plan, "summary": f"{sum(r['can_fulfill'] for r in res)} dari {len(res)} pesanan bisa diproses sekarang"}


def create_supply_chain_action_plan(db, bid, a, c):
    proc = create_procurement_plan(db, bid, a, c)
    ful = create_order_fulfillment_plan(db, bid, a, c)
    risks = detect_supply_chain_risks(db, bid, a, c)["risks"]
    steps = []
    for po in proc["purchase_orders"]:
        steps.append({"kind": "purchase_order", "requires_approval": True, "supplier_id": po["supplier_id"],
                      "text": f"Ajukan PO ke {po['supplier']}: " + ", ".join(f"{i['product']} {i['quantity']} {i['unit']}" for i in po["items"]) + f" (est. {rp(po['estimated_cost'])})"})
    for p in ful["priorities"]:
        steps.append({"kind": "order", "requires_approval": False, "text": f"Pesanan #{p['order_id']} {p['customer']}: {p['action']}"})
    return {"steps": steps, "purchase_orders": proc["purchase_orders"], "unsupplied": proc["unsupplied"],
            "order_priorities": ful["priorities"], "risk_count": len(risks),
            "summary": f"{len(steps)} langkah; {len(proc['purchase_orders'])} butuh persetujuan"}


# ---------------- EXECUTION (hanya membuat permintaan persetujuan) ----------------
def create_purchase_order(db, bid, a, c):
    sid = a.get("supplier_id")
    items = a.get("items") or []
    sup = db.get(Supplier, int(sid)) if sid else None
    if not sup or sup.business_id != bid:
        raise ToolError("Supplier tidak ditemukan.")
    if not items:
        raise ToolError("Item pengadaan kosong.")
    prods = {p.id: p for p in _products(db, bid)}
    lines, total = [], 0.0
    for it in items:
        pid, qty = int(it.get("product_id", 0)), int(it.get("quantity", 0))
        if pid not in prods or qty <= 0:
            raise ToolError(f"Item tidak valid: produk {pid}, jumlah {qty}.")
        offer = db.query(SupplierProduct).filter(SupplierProduct.supplier_id == sup.id, SupplierProduct.product_id == pid).first()
        if not offer or offer.price is None:
            raise ToolError(f"{sup.name} tidak punya data harga untuk {prods[pid].name}.")
        lines.append({"product_id": pid, "product_name": prods[pid].name, "unit": prods[pid].unit, "quantity": qty, "unit_price": f(offer.price)})
        total += qty * f(offer.price)
    dup = (db.query(Procurement).join(ProcurementItem).filter(
        Procurement.business_id == bid, Procurement.supplier_id == sup.id, Procurement.status.in_(COUNTED_INCOMING),
        ProcurementItem.product_id.in_([l["product_id"] for l in lines])).first())
    if dup:
        raise ToolError(f"Sudah ada pengadaan #{dup.id} ({dup.status}) ke {sup.name} untuk produk yang sama.")
    proc = Procurement(business_id=bid, supplier_id=sup.id, status="Pending Approval", total_cost=total, created_by_agent=True)
    for l in lines:
        proc.items.append(ProcurementItem(product_id=l["product_id"], quantity=l["quantity"], unit_price=l["unit_price"]))
    db.add(proc); db.flush()
    req = ApprovalRequest(business_id=bid, action_type="confirm_purchase_order", status="pending", requested_by="agent",
                          session_id=c.get("session_id"), reasoning=a.get("reasoning") or "Rekomendasi AI Agent berdasarkan data stok.",
                          action_payload={"procurement_id": proc.id, "supplier_id": sup.id, "supplier_name": sup.name, "items": lines,
                                          "estimated_cost": total, "expected_impact": a.get("expected_impact") or "Stok produk kembali di atas batas minimum setelah barang diterima."})
    db.add(req); db.commit()
    return {"approval_id": req.id, "procurement_id": proc.id, "status": "pending_approval", "estimated_cost": total,
            "summary": f"Pengadaan #{proc.id} ke {sup.name} menunggu persetujuan (Approval #{req.id})"}


def propose_minimum_stock_update(db, bid, a, c):
    pid = a.get("product_id")
    rec_min = a.get("recommended_minimum")
    prod = db.get(Product, int(pid)) if pid is not None else None
    if not prod or prod.business_id != bid:
        raise ToolError("Produk tidak ditemukan.")
    if rec_min is None or int(rec_min) < 0:
        raise ToolError("Batas stok minimum usulan tidak valid.")
    new_min = int(rec_min)
    if new_min == prod.minimum_stock:
        raise ToolError(f"Stok minimum {prod.name} sudah {new_min} {prod.unit}.")
    dup = (db.query(ApprovalRequest).filter(
        ApprovalRequest.business_id == bid,
        ApprovalRequest.action_type == "update_minimum_stock",
        ApprovalRequest.status == "pending",
    ).all())
    if any((r.action_payload or {}).get("product_id") == prod.id for r in dup):
        raise ToolError(f"Sudah ada usulan perubahan stok minimum yang menunggu persetujuan untuk {prod.name}.")
    req = ApprovalRequest(
        business_id=bid,
        action_type="update_minimum_stock",
        status="pending",
        requested_by="agent",
        session_id=c.get("session_id"),
        reasoning=a.get("reasoning") or f"Rekomendasi penyesuaian batas stok minimum {prod.name} dari {prod.minimum_stock} menjadi {new_min} {prod.unit}.",
        action_payload={
            "product_id": prod.id,
            "product_name": prod.name,
            "unit": prod.unit,
            "current_minimum": prod.minimum_stock,
            "recommended_minimum": new_min,
            "expected_impact": a.get("expected_impact") or f"Peringatan stok rendah lebih akurat sesuai kebutuhan {prod.name}.",
        },
    )
    db.add(req); db.commit()
    return {"approval_id": req.id, "product_id": prod.id, "status": "pending_approval",
            "summary": f"Usulan ubah minimum {prod.name} ({prod.minimum_stock} -> {new_min} {prod.unit}) menunggu persetujuan (Approval #{req.id})"}


TOOLS = {
    "read": {"get_inventory": get_inventory, "get_pending_orders": get_pending_orders, "get_suppliers": get_suppliers,
             "get_sales_history": get_sales_history, "get_inventory_movements": get_inventory_movements,
             "get_procurement_history": get_procurement_history, "get_distribution_status": get_distribution_status},
    "analysis": {"forecast_demand": forecast_demand, "check_stock_allocation": check_stock_allocation,
                 "compare_suppliers": compare_suppliers, "detect_supply_chain_risks": detect_supply_chain_risks},
    "planning": {"create_restock_plan": create_restock_plan, "create_procurement_plan": create_procurement_plan,
                 "create_order_fulfillment_plan": create_order_fulfillment_plan,
                 "create_supply_chain_action_plan": create_supply_chain_action_plan},
    "execution": {"create_purchase_order": create_purchase_order, "propose_minimum_stock_update": propose_minimum_stock_update},
}
REGISTRY = {n: (kind, fn) for kind, d in TOOLS.items() for n, fn in d.items()}


def _decl(name, desc, props=None, required=None):
    return {"name": name, "description": desc, "parameters": {"type": "OBJECT", "properties": props or {"_": {"type": "STRING", "description": "tidak dipakai"}}, **({"required": required} if required else {})}}


_PRODUCT_IDS = {"product_ids": {"type": "ARRAY", "items": {"type": "INTEGER"}, "description": "ID produk (opsional)"}}
DECLARATIONS = [
    _decl("get_inventory", "Ambil stok dan info semua produk."), _decl("get_pending_orders", "Ambil pesanan yang belum selesai."),
    _decl("get_suppliers", "Ambil supplier beserta harga dan lead time."),
    _decl("get_sales_history", "Riwayat penjualan.", {"days": {"type": "INTEGER"}}),
    _decl("get_inventory_movements", "Riwayat pergerakan stok.", {"product_id": {"type": "INTEGER"}, "days": {"type": "INTEGER"}}),
    _decl("get_procurement_history", "Riwayat pengadaan."), _decl("get_distribution_status", "Status pengiriman."),
    _decl("forecast_demand", "Prediksi kebutuhan dari histori penjualan.", {"horizon_days": {"type": "INTEGER"}}),
    _decl("check_stock_allocation", "Cek apakah stok cukup untuk pesanan tertunda."),
    _decl("compare_suppliers", "Bandingkan supplier (harga, lead time).", _PRODUCT_IDS),
    _decl("detect_supply_chain_risks", "Deteksi risiko stok, pesanan, pengiriman."),
    _decl("create_restock_plan", "Susun rencana restock."), _decl("create_procurement_plan", "Susun draft pengadaan per supplier."),
    _decl("create_order_fulfillment_plan", "Susun prioritas pemenuhan pesanan."),
    _decl("create_supply_chain_action_plan", "Gabungkan semua rekomendasi menjadi satu rencana tindakan."),
    _decl("create_purchase_order", "Buat draft PO berstatus Pending Approval + permintaan persetujuan manusia. TIDAK mengeksekusi.",
          {"supplier_id": {"type": "INTEGER"}, "reasoning": {"type": "STRING"}, "expected_impact": {"type": "STRING"},
           "items": {"type": "ARRAY", "items": {"type": "OBJECT", "properties": {"product_id": {"type": "INTEGER"}, "quantity": {"type": "INTEGER"}}, "required": ["product_id", "quantity"]}}},
          ["supplier_id", "items"]),
    _decl("propose_minimum_stock_update", "Ajukan perubahan batas stok minimum produk ke Approval Center. TIDAK mengubah stok minimum sebelum disetujui manusia.",
          {"product_id": {"type": "INTEGER"}, "recommended_minimum": {"type": "INTEGER"}, "reasoning": {"type": "STRING"}, "expected_impact": {"type": "STRING"}},
          ["product_id", "recommended_minimum"]),
]
