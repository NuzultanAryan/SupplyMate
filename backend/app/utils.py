from datetime import datetime, timezone

from fastapi import HTTPException


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def f(x) -> float:
    return float(x) if x is not None else 0.0


def get_owned(db, model, obj_id: int, business_id: int, field: str = "business_id", label: str = "Data"):
    """Ambil objek milik bisnis; 404 bila tidak ada ATAU milik bisnis lain (tidak membocorkan keberadaan)."""
    obj = db.get(model, obj_id)
    if not obj or getattr(obj, field) != business_id:
        raise HTTPException(404, f"{label} tidak ditemukan.")
    return obj


def rp(n: float) -> str:
    return "Rp" + f"{int(round(n)):,}".replace(",", ".")


def fo(x):
    return None if x is None else float(x)
