from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session, joinedload

from ..database import get_db
from ..deps import Ctx, current_ctx
from ..models import Order, OrderItem, Product, Shipment
from ..services_stock import change_stock
from ..utils import f, get_owned, utcnow

router = APIRouter(prefix="/api/orders", tags=["orders"])
STATUSES = ["New", "Processing", "Packaging", "Ready to Ship", "Shipped", "Completed", "Cancelled"]
NEXT = {"New": ["Processing", "Cancelled"], "Processing": ["Packaging", "Cancelled"], "Packaging": ["Ready to Ship", "Cancelled"],
        "Ready to Ship": ["Shipped", "Cancelled"], "Shipped": ["Completed"], "Completed": [], "Cancelled": []}
OPEN = ("New", "Processing", "Packaging", "Ready to Ship")


class ItemIn(BaseModel):
    product_id: int
    quantity: int = Field(gt=0, le=1_000_000)


class OrderIn(BaseModel):
    customer_name: str = Field(min_length=2, max_length=160)
    estimated_completion: datetime | None = None
    items: list[ItemIn] = Field(min_length=1)


class OrderUpdate(BaseModel):
    status: str | None = None
    customer_name: str | None = Field(default=None, min_length=2, max_length=160)
    estimated_completion: datetime | None = None


def _load(db, bid):
    return db.query(Order).options(joinedload(Order.items)).filter(Order.business_id == bid)


def _ser(db, o: Order, prods, ships, avail_left=None):
    items, short = [], False
    for i in o.items:
        p = prods.get(i.product_id)
        have = p.inventory.quantity if p and p.inventory else 0
        miss = max(0, i.quantity - have) if o.status in OPEN else 0
        short = short or miss > 0
        items.append({"product_id": i.product_id, "product_name": p.name if p else "?", "unit": p.unit if p else "",
                      "quantity": i.quantity, "unit_price": f(i.unit_price), "available": have, "shortage": miss})
    late = o.status in OPEN and o.estimated_completion is not None and \
        o.estimated_completion.replace(tzinfo=o.estimated_completion.tzinfo or utcnow().tzinfo) < utcnow()
    sh = ships.get(o.id)
    return {"id": o.id, "customer_name": o.customer_name, "status": o.status, "order_date": o.order_date.isoformat(),
            "estimated_completion": o.estimated_completion.isoformat() if o.estimated_completion else None,
            "total_amount": f(o.total_amount), "items": items, "stock_short": short, "overdue": late,
            "at_risk": short or late, "shipment": sh and {"id": sh.id, "status": sh.status, "code": sh.tracking_number}}


def _ctx_maps(db, bid):
    prods = {p.id: p for p in db.query(Product).options(joinedload(Product.inventory)).filter(Product.business_id == bid)}
    ships = {s.order_id: s for s in db.query(Shipment).join(Order, Shipment.order_id == Order.id).filter(Order.business_id == bid)}
    return prods, ships


@router.get("")
def list_orders(status: str = "", search: str = "", ctx: Ctx = Depends(current_ctx), db: Session = Depends(get_db)):
    prods, ships = _ctx_maps(db, ctx.business_id)
    rows = [_ser(db, o, prods, ships) for o in _load(db, ctx.business_id).order_by(Order.order_date.desc()).all()]
    counts = {s: sum(r["status"] == s for r in rows) for s in STATUSES}
    if status:
        rows = [r for r in rows if r["status"] == status]
    if search:
        rows = [r for r in rows if search.lower() in r["customer_name"].lower() or search == str(r["id"])]
    return {"items": rows, "counts": counts, "statuses": STATUSES}


@router.post("", status_code=201)
def create_order(body: OrderIn, ctx: Ctx = Depends(current_ctx), db: Session = Depends(get_db)):
    o = Order(business_id=ctx.business_id, customer_name=body.customer_name, status="New",
              estimated_completion=body.estimated_completion, order_date=utcnow())
    total, seen = 0.0, set()
    for it in body.items:
        if it.product_id in seen:
            raise HTTPException(422, "Produk yang sama tidak boleh dua kali dalam satu pesanan.")
        seen.add(it.product_id)
        p = get_owned(db, Product, it.product_id, ctx.business_id, label="Produk")
        o.items.append(OrderItem(product_id=p.id, quantity=it.quantity, unit_price=p.selling_price))
        total += it.quantity * f(p.selling_price)
    o.total_amount = total
    db.add(o); db.commit()
    prods, ships = _ctx_maps(db, ctx.business_id)
    return _ser(db, o, prods, ships)


@router.get("/{oid}")
def order_detail(oid: int, ctx: Ctx = Depends(current_ctx), db: Session = Depends(get_db)):
    o = get_owned(db, Order, oid, ctx.business_id, label="Pesanan")
    prods, ships = _ctx_maps(db, ctx.business_id)
    return {**_ser(db, o, prods, ships), "next_statuses": NEXT[o.status]}


@router.put("/{oid}")
def update_order(oid: int, body: OrderUpdate, ctx: Ctx = Depends(current_ctx), db: Session = Depends(get_db)):
    o = get_owned(db, Order, oid, ctx.business_id, label="Pesanan")
    if body.customer_name is not None:
        o.customer_name = body.customer_name
    if body.estimated_completion is not None:
        o.estimated_completion = body.estimated_completion
    if body.status and body.status != o.status:
        if body.status not in NEXT[o.status]:
            raise HTTPException(409, f"Status {o.status} tidak bisa langsung diubah ke {body.status}.")
        ship = db.query(Shipment).filter(Shipment.order_id == o.id).first()
        if body.status == "Shipped":  # stok keluar saat barang dikirim
            for i in o.items:
                p = db.get(Product, i.product_id)
                change_stock(db, p, -i.quantity, "sale", f"Pesanan #{o.id} dikirim ke {o.customer_name}")
        if body.status == "Ready to Ship" and not ship:
            db.add(Shipment(order_id=o.id, status="Ready"))
        if body.status == "Shipped" and ship and ship.status in ("Preparing", "Ready"):
            ship.status = "In Transit"
        if body.status == "Completed" and ship:
            ship.status = "Delivered"
        o.status = body.status
    db.commit()
    prods, ships = _ctx_maps(db, ctx.business_id)
    return {**_ser(db, o, prods, ships), "next_statuses": NEXT[o.status]}
