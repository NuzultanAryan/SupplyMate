"""Perubahan stok terpusat: setiap perubahan selalu menulis inventory_movements."""
from fastapi import HTTPException
from sqlalchemy.orm import Session

from .models import Inventory, InventoryMovement, Product


def change_stock(db: Session, product: Product, delta: int, movement_type: str, description: str) -> int:
    inv = product.inventory or Inventory(product_id=product.id, quantity=0)
    if product.inventory is None:
        db.add(inv)
        product.inventory = inv
    if inv.quantity + delta < 0:
        raise HTTPException(409, f"Stok {product.name} tidak cukup (tersedia {inv.quantity} {product.unit}, diminta {-delta}).")
    inv.quantity += delta
    db.add(InventoryMovement(product_id=product.id, movement_type=movement_type, quantity=delta, description=description))
    return inv.quantity
