import csv
import io
from collections import Counter, defaultdict
from datetime import date, datetime, time, timezone

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from sqlalchemy.orm import Session, joinedload

from ..database import get_db
from ..deps import Ctx, current_ctx
from ..models import (AgentLog, AgentSession, InventoryMovement, Order, Procurement, Product, Shipment, Supplier)
from ..stock import stock_status
from ..utils import f

router = APIRouter(prefix="/api/reports", tags=["reports"])
KINDS = {"inventory": "Inventory Report", "sales": "Sales Report", "procurement": "Procurement Report",
         "fulfillment": "Order Fulfillment Report", "distribution": "Distribution Report", "ai_activity": "AI Activity Report"}


def _rng(d: date | None, end=False):
    return datetime.combine(d, time.max if end else time.min, tzinfo=timezone.utc) if d else None


def _in(dt, a, b):
    if dt is None:
        return not (a or b)
    dt = dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    return (not a or dt >= a) and (not b or dt <= b)


def build(kind, db: Session, bid: int, d1, d2, category):
    a, b = _rng(d1), _rng(d2, True)
    prods = {p.id: p for p in db.query(Product).options(joinedload(Product.inventory)).filter(Product.business_id == bid)}
    if kind == "inventory":
        rows = [{"sku": p.sku, "produk": p.name, "kategori": p.category, "stok": p.inventory.quantity if p.inventory else 0, "minimum": p.minimum_stock,
                 "satuan": p.unit, "status": stock_status(p.inventory.quantity if p.inventory else 0, p.minimum_stock),
                 "nilai": (p.inventory.quantity if p.inventory else 0) * f(p.purchase_price)}
                for p in prods.values() if not category or p.category == category]
        mv = [m for m in db.query(InventoryMovement).filter(InventoryMovement.product_id.in_(list(prods) or [0])) if _in(m.created_at, a, b)]
        cols = ["sku", "produk", "kategori", "stok", "minimum", "satuan", "status", "nilai"]
        return cols, rows, {"total_produk": len(rows), "nilai_inventori": sum(r["nilai"] for r in rows), "pergerakan_stok_periode": len(mv)}, \
            {"type": "bar", "x": "produk", "series": [{"key": "stok", "label": "Stok"}, {"key": "minimum", "label": "Minimum"}], "data": rows}
    if kind == "sales":
        rows, per_day = [], defaultdict(float)
        for o in db.query(Order).options(joinedload(Order.items)).filter(Order.business_id == bid, Order.status.in_(["Shipped", "Completed"])):
            if not _in(o.order_date, a, b):
                continue
            for i in o.items:
                p = prods.get(i.product_id)
                if category and (not p or p.category != category):
                    continue
                rev = i.quantity * f(i.unit_price)
                rows.append({"tanggal": o.order_date.date().isoformat(), "pesanan": o.id, "pelanggan": o.customer_name,
                             "produk": p.name if p else "?", "jumlah": i.quantity, "pendapatan": rev})
                per_day[o.order_date.date().isoformat()] += rev
        return ["tanggal", "pesanan", "pelanggan", "produk", "jumlah", "pendapatan"], rows, \
            {"total_pendapatan": sum(r["pendapatan"] for r in rows), "baris": len(rows)}, \
            {"type": "line", "x": "tanggal", "series": [{"key": "pendapatan", "label": "Pendapatan"}], "data": [{"tanggal": k, "pendapatan": v} for k, v in sorted(per_day.items())]}
    if kind == "procurement":
        sup = {s.id: s.name for s in db.query(Supplier).filter(Supplier.business_id == bid)}
        rows = [{"id": p.id, "tanggal": p.created_at.date().isoformat(), "supplier": sup.get(p.supplier_id, "-"), "status": p.status,
                 "total_biaya": f(p.total_cost), "dibuat_oleh": "AI Agent" if p.created_by_agent else "Pengguna"}
                for p in db.query(Procurement).filter(Procurement.business_id == bid).order_by(Procurement.id) if _in(p.created_at, a, b)]
        cnt = Counter(r["status"] for r in rows)
        return ["id", "tanggal", "supplier", "status", "total_biaya", "dibuat_oleh"], rows, {"total_pengadaan": len(rows), "total_biaya": sum(r["total_biaya"] for r in rows)}, \
            {"type": "bar", "x": "status", "series": [{"key": "jumlah", "label": "Jumlah"}], "data": [{"status": k, "jumlah": v} for k, v in cnt.items()]}
    if kind == "fulfillment":
        rows = [{"id": o.id, "tanggal": o.order_date.date().isoformat(), "pelanggan": o.customer_name, "status": o.status, "total": f(o.total_amount),
                 "estimasi_selesai": o.estimated_completion.date().isoformat() if o.estimated_completion else ""}
                for o in db.query(Order).filter(Order.business_id == bid).order_by(Order.id) if _in(o.order_date, a, b)]
        cnt = Counter(r["status"] for r in rows)
        nc = sum(v for k, v in cnt.items() if k != "Cancelled")
        return ["id", "tanggal", "pelanggan", "status", "total", "estimasi_selesai"], rows, \
            {"total_pesanan": len(rows), "fulfillment_rate_persen": round(cnt["Completed"] / nc * 100) if nc else None}, \
            {"type": "bar", "x": "status", "series": [{"key": "jumlah", "label": "Pesanan"}], "data": [{"status": k, "jumlah": v} for k, v in cnt.items()]}
    if kind == "distribution":
        rows = [{"id": s.id, "resi": s.tracking_number or "", "pesanan": o.id, "pelanggan": o.customer_name, "kurir": s.courier or "", "status": s.status,
                 "estimasi_tiba": s.estimated_delivery.date().isoformat() if s.estimated_delivery else ""}
                for s, o in db.query(Shipment, Order).join(Order, Shipment.order_id == Order.id).filter(Order.business_id == bid).order_by(Shipment.id)
                if _in(s.created_at, a, b)]
        cnt = Counter(r["status"] for r in rows)
        return ["id", "resi", "pesanan", "pelanggan", "kurir", "status", "estimasi_tiba"], rows, {"total_pengiriman": len(rows), "delayed": cnt["Delayed"]}, \
            {"type": "bar", "x": "status", "series": [{"key": "jumlah", "label": "Pengiriman"}], "data": [{"status": k, "jumlah": v} for k, v in cnt.items()]}
    if kind == "ai_activity":
        rows = [{"id": l.id, "waktu": l.created_at.isoformat(timespec="seconds"), "sesi": l.session_id, "tool": l.tool_name, "status": l.execution_status}
                for l, _ in db.query(AgentLog, AgentSession).join(AgentSession, AgentLog.session_id == AgentSession.id)
                .filter(AgentSession.business_id == bid).order_by(AgentLog.id) if _in(l.created_at, a, b)]
        cnt = Counter(r["tool"] for r in rows)
        return ["id", "waktu", "sesi", "tool", "status"], rows, {"total_panggilan_tool": len(rows), "error": sum(r["status"] == "error" for r in rows)}, \
            {"type": "bar", "x": "tool", "series": [{"key": "jumlah", "label": "Panggilan"}], "data": [{"tool": k, "jumlah": v} for k, v in cnt.most_common(12)]}
    raise HTTPException(404, "Jenis laporan tidak dikenal.")


