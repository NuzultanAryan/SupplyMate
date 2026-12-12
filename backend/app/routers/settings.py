from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import Ctx, current_ctx, require_manager, require_owner
from ..models import User
from ..security import hash_password

router = APIRouter(prefix="/api/settings", tags=["settings"])


class BizIn(BaseModel):
    business_name: str = Field(min_length=2, max_length=160)
    business_type: str = Field(default="food_beverage", max_length=60)
    address: str | None = None


class MemberIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)
    role: str = Field(pattern="^(manager|staff)$")


def _members(db, bid):
    return [{"id": u.id, "name": u.name, "email": u.email, "role": u.role}
            for u in db.query(User).filter(User.business_id == bid).order_by(User.id)]


@router.get("")
def get_settings(ctx: Ctx = Depends(current_ctx), db: Session = Depends(get_db)):
    b = ctx.business
    return {"business": {"business_name": b.business_name, "business_type": b.business_type, "address": b.address,
                         "is_demo": b.is_demo}, "members": _members(db, b.id), "me": ctx.user.id}


@router.put("/business")
def update_business(body: BizIn, ctx: Ctx = Depends(require_manager), db: Session = Depends(get_db)):
    for k, v in body.model_dump().items():
        setattr(ctx.business, k, v)
    db.commit()
    return get_settings(ctx, db)


@router.post("/team", status_code=201)
def add_member(body: MemberIn, ctx: Ctx = Depends(require_owner), db: Session = Depends(get_db)):
    if db.query(User).filter(User.email == body.email.lower()).first():
        raise HTTPException(409, "Email sudah terdaftar.")
    db.add(User(name=body.name, email=body.email.lower(), password_hash=hash_password(body.password),
                role=body.role, business_id=ctx.business_id))
    db.commit()
    return {"members": _members(db, ctx.business_id)}


@router.delete("/team/{uid}")
def remove_member(uid: int, ctx: Ctx = Depends(require_owner), db: Session = Depends(get_db)):
    u = db.get(User, uid)
    if not u or u.business_id != ctx.business_id or u.id == ctx.user.id:
        raise HTTPException(404, "Anggota tidak ditemukan.")
    db.delete(u); db.commit()
    return {"members": _members(db, ctx.business_id)}
