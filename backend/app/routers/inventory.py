from collections import defaultdict
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session, joinedload

from ..database import get_db
from ..deps import Ctx, current_ctx, require_manager
from ..models import (Inventory, InventoryMovement, OrderItem, Procurement, ProcurementItem, Product,
                      Supplier, SupplierProduct)
from ..services_stock import change_stock
from ..stock import stock_status
from ..utils import f, fo, get_owned, utcnow

router = APIRouter(prefix="/api/inventory", tags=["inventory"])


class ProductIn(BaseModel):
    sku: str = Field(min_length=1, max_length=40, pattern=r"^[A-Za-z0-9._-]+$")
    name: str = Field(min_length=1, max_length=160)
    category: str = Field(default="Umum", max_length=80)
    unit: str = Field(default="pcs", min_length=1, max_length=20)
    purchase_price: float = Field(default=0, ge=0)
    selling_price: float = Field(default=0, ge=0)
    minimum_stock: int = Field(default=0, ge=0)
    quantity: int = Field(default=0, ge=0, description="Stok awal (hanya saat tambah produk)")


class AdjustIn(BaseModel):
    delta: int = Field(description="Positif = tambah, negatif = kurangi")
    reason: str = Field(min_length=3, max_length=200)


def ser(p: Product) -> dict:
    qty = p.inventory.quantity if p.inventory else 0
    return {"id": p.id, "sku": p.sku, "name": p.name, "category": p.category, "unit": p.unit,
            "purchase_price": f(p.purchase_price), "selling_price": f(p.selling_price),
            "minimum_stock": p.minimum_stock, "quantity": qty, "status": stock_status(qty, p.minimum_stock),
            "updated_at": p.updated_at.isoformat() if p.updated_at else None}


def _dup_sku(db, bid, sku, exclude=None):
    q = db.query(Product).filter(Product.business_id == bid, Product.sku == sku)
    if exclude:
        q = q.filter(Product.id != exclude)
    if q.first():
        raise HTTPException(409, f"SKU {sku} sudah dipakai produk lain.")


@router.get("")
def list_products(search: str = "", category: str = "", status: str = "", sort: str = "name", dir: str = "asc",
                  ctx: Ctx = Depends(current_ctx), db: Session = Depends(get_db)):
    rows = [ser(p) for p in db.query(Product).options(joinedload(Product.inventory))
            .filter(Product.business_id == ctx.business_id).all()]
    if search:
        s = search.lower()
        rows = [r for r in rows if s in r["name"].lower() or s in r["sku"].lower()]
    if category:
        rows = [r for r in rows if r["category"] == category]
    if status:
        rows = [r for r in rows if r["status"] == status]
    key = sort if sort in ("name", "sku", "category", "quantity", "status", "minimum_stock") else "name"
    rows.sort(key=lambda r: (str(r[key]).lower() if isinstance(r[key], str) else r[key]), reverse=dir == "desc")
    allp = [ser(p) for p in db.query(Product).options(joinedload(Product.inventory)).filter(Product.business_id == ctx.business_id)]
    return {"items": rows, "categories": sorted({r["category"] for r in allp}),
            "summary": {"total_products": len(allp), "low_stock": sum(r["status"] == "Low Stock" for r in allp),
                        "out_of_stock": sum(r["status"] == "Out of Stock" for r in allp),
                        "overstock": sum(r["status"] == "Overstock" for r in allp),
                        "inventory_value": sum(r["quantity"] * r["purchase_price"] for r in allp),
                        "skus_in_stock": sum(r["quantity"] > 0 for r in allp)}}


@router.get("/movement-chart")
def movement_chart(days: int = Query(30, ge=1, le=365), ctx: Ctx = Depends(current_ctx), db: Session = Depends(get_db)):
    since = utcnow() - timedelta(days=days)
    rows = (db.query(InventoryMovement).join(Product, InventoryMovement.product_id == Product.id)
            .filter(Product.business_id == ctx.business_id, InventoryMovement.created_at >= since).all())
    agg = defaultdict(lambda: {"masuk": 0, "keluar": 0})
    for m in rows:
        d = m.created_at.date().isoformat()
        agg[d]["masuk" if m.quantity > 0 else "keluar"] += abs(m.quantity)
    return [{"date": k, **v} for k, v in sorted(agg.items())]


@router.post("", status_code=201)
def create_product(body: ProductIn, ctx: Ctx = Depends(current_ctx), db: Session = Depends(get_db)):
    _dup_sku(db, ctx.business_id, body.sku)
    p = Product(business_id=ctx.business_id, **body.model_dump(exclude={"quantity"}))
    p.inventory = Inventory(quantity=0)
    db.add(p); db.flush()
    if body.quantity:
        change_stock(db, p, body.quantity, "adjustment", "Stok awal produk baru")
    db.commit(); db.refresh(p)
    return ser(p)


@router.get("/{pid}")
def product_detail(pid: int, ctx: Ctx = Depends(current_ctx), db: Session = Depends(get_db)):
    p = get_owned(db, Product, pid, ctx.business_id, label="Produk")
    moves = (db.query(InventoryMovement).filter(InventoryMovement.product_id == pid)
             .order_by(InventoryMovement.created_at.desc(), InventoryMovement.id.desc()).limit(50).all())
    offers = (db.query(SupplierProduct, Supplier).join(Supplier, SupplierProduct.supplier_id == Supplier.id)
              .filter(SupplierProduct.product_id == pid).all())
    return {**ser(p),
            "movements": [{"id": m.id, "type": m.movement_type, "quantity": m.quantity, "description": m.description,
                           "created_at": m.created_at.isoformat()} for m in moves],
            "suppliers": [{"supplier_id": s.id, "name": s.name, "price": fo(o.price), "lead_time_days": o.lead_time_days} for o, s in offers]}


@router.put("/{pid}")
def update_product(pid: int, body: ProductIn, ctx: Ctx = Depends(current_ctx), db: Session = Depends(get_db)):
    p = get_owned(db, Product, pid, ctx.business_id, label="Produk")
    _dup_sku(db, ctx.business_id, body.sku, exclude=pid)
    for k, v in body.model_dump(exclude={"quantity"}).items():
        setattr(p, k, v)
    db.commit(); db.refresh(p)
    return ser(p)


@router.post("/{pid}/adjust")
def adjust(pid: int, body: AdjustIn, ctx: Ctx = Depends(current_ctx), db: Session = Depends(get_db)):
    if body.delta == 0:
        raise HTTPException(422, "Perubahan stok tidak boleh 0.")
    p = get_owned(db, Product, pid, ctx.business_id, label="Produk")
    change_stock(db, p, body.delta, "adjustment", f"{body.reason} (oleh {ctx.user.name})")
    db.commit(); db.refresh(p)
    return ser(p)


@router.delete("/{pid}")
def delete_product(pid: int, ctx: Ctx = Depends(require_manager), db: Session = Depends(get_db)):
    p = get_owned(db, Product, pid, ctx.business_id, label="Produk")
    if db.query(OrderItem).filter(OrderItem.product_id == pid).first() or \
            db.query(ProcurementItem).filter(ProcurementItem.product_id == pid).first():
        raise HTTPException(409, "Produk sudah dipakai pada pesanan atau pengadaan, jadi tidak bisa dihapus.")
    db.query(SupplierProduct).filter(SupplierProduct.product_id == pid).delete()
    db.query(InventoryMovement).filter(InventoryMovement.product_id == pid).delete()
    db.delete(p); db.commit()
    return {"deleted": pid}
