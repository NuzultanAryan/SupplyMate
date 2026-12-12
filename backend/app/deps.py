"""Dependency autentikasi, RBAC, dan isolasi tenant (business_id)."""
from dataclasses import dataclass

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from .database import get_db
from .models import Business, User
from .security import decode_token

bearer = HTTPBearer(auto_error=False)
APPROVER_ROLES = {"owner", "manager"}
MANAGER_ROLES = ("owner", "manager")


@dataclass
class Ctx:
    user: User
    business: Business

    @property
    def business_id(self) -> int:
        return self.business.id


def current_ctx(cred: HTTPAuthorizationCredentials | None = Depends(bearer), db: Session = Depends(get_db)) -> Ctx:
    err = HTTPException(status.HTTP_401_UNAUTHORIZED, "Sesi tidak valid. Silakan masuk kembali.")
    if not cred:
        raise err
    uid = decode_token(cred.credentials)
    user = db.get(User, uid) if uid else None
    if not user:
        raise err
    biz = db.get(Business, user.business_id) if user.business_id else \
        db.query(Business).filter(Business.owner_id == user.id).first()
    if not biz:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Akun belum terhubung ke bisnis.")
    return Ctx(user, biz)


def require_roles(*roles: str):
    def checker(ctx: Ctx = Depends(current_ctx)) -> Ctx:
        if ctx.user.role not in roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Anda tidak memiliki izin untuk tindakan ini.")
        return ctx
    return checker


require_manager = require_roles(*MANAGER_ROLES)
require_approver = require_roles(*APPROVER_ROLES)
require_owner = require_roles("owner")
