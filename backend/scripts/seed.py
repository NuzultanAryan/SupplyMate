"""Seed data DEMO (simulasi, bukan transaksi nyata). Jalankan: python -m scripts.seed
Aman dijalankan berulang: bagian yang sudah ada dilewati, bagian yang belum ada ditambahkan.
Skenario demo: Kopi Arabika di bawah minimum -> satu pesanan tidak bisa dipenuhi; beberapa supplier
dengan harga & lead time berbeda; pengiriman berstatus Preparing/Ready/In Transit/Delayed/Delivered."""
from datetime import datetime, timedelta, timezone

from app.database import Base, SessionLocal, engine
from app.models import (Business, Inventory, InventoryMovement, Order, OrderItem, Procurement, ProcurementItem,
                        Product, Shipment, Supplier, SupplierProduct, User)
from app.security import hash_password

DEMO_EMAIL = "demo@supplymate.id"

PRODUCTS = [  # sku, nama, kategori, satuan, harga beli, harga jual, min stok, stok
    ("KOP-ARB", "Kopi Arabika", "Bahan Baku", "kg", 120000, 150000, 20, 8),
    ("SUS-UHT", "Susu UHT", "Bahan Baku", "liter", 18000, 22000, 40, 35),
    ("GUL-ARN", "Gula Aren", "Bahan Baku", "kg", 32000, 40000, 15, 40),
    ("COK-BUB", "Cokelat Bubuk", "Bahan Baku", "kg", 85000, 100000, 10, 12),
    ("CUP-PLS", "Cup Plastik", "Kemasan", "pcs", 450, 600, 500, 320),
    ("TUT-CUP", "Tutup Cup", "Kemasan", "pcs", 150, 250, 500, 1800),
    ("SIR-VAN", "Sirup Vanilla", "Bahan Baku", "botol", 55000, 70000, 6, 9),
]
SUPPLIERS = {  # nama -> [(sku, harga, lead time hari)]
    "Supplier Bahan Baku A (DEMO)": [("KOP-ARB", 118000, 3), ("GUL-ARN", 31000, 2), ("COK-BUB", 84000, 4)],
    "Supplier Kemasan B (DEMO)": [("CUP-PLS", 430, 2), ("TUT-CUP", 140, 2)],
    "Supplier Minuman dan Susu (DEMO)": [("SUS-UHT", 17500, 1), ("SIR-VAN", 54000, 3), ("KOP-ARB", 125000, 1)],
}
# customer, status order, [(sku, qty)], hari lalu, status kirim | None, kurir
ORDERS = [
    ("Kafe Senja (DEMO)", "Processing", [("KOP-ARB", 10), ("CUP-PLS", 200)], 1, None, None),  # stok kopi kurang
    ("Warung Kopi Laras (DEMO)", "New", [("SUS-UHT", 20), ("GUL-ARN", 5)], 0, None, None),
    ("Bakery Mawar (DEMO)", "Shipped", [("COK-BUB", 3)], 3, "In Transit", "Kurir Demo A"),
    ("Cafe Lereng (DEMO)", "Shipped", [("SIR-VAN", 2)], 4, "In Transit", "Kurir Demo B"),
    ("Toko Bu Wati (DEMO)", "Shipped", [("GUL-ARN", 6)], 5, "Delayed", "Kurir Demo A"),
    ("Resto Nusantara (DEMO)", "Ready to Ship", [("GUL-ARN", 8)], 2, "Ready", "Kurir Demo B"),
    ("Kedai Pagi (DEMO)", "Completed", [("TUT-CUP", 300)], 9, "Delivered", "Kurir Demo A"),
    ("Kantin Kampus (DEMO)", "Completed", [("CUP-PLS", 100), ("SUS-UHT", 10)], 12, "Delivered", "Kurir Demo B"),
    ("Bistro Hijau (DEMO)", "Processing", [("SIR-VAN", 1)], 1, "Preparing", "Kurir Demo A"),
]


