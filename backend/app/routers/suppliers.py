from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import Ctx, current_ctx, require_manager
from ..models import Procurement, Product, Supplier, SupplierProduct
from ..utils import f, fo, get_owned

router = APIRouter(prefix="/api/suppliers", tags=["suppliers"])


class OfferIn(BaseModel):
    product_id: int
    price: float | None = Field(default=None, ge=0)
    lead_time_days: int | None = Field(default=None, ge=0, le=365)
    availability: str | None = Field(default=None, max_length=30)


class SupplierIn(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    contact_person: str | None = Field(default=None, max_length=120)
    phone: str | None = Field(default=None, max_length=40)
    email: EmailStr | None = None
    address: str | None = None
    notes: str | None = None
    offers: list[OfferIn] = []


def _offers(db, sid):
    rows = (db.query(SupplierProduct, Product).join(Product, SupplierProduct.product_id == Product.id)
            .filter(SupplierProduct.supplier_id == sid).all())
    return [{"product_id": p.id, "product_name": p.name, "unit": p.unit, "price": fo(o.price),
             "lead_time_days": o.lead_time_days, "availability": o.availability} for o, p in rows]


def _ser(db, s: Supplier, detail=False):
    procs = db.query(Procurement).filter(Procurement.supplier_id == s.id).order_by(Procurement.created_at.desc()).all()
    d = {"id": s.id, "name": s.name, "contact_person": s.contact_person, "phone": s.phone, "email": s.email,
         "address": s.address, "notes": s.notes, "offers": _offers(db, s.id), "procurement_count": len(procs),
         "received_count": sum(p.status == "Received" for p in procs)}
    if detail:
        d["procurements"] = [{"id": p.id, "status": p.status, "total_cost": f(p.total_cost),
                              "created_at": p.created_at.isoformat()} for p in procs]
    return d


def _save_offers(db, bid, sid, offers):
    seen = set()
    for o in offers:
        if o.product_id in seen:
            raise HTTPException(422, "Produk yang sama tidak boleh dua kali dalam satu supplier.")
        seen.add(o.product_id)
        get_owned(db, Product, o.product_id, bid, label="Produk")
    db.query(SupplierProduct).filter(SupplierProduct.supplier_id == sid).delete()
    for o in offers:
        db.add(SupplierProduct(supplier_id=sid, **o.model_dump()))


@router.get("")
def list_suppliers(ctx: Ctx = Depends(current_ctx), db: Session = Depends(get_db)):
    return [_ser(db, s) for s in db.query(Supplier).filter(Supplier.business_id == ctx.business_id).order_by(Supplier.name)]


@router.get("/compare")
def compare(product_id: int = Query(...), ctx: Ctx = Depends(current_ctx), db: Session = Depends(get_db)):
    p = get_owned(db, Product, product_id, ctx.business_id, label="Produk")
    rows = (db.query(SupplierProduct, Supplier).join(Supplier, SupplierProduct.supplier_id == Supplier.id)
            .filter(Supplier.business_id == ctx.business_id, SupplierProduct.product_id == product_id).all())
    offers = [{"supplier_id": s.id, "supplier_name": s.name, "price": fo(o.price),
               "lead_time_days": o.lead_time_days, "availability": o.availability} for o, s in rows]
    priced = [o for o in offers if o["price"] is not None]
    timed = [o for o in offers if o["lead_time_days"] is not None]
    return {"product": {"id": p.id, "name": p.name, "unit": p.unit}, "offers": offers,
            "cheapest_supplier_id": min(priced, key=lambda o: o["price"])["supplier_id"] if len(priced) >= 2 else None,
            "fastest_supplier_id": min(timed, key=lambda o: o["lead_time_days"])["supplier_id"] if len(timed) >= 2 else None,
            "note": "Penanda termurah/tercepat hanya muncul bila ada minimal 2 supplier dengan data lengkap."}


@router.post("", status_code=201)
def create_supplier(body: SupplierIn, ctx: Ctx = Depends(require_manager), db: Session = Depends(get_db)):
    s = Supplier(business_id=ctx.business_id, **body.model_dump(exclude={"offers"}))
    db.add(s); db.flush()
    _save_offers(db, ctx.business_id, s.id, body.offers)
    db.commit()
    return _ser(db, s)


@router.get("/{sid}")
def detail(sid: int, ctx: Ctx = Depends(current_ctx), db: Session = Depends(get_db)):
    return _ser(db, get_owned(db, Supplier, sid, ctx.business_id, label="Supplier"), detail=True)


@router.put("/{sid}")
def update_supplier(sid: int, body: SupplierIn, ctx: Ctx = Depends(require_manager), db: Session = Depends(get_db)):
    s = get_owned(db, Supplier, sid, ctx.business_id, label="Supplier")
    for k, v in body.model_dump(exclude={"offers"}).items():
        setattr(s, k, v)
    _save_offers(db, ctx.business_id, s.id, body.offers)
    db.commit()
    return _ser(db, s)


@router.delete("/{sid}")
def delete_supplier(sid: int, ctx: Ctx = Depends(require_manager), db: Session = Depends(get_db)):
    s = get_owned(db, Supplier, sid, ctx.business_id, label="Supplier")
    if db.query(Procurement).filter(Procurement.supplier_id == sid).first():
        raise HTTPException(409, "Supplier punya riwayat pengadaan, jadi tidak bisa dihapus.")
    db.query(SupplierProduct).filter(SupplierProduct.supplier_id == sid).delete()
    db.delete(s); db.commit()
    return {"deleted": sid}