@router.get("/{kind}")
def report(kind: str, date_from: date | None = None, date_to: date | None = None, category: str = "",
           ctx: Ctx = Depends(current_ctx), db: Session = Depends(get_db)):
    cols, rows, summary, chart = build(kind, db, ctx.business_id, date_from, date_to, category)
    cats = sorted({p.category for p in db.query(Product).filter(Product.business_id == ctx.business_id)})
    return {"kind": kind, "title": KINDS[kind], "columns": cols, "rows": rows, "summary": summary, "chart": chart, "categories": cats}


@router.get("/{kind}/csv")
def report_csv(kind: str, date_from: date | None = None, date_to: date | None = None, category: str = "",
               ctx: Ctx = Depends(current_ctx), db: Session = Depends(get_db)):
    cols, rows, _, _ = build(kind, db, ctx.business_id, date_from, date_to, category)
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(cols)
    for r in rows:  # cegah CSV/formula injection dari data yang diketik pengguna
        w.writerow([("'" + str(r[c])) if isinstance(r[c], str) and r[c][:1] in "=+-@" else r[c] for c in cols])
    return Response(buf.getvalue().encode("utf-8-sig"), media_type="text/csv",
                    headers={"Content-Disposition": f'attachment; filename="supplymate-{kind}.csv"'})
