"""Aturan status stok (satu sumber kebenaran, dipakai dashboard, inventory, dan AI tools)."""
OVERSTOCK_FACTOR = 3  # stok > 3x minimum dianggap Overstock


def stock_status(qty: int, minimum: int) -> str:
    if qty <= 0:
        return "Out of Stock"
    if qty < minimum:
        return "Low Stock"
    if minimum > 0 and qty > minimum * OVERSTOCK_FACTOR:
        return "Overstock"
    return "In Stock"