def _ensure_master(db):
    user = db.query(User).filter(User.email == DEMO_EMAIL).first()
    if user:
        biz = db.query(Business).filter(Business.owner_id == user.id).first()
        user.business_id = user.business_id or biz.id
        return biz
    user = User(name="Pemilik Demo", email=DEMO_EMAIL, password_hash=hash_password("demo12345"), role="owner")
    db.add(user); db.flush()
    biz = Business(owner_id=user.id, business_name="Kedai Kopi Demo (DATA SIMULASI)", is_demo=True,
                   address="Temanggung, Jawa Tengah")
    db.add(biz); db.flush()
    user.business_id = biz.id
    for sku, name, cat, unit, buy, sell, mn, qty in PRODUCTS:
        p = Product(business_id=biz.id, sku=sku, name=name, category=cat, unit=unit,
                    purchase_price=buy, selling_price=sell, minimum_stock=mn)
        p.inventory = Inventory(quantity=qty)
        db.add(p); db.flush()
        db.add(InventoryMovement(product_id=p.id, movement_type="adjustment", quantity=qty,
                                 description="Saldo awal (data demo)"))
    by_sku = {p.sku: p for p in db.query(Product).filter(Product.business_id == biz.id)}
    for sname, offers in SUPPLIERS.items():
        s = Supplier(business_id=biz.id, name=sname, contact_person="Kontak Demo", phone="0800-0000-000")
        db.add(s); db.flush()
        for sku, price, lead in offers:
            db.add(SupplierProduct(supplier_id=s.id, product_id=by_sku[sku].id, price=price,
                                   lead_time_days=lead, availability="available"))
    return biz


def _ensure_ops(db, biz):
    prods = {p.sku: p for p in db.query(Product).filter(Product.business_id == biz.id)}
    for sku, *_rest in PRODUCTS:  # produk demo lama mungkin punya harga jual 0
        sell = next(r[5] for r in PRODUCTS if r[0] == sku)
        if sku in prods and float(prods[sku].selling_price) == 0:
            prods[sku].selling_price = sell
    if db.query(Order).filter(Order.business_id == biz.id).count() == 0:
        now = datetime.now(timezone.utc)
        for i, (cust, status, items, days_ago, ship, courier) in enumerate(ORDERS):
            when = now - timedelta(days=days_ago, hours=i)
            o = Order(business_id=biz.id, customer_name=cust, status=status, order_date=when, created_at=when,
                      estimated_completion=when + timedelta(days=3))
            total = 0.0
            for sku, qty in items:
                price = float(prods[sku].selling_price)
                o.items.append(OrderItem(product_id=prods[sku].id, quantity=qty, unit_price=price))
                total += qty * price
            o.total_amount = total
            db.add(o); db.flush()
            if ship:
                db.add(Shipment(order_id=o.id, courier=courier, tracking_number=f"SM-{1020 + i}", status=ship,
                                estimated_delivery=now + timedelta(days=1 if ship != "Delivered" else -1),
                                created_at=when))
    if db.query(Procurement).filter(Procurement.business_id == biz.id).count() == 0:
        sup = {s.name: s for s in db.query(Supplier).filter(Supplier.business_id == biz.id)}
        for sname, status, sku, qty, price in [
            ("Supplier Minuman dan Susu (DEMO)", "Ordered", "SUS-UHT", 50, 17500),
            ("Supplier Bahan Baku A (DEMO)", "Draft", "KOP-ARB", 20, 118000),
        ]:
            pr = Procurement(business_id=biz.id, supplier_id=sup[sname].id, status=status, total_cost=qty * price)
            pr.items.append(ProcurementItem(product_id=prods[sku].id, quantity=qty, unit_price=price))
            db.add(pr)


def run():
    Base.metadata.create_all(bind=engine)  # aman jika migrasi sudah dijalankan
    db = SessionLocal()
    biz = _ensure_master(db)
    _ensure_ops(db, biz)
    db.commit()
    print(f"Seed selesai. Login demo: {DEMO_EMAIL} / demo12345")


if __name__ == "__main__":
    run()
