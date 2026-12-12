"""Data pelacakan pengiriman. Saat ini MODE DEMO: posisi/progress diturunkan dari status secara deterministik,
BUKAN GPS. Kontrak respons dibuat agar sumber data bisa diganti penyedia tracking nyata tanpa mengubah UI."""
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session, joinedload

from ..database import get_db
from ..deps import Ctx, current_ctx
from ..models import Order, Product, Shipment
from ..utils import get_owned

router = APIRouter(prefix="/api/shipments", tags=["shipments"])
NOTE = ("Demo Tracking: posisi kendaraan adalah simulasi deterministik dari status pengiriman, "
        "bukan koordinat GPS atau data kurir sungguhan.")


def demo_progress(shipment_id: int, status: str) -> float:
    if status == "Delivered":
        return 1.0
    if status == "In Transit":
        return round(0.30 + 0.45 * ((shipment_id * 37) % 100) / 100, 2)
    if status == "Delayed":
        return round(0.50 + 0.10 * ((shipment_id * 13) % 10) / 10, 2)
    return 0.0 if status == "Preparing" else 0.03


@router.get("/tracking")
def tracking(ctx: Ctx = Depends(current_ctx), db: Session = Depends(get_db)):
    names = {p.id: (p.name, p.unit) for p in db.query(Product).filter(Product.business_id == ctx.business_id)}
    rows = (db.query(Shipment, Order).join(Order, Shipment.order_id == Order.id)
            .options(joinedload(Order.items)).filter(Order.business_id == ctx.business_id)
            .order_by(Shipment.id).all())
    out = []
    for s, o in rows:
        out.append({
            "id": s.id, "code": s.tracking_number or f"SM-{1000 + s.id}", "order_id": o.id,
            "customer_name": o.customer_name, "courier": s.courier, "status": s.status,
            "order_status": o.status, "route_key": s.id % 3, "progress": demo_progress(s.id, s.status),
            "estimated_delivery": s.estimated_delivery.isoformat() if s.estimated_delivery else None,
            "items": [f"{names.get(i.product_id, ('?', ''))[0]} ×{i.quantity} {names.get(i.product_id, ('', ''))[1]}".strip()
                      for i in o.items],
        })
    return {"tracking_mode": "demo", "note": NOTE, "shipments": out}


STATUSES = ["Preparing", "Ready", "In Transit", "Delivered", "Delayed"]


class ShipIn(BaseModel):
    order_id: int
    courier: str | None = Field(default=None, max_length=80)
    tracking_number: str | None = Field(default=None, max_length=80)
    estimated_delivery: datetime | None = None
    status: str = "Preparing"


class ShipUpdate(BaseModel):
    courier: str | None = Field(default=None, max_length=80)
    tracking_number: str | None = Field(default=None, max_length=80)
    estimated_delivery: datetime | None = None
    status: str | None = None


def _ser(s: Shipment, o: Order):
    return {"id": s.id, "order_id": o.id, "customer_name": o.customer_name, "courier": s.courier,
            "tracking_number": s.tracking_number, "status": s.status, "order_status": o.status,
            "estimated_delivery": s.estimated_delivery.isoformat() if s.estimated_delivery else None,
            "created_at": s.created_at.isoformat()}


@router.get("")
def list_shipments(ctx: Ctx = Depends(current_ctx), db: Session = Depends(get_db)):
    rows = (db.query(Shipment, Order).join(Order, Shipment.order_id == Order.id)
            .filter(Order.business_id == ctx.business_id).order_by(Shipment.id.desc()).all())
    items = [_ser(s, o) for s, o in rows]
    shipped_ids = {s.order_id for s, _ in rows}
    free = [{"id": o.id, "customer_name": o.customer_name, "status": o.status}
            for o in db.query(Order).filter(Order.business_id == ctx.business_id, Order.status.in_(["Packaging", "Ready to Ship", "Shipped"])).all()
            if o.id not in shipped_ids]
    return {"items": items, "statuses": STATUSES, "orders_without_shipment": free,
            "delayed": [i for i in items if i["status"] == "Delayed"]}


@router.post("", status_code=201)
def create_shipment(body: ShipIn, ctx: Ctx = Depends(current_ctx), db: Session = Depends(get_db)):
    o = get_owned(db, Order, body.order_id, ctx.business_id, label="Pesanan")
    if body.status not in STATUSES:
        raise HTTPException(422, "Status pengiriman tidak valid.")
    if db.query(Shipment).filter(Shipment.order_id == o.id).first():
        raise HTTPException(409, "Pesanan ini sudah punya pengiriman.")
    s = Shipment(order_id=o.id, courier=body.courier, tracking_number=body.tracking_number,
                 estimated_delivery=body.estimated_delivery, status=body.status)
    db.add(s); db.commit()
    return _ser(s, o)


@router.put("/{sid}")
def update_shipment(sid: int, body: ShipUpdate, ctx: Ctx = Depends(current_ctx), db: Session = Depends(get_db)):
    s = db.get(Shipment, sid)
    o = db.get(Order, s.order_id) if s else None
    if not s or o.business_id != ctx.business_id:
        raise HTTPException(404, "Pengiriman tidak ditemukan.")
    if body.status is not None:
        if body.status not in STATUSES:
            raise HTTPException(422, "Status pengiriman tidak valid.")
        s.status = body.status
        if body.status == "Delivered" and o.status == "Shipped":
            o.status = "Completed"
    for k in ("courier", "tracking_number", "estimated_delivery"):
        v = getattr(body, k)
        if v is not None:
            setattr(s, k, v)
    db.commit()
    return _ser(s, o)
