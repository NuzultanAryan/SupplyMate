from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session, joinedload

from ..database import get_db
from ..deps import Ctx, current_ctx, require_approver, require_manager
from ..models import Procurement, ProcurementItem, Product, Supplier, SupplierProduct
from ..services_stock import change_stock
from ..utils import f, get_owned

router = APIRouter(prefix="/api/procurements", tags=["procurement"])
STATUSES = ["Draft", "Pending Approval", "Approved", "Ordered", "Received", "Rejected"]


class ItemIn(BaseModel):
    product_id: int
    quantity: int = Field(gt=0, le=1_000_000)
    unit_price: float | None = Field(default=None, ge=0)


class ProcIn(BaseModel):
    supplier_id: int
    items: list[ItemIn] = Field(min_length=1)


def ser(db, p: Procurement):
    names = {x.id: x for x in db.query(Product).filter(Product.business_id == p.business_id)}
    sup = db.get(Supplier, p.supplier_id)
    return {"id": p.id, "supplier_id": p.supplier_id, "supplier_name": sup.name if sup else "-", "status": p.status,
            "total_cost": f(p.total_cost), "created_at": p.created_at.isoformat(), "created_by_agent": p.created_by_agent,
            "items": [{"product_id": i.product_id, "product_name": names[i.product_id].name if i.product_id in names else "?",
                       "unit": names[i.product_id].unit if i.product_id in names else "", "quantity": i.quantity,
                       "unit_price": f(i.unit_price), "subtotal": i.quantity * f(i.unit_price)} for i in p.items]}


def _fill(db, bid, p: Procurement, body: ProcIn):
    sup = get_owned(db, Supplier, body.supplier_id, bid, label="Supplier")
    p.supplier_id = sup.id
    p.items.clear()
    total, seen = 0.0, set()
    for it in body.items:
        if it.product_id in seen:
            raise HTTPException(422, "Produk yang sama tidak boleh dua kali.")
        seen.add(it.product_id)
        prod = get_owned(db, Product, it.product_id, bid, label="Produk")
        price = it.unit_price
        if price is None:
            offer = db.query(SupplierProduct).filter(SupplierProduct.supplier_id == sup.id, SupplierProduct.product_id == prod.id).first()
            price = f(offer.price) if offer and offer.price is not None else f(prod.purchase_price)
        p.items.append(ProcurementItem(product_id=prod.id, quantity=it.quantity, unit_price=price))
        total += it.quantity * price
    p.total_cost = total


def _get(db, ctx, pid) -> Procurement:
    return get_owned(db, Procurement, pid, ctx.business_id, label="Pengadaan")


@router.get("")
def list_procurements(status: str = "", ctx: Ctx = Depends(current_ctx), db: Session = Depends(get_db)):
    q = db.query(Procurement).options(joinedload(Procurement.items)).filter(Procurement.business_id == ctx.business_id)
    rows = [ser(db, p) for p in q.order_by(Procurement.created_at.desc(), Procurement.id.desc())]
    counts = {s: sum(r["status"] == s for r in rows) for s in STATUSES}
    return {"items": [r for r in rows if not status or r["status"] == status], "counts": counts, "statuses": STATUSES}


@router.post("", status_code=201)
def create(body: ProcIn, ctx: Ctx = Depends(require_manager), db: Session = Depends(get_db)):
    p = Procurement(business_id=ctx.business_id, supplier_id=body.supplier_id, status="Draft")
    _fill(db, ctx.business_id, p, body)
    db.add(p); db.commit()
    return ser(db, p)


@router.get("/{pid}")
def detail(pid: int, ctx: Ctx = Depends(current_ctx), db: Session = Depends(get_db)):
    return ser(db, _get(db, ctx, pid))


@router.put("/{pid}")
def edit(pid: int, body: ProcIn, ctx: Ctx = Depends(require_manager), db: Session = Depends(get_db)):
    p = _get(db, ctx, pid)
    if p.status != "Draft":
        raise HTTPException(409, "Hanya draft yang bisa diedit.")
    _fill(db, ctx.business_id, p, body)
    db.commit()
    return ser(db, p)


@router.delete("/{pid}")
def delete(pid: int, ctx: Ctx = Depends(require_manager), db: Session = Depends(get_db)):
    p = _get(db, ctx, pid)
    if p.status != "Draft":
        raise HTTPException(409, "Hanya draft yang bisa dihapus.")
    db.delete(p); db.commit()
    return {"deleted": pid}


def _move(db, p, allowed_from, to, guard_agent=False):
    if guard_agent and p.created_by_agent:
        raise HTTPException(409, "Pengadaan buatan AI harus diproses lewat Approval Center.")
    if p.status not in allowed_from:
        raise HTTPException(409, f"Status {p.status} tidak bisa diubah ke {to}.")
    p.status = to
    db.commit()
    return ser(db, p)


@router.post("/{pid}/submit")
def submit(pid: int, ctx: Ctx = Depends(require_manager), db: Session = Depends(get_db)):
    return _move(db, _get(db, ctx, pid), ("Draft",), "Pending Approval")


@router.post("/{pid}/approve")
def approve(pid: int, ctx: Ctx = Depends(require_approver), db: Session = Depends(get_db)):
    return _move(db, _get(db, ctx, pid), ("Pending Approval",), "Approved", guard_agent=True)


@router.post("/{pid}/reject")
def reject(pid: int, ctx: Ctx = Depends(require_approver), db: Session = Depends(get_db)):
    return _move(db, _get(db, ctx, pid), ("Pending Approval",), "Rejected", guard_agent=True)


@router.post("/{pid}/order")
def order(pid: int, ctx: Ctx = Depends(require_manager), db: Session = Depends(get_db)):
    return _move(db, _get(db, ctx, pid), ("Approved",), "Ordered")


@router.post("/{pid}/receive")
def receive(pid: int, ctx: Ctx = Depends(require_manager), db: Session = Depends(get_db)):
    p = _get(db, ctx, pid)
    if p.status != "Ordered":
        raise HTTPException(409, "Hanya pengadaan berstatus Ordered yang bisa diterima.")
    for i in p.items:  # status diubah dalam transaksi yang sama sehingga tidak bisa diterima dua kali
        change_stock(db, db.get(Product, i.product_id), i.quantity, "purchase", f"Penerimaan pengadaan #{p.id}")
    p.status = "Received"
    db.commit()
    return ser(db, p)
