from collections import Counter
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session, joinedload

from ..database import get_db
from ..deps import Ctx, current_ctx
from ..models import (ApprovalRequest, Order, Procurement, Product, Shipment, Supplier, SupplierProduct)
from ..stock import stock_status

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])
PENDING_ORDER = ("New", "Processing", "Ready to Ship")
PENDING_PROC = ("Draft", "Pending Approval")
OPEN_PROC = ("Draft", "Pending Approval", "Approved", "Ordered")
ACTIVE_SHIP = ("Preparing", "Ready", "In Transit", "Delayed")
INSIGHT_SOURCE = "Analisis otomatis berbasis aturan data (bukan keluaran AI Agent). AI Agent hadir di Phase 4."


def rp(n: float) -> str:
    return "Rp" + f"{int(round(n)):,}".replace(",", ".")


def pct(a: int, b: int):
    return round(a / b * 100) if b else None


@router.get("/summary")
def summary(ctx: Ctx = Depends(current_ctx), db: Session = Depends(get_db)):
    bid = ctx.business_id
    products = (db.query(Product).options(joinedload(Product.inventory))
                .filter(Product.business_id == bid).order_by(Product.name).all())
    pname = {p.id: p for p in products}

    stock, alerts, value = [], [], 0.0
    counts = Counter()
    available = {}
    for p in products:
        qty = p.inventory.quantity if p.inventory else 0
        available[p.id] = qty
        st = stock_status(qty, p.minimum_stock)
        counts[st] += 1
        value += qty * float(p.purchase_price)
        stock.append({"id": p.id, "name": p.name, "unit": p.unit, "quantity": qty, "minimum": p.minimum_stock,
                      "pct_of_minimum": round(qty / p.minimum_stock * 100) if p.minimum_stock else None, "status": st})
        if st == "Out of Stock":
            alerts.append({"severity": "danger", "title": f"{p.name} habis",
                           "detail": f"Stok 0 {p.unit}, minimum {p.minimum_stock} {p.unit}"})
        elif st == "Low Stock":
            alerts.append({"severity": "warning", "title": f"{p.name} di bawah minimum",
                           "detail": f"Stok {qty} {p.unit}, minimum {p.minimum_stock} {p.unit}"})
        elif st == "Overstock":
            alerts.append({"severity": "info", "title": f"{p.name} berlebih",
                           "detail": f"Stok {qty} {p.unit}, minimum {p.minimum_stock} {p.unit}"})
    alerts.sort(key=lambda a: {"danger": 0, "warning": 1, "info": 2}[a["severity"]])
    total = len(products)

    # --- pesanan tertunda + risiko pemenuhan (alokasi stok berurutan menurut tanggal pesanan)
    pending = (db.query(Order).options(joinedload(Order.items))
               .filter(Order.business_id == bid, Order.status.in_(PENDING_ORDER)).order_by(Order.order_date).all())
    stock_left, at_risk = dict(available), []
    for o in pending:
        short = [(i, stock_left.get(i.product_id, 0)) for i in o.items if i.quantity > stock_left.get(i.product_id, 0)]
        if short:
            reasons = [f"{pname[i.product_id].name} butuh {i.quantity} {pname[i.product_id].unit}, tersedia {have}"
                       for i, have in short if i.product_id in pname]
            at_risk.append({"id": o.id, "customer_name": o.customer_name, "reasons": reasons})
        else:
            for i in o.items:
                stock_left[i.product_id] -= i.quantity

    # --- pengiriman & pengadaan
    ship_q = db.query(Shipment).join(Order, Shipment.order_id == Order.id).filter(Order.business_id == bid)
    ship_counts = Counter(s for (s,) in ship_q.with_entities(Shipment.status).all())
    open_proc = (db.query(Procurement).options(joinedload(Procurement.items))
                 .filter(Procurement.business_id == bid, Procurement.status.in_(OPEN_PROC))
                 .order_by(Procurement.created_at.desc()).limit(5).all())
    sup_name = {s.id: s.name for s in db.query(Supplier).filter(Supplier.business_id == bid)}
    proc_counts = Counter(s for (s,) in db.query(Procurement.status).filter(Procurement.business_id == bid).all())
    incoming = [{"id": pr.id, "supplier_name": sup_name.get(pr.supplier_id, "-"), "status": pr.status,
                 "total_cost": float(pr.total_cost),
                 "items": [f"{pname[i.product_id].name} ×{i.quantity} {pname[i.product_id].unit}"
                           for i in pr.items if i.product_id in pname]} for pr in open_proc]

    pending_approvals = db.query(ApprovalRequest).filter(
        ApprovalRequest.business_id == bid, ApprovalRequest.status == "pending").count()

    # --- performa (hanya dihitung jika ada data)
    order_status = Counter(s for (s,) in db.query(Order.status).filter(Order.business_id == bid).all())
    non_cancel = sum(v for k, v in order_status.items() if k != "Cancelled")
    delivered, delayed = ship_counts["Delivered"], ship_counts["Delayed"]

    # --- insight berbasis aturan
    insights = []
    low = sorted([s for s in stock if s["status"] in ("Low Stock", "Out of Stock")], key=lambda s: s["pct_of_minimum"] or 0)
    if low:
        insights.append({"severity": "warning", "text": f"{len(low)} produk perlu restock: " + ", ".join(s["name"] for s in low[:3]) + "."})
    if at_risk:
        insights.append({"severity": "danger", "text": f"{len(at_risk)} pesanan berisiko terlambat karena stok tidak cukup."})
    if delayed:
        insights.append({"severity": "warning", "text": f"{delayed} pengiriman berstatus Delayed."})
    if proc_counts["Draft"]:
        insights.append({"severity": "info", "text": f"{proc_counts['Draft']} draft pengadaan belum diajukan."})
    for s in low[:2]:  # perbandingan supplier hanya jika data harga & lead time tersedia dari >= 2 supplier
        offers = (db.query(SupplierProduct, Supplier).join(Supplier, SupplierProduct.supplier_id == Supplier.id)
                  .filter(Supplier.business_id == bid, SupplierProduct.product_id == s["id"],
                          SupplierProduct.price.isnot(None), SupplierProduct.lead_time_days.isnot(None)).all())
        if len(offers) >= 2:
            fast = min(offers, key=lambda o: (o[0].lead_time_days, float(o[0].price)))
            cheap = min(offers, key=lambda o: (float(o[0].price), o[0].lead_time_days))
            if fast[1].id == cheap[1].id:
                txt = f"{s['name']}: {fast[1].name} unggul di harga ({rp(float(fast[0].price))}) dan lead time ({fast[0].lead_time_days} hari)."
            else:
                txt = (f"{s['name']}: tercepat {fast[1].name} ({fast[0].lead_time_days} hari, {rp(float(fast[0].price))}); "
                       f"termurah {cheap[1].name} ({rp(float(cheap[0].price))}, {cheap[0].lead_time_days} hari).")
            insights.append({"severity": "info", "text": txt})
    if not insights:
        insights.append({"severity": "info", "text": "Tidak ada risiko terdeteksi dari data saat ini."})

    since = datetime.now(timezone.utc) - timedelta(days=30)
    by_day = Counter(d[0].date().isoformat() for d in
                     db.query(Order.order_date).filter(Order.business_id == bid, Order.order_date >= since).all())

    return {
        "business_is_demo": ctx.business.is_demo,
        "total_products": total, "inventory_value": value,
        "skus_in_stock": sum(1 for s in stock if s["quantity"] > 0),
        "low_stock_count": counts["Low Stock"], "out_of_stock_count": counts["Out of Stock"],
        "overstock_count": counts["Overstock"],
        "supplier_count": len(sup_name),
        "pending_orders": len(pending), "pending_procurement": sum(proc_counts[s] for s in PENDING_PROC),
        "pending_approvals": pending_approvals,
        "active_shipments": sum(ship_counts[s] for s in ACTIVE_SHIP),
        "shipments_in_transit": ship_counts["In Transit"], "shipments_delivered": delivered,
        "shipments_delayed": delayed, "shipments_total": sum(ship_counts.values()),
        "health_score": pct(counts["In Stock"], total), "health_basis": "Persentase produk berstatus In Stock",
        "fulfillment_rate": pct(order_status["Completed"], non_cancel),
        "delivery_performance": pct(delivered, delivered + delayed),
        "procurement_by_status": dict(proc_counts),
        "stock": stock, "alerts": alerts, "at_risk_orders": at_risk, "incoming_supplies": incoming,
        "insights": insights, "insights_source": INSIGHT_SOURCE,
        "attention_orders": [{"id": o.id, "customer_name": o.customer_name, "status": o.status,
                              "total_amount": float(o.total_amount), "order_date": o.order_date.isoformat()}
                             for o in pending[:5]],
        "orders_by_day": [{"date": k, "count": v} for k, v in sorted(by_day.items())],
    }
