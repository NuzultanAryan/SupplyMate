from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import Ctx, current_ctx, require_approver
from ..models import ApprovalRequest
from ..services_approvals import edit_action, process_approval, reject_action, serialize
from ..utils import get_owned

router = APIRouter(prefix="/api/approvals", tags=["approvals"])


class EditItem(BaseModel):
    product_id: int
    quantity: int = Field(gt=0, le=1_000_000)
    unit_price: float | None = Field(default=None, ge=0)


class EditIn(BaseModel):
    items: list[EditItem] | None = None
    recommended_minimum: int | None = Field(default=None, ge=0, le=1_000_000)


class RejectIn(BaseModel):
    reason: str | None = Field(default=None, max_length=300)


def _get(db, ctx, rid):
    return get_owned(db, ApprovalRequest, rid, ctx.business_id, label="Permintaan persetujuan")


@router.get("")
def list_approvals(status: str = "", session_id: int | None = None, ctx: Ctx = Depends(current_ctx), db: Session = Depends(get_db)):
    q = db.query(ApprovalRequest).filter(ApprovalRequest.business_id == ctx.business_id)
    if status:
        q = q.filter(ApprovalRequest.status.in_(status.split(",")))
    if session_id:
        q = q.filter(ApprovalRequest.session_id == session_id)
    rows = q.order_by(ApprovalRequest.created_at.desc(), ApprovalRequest.id.desc()).all()
    return {"items": [serialize(db, r) for r in rows], "can_approve": ctx.user.role in ("owner", "manager"),
            "pending_count": db.query(ApprovalRequest).filter(ApprovalRequest.business_id == ctx.business_id, ApprovalRequest.status == "pending").count()}


@router.post("/{rid}/approve")
def approve(rid: int, ctx: Ctx = Depends(require_approver), db: Session = Depends(get_db)):
    return process_approval(db, _get(db, ctx, rid), ctx.user)


@router.post("/{rid}/reject")
def reject(rid: int, body: RejectIn | None = None, ctx: Ctx = Depends(require_approver), db: Session = Depends(get_db)):
    r = _get(db, ctx, rid)
    reject_action(db, r, ctx.user, body.reason if body else None)
    return serialize(db, r)


@router.put("/{rid}/edit")
def edit(rid: int, body: EditIn, ctx: Ctx = Depends(require_approver), db: Session = Depends(get_db)):
    r = _get(db, ctx, rid)
    edit_action(
        db,
        r,
        ctx.user,
        [i.model_dump() for i in body.items] if body.items else None,
        body.recommended_minimum,
    )
    return serialize(db, r)
