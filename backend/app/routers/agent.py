import json

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..deps import Ctx, current_ctx
from ..models import AgentLog, AgentMessage, AgentSession, ApprovalRequest
from ..rate_limit import chat_limiter
from ..services_agent import KEYS, STEPS, mode, run_chat
from ..services_approvals import serialize

router = APIRouter(prefix="/api/agent", tags=["agent"])


class ChatIn(BaseModel):
    message: str = Field(min_length=2, max_length=2000)
    session_id: int | None = None


def _own_session(db, ctx, sid) -> AgentSession:
    s = db.get(AgentSession, sid)
    if not s or s.business_id != ctx.business_id or s.user_id != ctx.user.id:
        raise HTTPException(404, "Sesi tidak ditemukan.")
    return s


@router.get("/status")
def status(ctx: Ctx = Depends(current_ctx)):
    return {"mode": mode(), "model": settings.gemini_model if mode() == "live" else None,
            "label": "Terhubung ke model AI" if mode() == "live" else "Demo Mode: perencana berbasis aturan, belum terhubung ke model AI",
            "steps": [{"key": k, "label": l} for k, l in STEPS]}


@router.post("/chat")
def chat(body: ChatIn, ctx: Ctx = Depends(current_ctx)):
    if settings.rate_limit_enabled:
        chat_limiter.check(f"user:{ctx.user.id}", "Batas permintaan AI sementara tercapai. Tunggu sebentar lalu coba lagi.")
    bid, uid = ctx.business_id, ctx.user.id

    def stream():
        try:
            for ev in run_chat(bid, uid, body.message, body.session_id):
                yield json.dumps(ev, default=str) + "\n"
        except Exception:  # noqa: BLE001
            yield json.dumps({"type": "error", "message": "Terjadi kesalahan pada agent."}) + "\n"
    return StreamingResponse(stream(), media_type="application/x-ndjson", headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"})


@router.get("/sessions")
def sessions(ctx: Ctx = Depends(current_ctx), db: Session = Depends(get_db)):
    rows = (db.query(AgentSession).filter(AgentSession.business_id == ctx.business_id, AgentSession.user_id == ctx.user.id)
            .order_by(AgentSession.id.desc()).limit(30).all())
    return [{"id": s.id, "title": s.session_title, "created_at": s.created_at.isoformat()} for s in rows]


@router.get("/sessions/{sid}")
def session_detail(sid: int, ctx: Ctx = Depends(current_ctx), db: Session = Depends(get_db)):
    s = _own_session(db, ctx, sid)
    msgs = db.query(AgentMessage).filter(AgentMessage.session_id == sid).order_by(AgentMessage.id).all()
    logs = db.query(AgentLog).filter(AgentLog.session_id == sid).order_by(AgentLog.id).all()
    aps = db.query(ApprovalRequest).filter(ApprovalRequest.session_id == sid).order_by(ApprovalRequest.id).all()
    return {"id": s.id, "title": s.session_title,
            "messages": [{"id": m.id, "role": m.role, "content": m.content, "meta": m.meta, "created_at": m.created_at.isoformat()} for m in msgs],
            "logs": [{"id": l.id, "tool_name": l.tool_name, "status": l.execution_status, "created_at": l.created_at.isoformat()} for l in logs],
            "approvals": [serialize(db, a) for a in aps]}


@router.get("/logs")
def logs(session_id: int | None = None, limit: int = 100, ctx: Ctx = Depends(current_ctx), db: Session = Depends(get_db)):
    q = (db.query(AgentLog, AgentSession).join(AgentSession, AgentLog.session_id == AgentSession.id)
         .filter(AgentSession.business_id == ctx.business_id))
    if session_id:
        q = q.filter(AgentLog.session_id == session_id)
    rows = q.order_by(AgentLog.id.desc()).limit(min(limit, 500)).all()
    return [{"id": l.id, "session_id": l.session_id, "tool_name": l.tool_name, "status": l.execution_status,
             "input": l.input_data, "output_summary": (l.output_data or {}).get("summary") or (l.output_data or {}).get("error"),
             "created_at": l.created_at.isoformat()} for l, _ in rows]
