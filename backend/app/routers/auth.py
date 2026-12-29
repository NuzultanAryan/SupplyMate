from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..deps import APPROVER_ROLES, Ctx, current_ctx
from ..models import Business, User
from ..rate_limit import client_ip, login_limiter, register_limiter
from ..schemas import LoginIn, MeOut, RegisterIn, TokenOut
from ..security import create_token, hash_password, verify_password

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _me(user: User, biz: Business) -> MeOut:
    return MeOut.model_validate({"user": user, "business": biz, "can_approve": user.role in APPROVER_ROLES},
                                from_attributes=True)


@router.post("/register", response_model=TokenOut, status_code=201)
def register(body: RegisterIn, request: Request, db: Session = Depends(get_db)):
    if settings.rate_limit_enabled:
        register_limiter.check(client_ip(request), "Terlalu banyak percobaan registrasi. Coba lagi sebentar.")
    email = body.email.lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status.HTTP_409_CONFLICT, "Email sudah terdaftar.")
    user = User(name=body.name, email=email, password_hash=hash_password(body.password), role="owner")
    db.add(user)
    db.flush()
    biz = Business(owner_id=user.id, business_name=body.business_name, business_type=body.business_type)
    db.add(biz)
    db.flush()
    user.business_id = biz.id
    db.commit()
    return TokenOut(access_token=create_token(user.id), me=_me(user, biz))


@router.post("/login", response_model=TokenOut)
def login(body: LoginIn, request: Request, db: Session = Depends(get_db)):
    if settings.rate_limit_enabled:
        login_limiter.check(client_ip(request), "Terlalu banyak percobaan login. Tunggu 1 menit lalu coba lagi.")
    user = db.query(User).filter(User.email == body.email.lower()).first()
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Email atau kata sandi salah.")
    biz = db.get(Business, user.business_id) if user.business_id else db.query(Business).filter(Business.owner_id == user.id).first()
    return TokenOut(access_token=create_token(user.id), me=_me(user, biz))


@router.get("/me", response_model=MeOut)
def me(ctx: Ctx = Depends(current_ctx)):
    return _me(ctx.user, ctx.business)
