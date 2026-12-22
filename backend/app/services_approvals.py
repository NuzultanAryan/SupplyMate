"""Human-in-the-loop: approve_action -> execute_approved_action -> verify_execution.
Fungsi-fungsi ini HANYA dipanggil dari endpoint yang dilindungi role approver (bukan dari AI)."""
from fastapi import HTTPException
from sqlalchemy.orm import Session

from .agent_tools import ToolError
from .models import AgentLog, ApprovalRequest, Procurement, ProcurementItem, Product, Supplier, User
from .utils import f, utcnow


def _log(db: Session, req: ApprovalRequest, tool: str, inp: dict, out: dict, status: str):
    if req.session_id:  # jejak audit untuk sesi agent yang memicu permintaan ini
        db.add(AgentLog(session_id=req.session_id, tool_name=tool, input_data=inp, output_data=out, execution_status=status))
        db.commit()


def serialize(db: Session, r: ApprovalRequest) -> dict:
    approver = db.get(User, r.approved_by) if r.approved_by else None
    p = r.action_payload or {}
    return {"id": r.id, "action_type": r.action_type, "status": r.status, "requested_by": r.requested_by, "reasoning": r.reasoning,
            "payload": p, "session_id": r.session_id, "approved_by": approver.name if approver else None,
            "approved_at": r.approved_at.isoformat() if r.approved_at else None,
            "executed_at": r.executed_at.isoformat() if r.executed_at else None, "execution_result": r.execution_result,
            "created_at": r.created_at.isoformat()}


def approve_action(db: Session, req: ApprovalRequest, user: User):
    updated = (db.query(ApprovalRequest).filter(ApprovalRequest.id == req.id, ApprovalRequest.status == "pending")
               .update({"status": "approved", "approved_by": user.id, "approved_at": utcnow()}))
    if updated != 1:  # atomik: dua klik/permintaan bersamaan tidak bisa sama-sama lolos
        db.rollback()
        raise HTTPException(409, f"Permintaan ini sudah berstatus {req.status} dan tidak bisa disetujui lagi.")
    db.commit(); db.refresh(req)
    _log(db, req, "approve_action", {"approval_id": req.id, "approved_by": user.name}, {"status": "approved"}, "success")


def _revalidate(db: Session, req: ApprovalRequest):
    p = req.action_payload
    proc = db.get(Procurement, p.get("procurement_id"))
    if not proc or proc.business_id != req.business_id:
        raise ToolError("Draft pengadaan tidak ditemukan.")
    if proc.status != "Pending Approval":
        raise ToolError(f"Pengadaan #{proc.id} berstatus {proc.status}, bukan Pending Approval.")
    sup = db.get(Supplier, p.get("supplier_id"))
    if not sup or sup.business_id != req.business_id:
        raise ToolError("Supplier tidak valid.")
    if not p.get("items"):
        raise ToolError("Tidak ada item untuk dipesan.")
    for it in p["items"]:
        prod = db.get(Product, it["product_id"])
        if not prod or prod.business_id != req.business_id or int(it["quantity"]) <= 0 or float(it["unit_price"]) < 0:
            raise ToolError(f"Item {it.get('product_name', it['product_id'])} tidak valid.")
    return proc


def execute_approved_action(db: Session, req: ApprovalRequest):
    claimed = (db.query(ApprovalRequest).filter(ApprovalRequest.id == req.id, ApprovalRequest.status == "approved",
                                                ApprovalRequest.executed_at.is_(None))
               .update({"status": "executing"}))
    if claimed != 1:  # tindakan ditolak / sudah dieksekusi tidak akan pernah masuk ke sini
        db.rollback()
        raise HTTPException(409, "Tindakan tidak berstatus approved atau sudah pernah dieksekusi.")
    db.commit(); db.refresh(req)
    try:
        if req.action_type == "confirm_purchase_order":
            proc = _revalidate(db, req)
            proc.items.clear(); total = 0.0
            for it in req.action_payload["items"]:
                proc.items.append(ProcurementItem(product_id=it["product_id"], quantity=int(it["quantity"]), unit_price=it["unit_price"]))
                total += int(it["quantity"]) * float(it["unit_price"])
            proc.total_cost = total
            proc.status = "Ordered"
            req.status, req.executed_at = "executed", utcnow()
            req.execution_result = {"procurement_id": proc.id, "new_status": "Ordered", "total_cost": total}
        elif req.action_type == "update_minimum_stock":
            p = req.action_payload or {}
            prod = db.get(Product, p.get("product_id"))
            if not prod or prod.business_id != req.business_id:
                raise ToolError("Produk tidak ditemukan.")
            new_min = int(p.get("recommended_minimum", -1))
            if new_min < 0:
                raise ToolError("Batas stok minimum tidak valid.")
            old_min = prod.minimum_stock
            prod.minimum_stock = new_min
            req.status, req.executed_at = "executed", utcnow()
            req.execution_result = {
                "product_id": prod.id,
                "product_name": prod.name,
                "old_minimum": old_min,
                "new_minimum": new_min,
            }
        else:
            raise ToolError(f"Jenis tindakan {req.action_type} tidak dikenal.")
        db.commit()
        _log(db, req, "execute_approved_action", {"approval_id": req.id}, req.execution_result, "success")
    except Exception as e:  # gagal: tercatat, tidak dijalankan ulang otomatis
        db.rollback()
        req = db.get(ApprovalRequest, req.id)
        req.status, req.executed_at = "failed", utcnow()
        req.execution_result = {"error": str(e) if isinstance(e, ToolError) else "Kesalahan internal saat eksekusi."}
        db.commit()
        _log(db, req, "execute_approved_action", {"approval_id": req.id}, req.execution_result, "error")


def verify_execution(db: Session, req: ApprovalRequest):
    if req.status != "executed":
        return
    db.refresh(req)
    checks = []
    if req.action_type == "confirm_purchase_order":
        proc = db.get(Procurement, req.action_payload["procurement_id"])
        checks.append({"check": "Status pengadaan = Ordered", "ok": bool(proc and proc.status == "Ordered")})
        exp = sum(int(i["quantity"]) * float(i["unit_price"]) for i in req.action_payload["items"])
        checks.append({"check": "Total biaya cocok dengan item yang disetujui", "ok": bool(proc and abs(f(proc.total_cost) - exp) < 0.01)})
        got = {i.product_id: i.quantity for i in proc.items} if proc else {}
        checks.append({"check": "Jumlah item cocok dengan yang disetujui",
                       "ok": got == {i["product_id"]: int(i["quantity"]) for i in req.action_payload["items"]}})
    elif req.action_type == "update_minimum_stock":
        prod = db.get(Product, req.action_payload.get("product_id"))
        exp_min = int(req.action_payload.get("recommended_minimum", -1))
        checks.append({"check": f"Stok minimum produk = {exp_min}", "ok": bool(prod and prod.minimum_stock == exp_min)})
    checks.append({"check": "Identitas dan waktu persetujuan tercatat", "ok": bool(req.approved_by and req.approved_at)})
    result = dict(req.execution_result or {})
    result["verification"] = {"verified": all(c["ok"] for c in checks), "checks": checks}
    req.execution_result = result
    db.commit()
    _log(db, req, "verify_execution", {"approval_id": req.id}, result["verification"], "success" if result["verification"]["verified"] else "error")


def reject_action(db: Session, req: ApprovalRequest, user: User, reason: str | None):
    updated = (db.query(ApprovalRequest).filter(ApprovalRequest.id == req.id, ApprovalRequest.status == "pending")
               .update({"status": "rejected", "approved_by": user.id, "approved_at": utcnow(),
                        "execution_result": {"rejected_reason": reason or "Ditolak pengguna"}}))
    if updated != 1:
        db.rollback()
        raise HTTPException(409, f"Permintaan ini sudah berstatus {req.status}.")
    proc = db.get(Procurement, req.action_payload.get("procurement_id"))
    if proc and proc.status == "Pending Approval":
        proc.status = "Rejected"
    db.commit(); db.refresh(req)
    _log(db, req, "reject_action", {"approval_id": req.id, "rejected_by": user.name}, {"status": "rejected"}, "success")


def edit_action(db: Session, req: ApprovalRequest, user: User, items: list[dict] | None = None, recommended_minimum: int | None = None):
    if req.status != "pending":
        raise HTTPException(409, "Hanya permintaan pending yang bisa diedit.")
    payload = dict(req.action_payload)
    if req.action_type == "update_minimum_stock":
        if recommended_minimum is None or int(recommended_minimum) < 0:
            raise HTTPException(422, "Batas stok minimum tidak valid.")
        payload.setdefault("original_minimum", payload.get("recommended_minimum"))
        payload.update(recommended_minimum=int(recommended_minimum), edited_by=user.name, edited_at=utcnow().isoformat())
        req.action_payload = payload
        db.commit(); db.refresh(req)
        _log(db, req, "edit_action", {"approval_id": req.id, "edited_by": user.name}, {"recommended_minimum": int(recommended_minimum)}, "success")
        return
    if not items:
        raise HTTPException(422, "Minimal satu item.")
    by_id = {i["product_id"]: i for i in payload["items"]}
    new, total = [], 0.0
    for it in items:
        base = by_id.get(it["product_id"])
        if not base:
            raise HTTPException(422, "Produk tidak ada dalam permintaan ini.")
        qty = int(it["quantity"])
        if qty <= 0:
            raise HTTPException(422, "Jumlah harus lebih dari 0.")
        price = float(it["unit_price"]) if it.get("unit_price") is not None else base["unit_price"]
        if price < 0:
            raise HTTPException(422, "Harga tidak boleh negatif.")
        new.append({**base, "quantity": qty, "unit_price": price}); total += qty * price
    if not new:
        raise HTTPException(422, "Minimal satu item.")
    payload.setdefault("original_items", payload["items"])
    payload.update(items=new, estimated_cost=total, edited_by=user.name, edited_at=utcnow().isoformat())
    req.action_payload = payload
    db.commit(); db.refresh(req)
    _log(db, req, "edit_action", {"approval_id": req.id, "edited_by": user.name}, {"estimated_cost": total}, "success")


def process_approval(db: Session, req: ApprovalRequest, user: User) -> dict:
    """Alur penuh setelah manusia menekan Approve: approve -> execute -> verify."""
    approve_action(db, req, user)
    execute_approved_action(db, req)
    db.refresh(req)
    verify_execution(db, req)
    db.refresh(req)
    return serialize(db, req)
