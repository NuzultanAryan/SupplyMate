"use client";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { AlertTriangle, Bot, CheckCircle2, ClipboardCheck, Clock, ShieldCheck, XCircle } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Confirm, Empty, ErrorBlock, GlassCard, KpiCard, LoadingBlock, Modal, PageHeader, StatusBadge, Table, Td, Th, TextAreaField, useToast } from "@/components/ui/kit";
import { Approval, ApprovalList } from "@/lib/models";
import { rupiah } from "@/lib/types";
import { fmtDateTime, post, put, useApi } from "@/lib/use-api";
import { cn } from "@/lib/utils";

export default function ApprovalsPage() {
  const { data, error, loading, reload } = useApi<ApprovalList>("/api/approvals");
  const toast = useToast();
  const [tab, setTab] = useState<"pending" | "history">("pending");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<Approval | null>(null);
  const [rejecting, setRejecting] = useState<Approval | null>(null);
  const [reason, setReason] = useState("");
  const [editing, setEditing] = useState<{ a: Approval; rows: { product_id: number; name: string; unit: string; quantity: string; price: string }[] } | null>(null);
  const [editingMin, setEditingMin] = useState<{ a: Approval; minimum: string } | null>(null);
  const [result, setResult] = useState<Approval | null>(null);

  const pending = data?.items.filter((a) => a.status === "pending") ?? [];
  const history = data?.items.filter((a) => a.status !== "pending") ?? [];
  const list = tab === "pending" ? pending : history;

  async function approve(a: Approval) {
    setBusyId(a.id);
    try { const r = await post<Approval>(`/api/approvals/${a.id}/approve`); setResult(r); toast[r.status === "executed" ? "success" : "error"](r.status === "executed" ? "Disetujui, dieksekusi, dan diverifikasi." : "Eksekusi gagal. Lihat rinciannya."); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Gagal menyetujui."); }
    finally { setBusyId(null); setConfirm(null); reload(); }
  }
  async function reject() {
    if (!rejecting) return;
    setBusyId(rejecting.id);
    try { await post(`/api/approvals/${rejecting.id}/reject`, { reason: reason.trim() || null }); toast.success("Permintaan ditolak. Tidak ada yang dieksekusi."); setRejecting(null); setReason(""); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Gagal menolak."); }
    finally { setBusyId(null); reload(); }
  }
  async function editApprove() {
    if (!editing) return;
    setBusyId(editing.a.id);
    try {
      await put(`/api/approvals/${editing.a.id}/edit`, { items: editing.rows.map((r) => ({ product_id: r.product_id, quantity: Math.round(Number(r.quantity)), unit_price: Number(r.price) })) });
      const r = await post<Approval>(`/api/approvals/${editing.a.id}/approve`);
      setResult(r); setEditing(null); toast.success("Perubahan disimpan, disetujui, dan dieksekusi.");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Gagal menyimpan."); }
    finally { setBusyId(null); reload(); }
  }
  async function editApproveMin() {
    if (!editingMin) return;
    setBusyId(editingMin.a.id);
    try {
      await put(`/api/approvals/${editingMin.a.id}/edit`, { recommended_minimum: Math.round(Number(editingMin.minimum)) });
      const r = await post<Approval>(`/api/approvals/${editingMin.a.id}/approve`);
      setResult(r); setEditingMin(null); toast.success("Batas minimum disimpan, disetujui, dan dieksekusi.");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Gagal menyimpan."); }
    finally { setBusyId(null); reload(); }
  }
  const editTotal = editing?.rows.reduce((s, r) => s + (Number(r.quantity) || 0) * (Number(r.price) || 0), 0) ?? 0;
  const editValid = !!editing && editing.rows.every((r) => Number(r.quantity) > 0 && Number(r.price) >= 0 && r.price !== "");
  const editMinValid = !!editingMin && editingMin.minimum.trim() !== "" && Number(editingMin.minimum) >= 0;
  const can = data?.can_approve;

  return (
    <MotionConfig reducedMotion="user">
      <PageHeader title="Approval Center" desc="Setiap tindakan penting dari AI menunggu keputusan Anda. AI tidak bisa menyetujui tindakannya sendiri." />
      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3 lg:gap-4">
        <KpiCard label="Menunggu Keputusan" value={data ? pending.length : undefined} icon={Clock} iconTone={pending.length > 0 ? "bg-orange-soft text-orange" : "bg-sky-soft text-brand"} valueTone={pending.length > 0 ? "text-orange" : "text-navy"} />
        <KpiCard label="Disetujui / Dieksekusi" value={data ? history.filter((a) => a.status === "executed" || a.status === "approved").length : undefined} icon={CheckCircle2} iconTone="bg-success-soft text-success" valueTone="text-success" />
        <KpiCard label="Ditolak / Gagal" value={data ? history.filter((a) => a.status === "rejected" || a.status === "failed").length : undefined} icon={XCircle} iconTone="bg-danger-soft text-danger" />
      </div>
      {data && !can && <p className="mb-4 flex items-center gap-2 rounded-2xl border border-warning/25 bg-[#FEF7E0] p-3.5 text-sm text-[#B45309]"><AlertTriangle className="h-4 w-4 shrink-0" />Akun Anda berperan staf: bisa melihat, tetapi hanya owner atau manager yang dapat menyetujui atau menolak.</p>}
      <div className="mb-4 inline-flex rounded-2xl border border-line/70 bg-white p-1 shadow-soft" role="tablist">
        {([["pending", `Menunggu (${pending.length})`], ["history", `Riwayat (${history.length})`]] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn("relative z-10 rounded-xl px-4 py-2 text-sm font-medium transition-colors", tab === k ? "text-white" : "text-ink-muted hover:text-navy")}>
            {tab === k && (
              <motion.span
                layoutId="approvals-tab-pill"
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
                className="absolute inset-0 -z-10 rounded-xl bg-brand shadow-sm"
              />
            )}
            {l}
          </button>))}</div>

      {loading ? <LoadingBlock /> : error ? <ErrorBlock text={error} retry={reload} /> : list.length === 0 ? (
        <Empty icon={ClipboardCheck} title={tab === "pending" ? "Tidak ada yang menunggu persetujuan" : "Belum ada riwayat"} text={tab === "pending" ? "Minta AI Assistant menyusun rencana restock, dan usulannya akan muncul di sini." : "Keputusan yang sudah diambil akan tercatat di sini."} />
      ) : (
        <div className="space-y-4"><AnimatePresence mode="popLayout" initial={false}>{list.map((a) => (
          <motion.div
            key={a.id}
            layout
            initial={{ opacity: 0, y: 12, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, x: -24, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
          >
            <GlassCard className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><span className="grid h-9 w-9 place-items-center rounded-xl bg-sky-soft text-brand"><Bot className="h-5 w-5" /></span>
                <div><h2 className="font-semibold">{a.action_type === "update_minimum_stock" ? `Penyesuaian Stok Minimum: ${a.payload.product_name ?? "Produk"}` : `Konfirmasi Purchase Order #${a.payload.procurement_id}`}</h2><p className="text-xs text-ink-muted">Action: {a.action_type} · diminta {a.requested_by} · {fmtDateTime(a.created_at)}</p></div></div><StatusBadge s={a.status} /></div>
              {a.action_type === "update_minimum_stock" ? (
                <div className="grid gap-3 text-sm md:grid-cols-3">
                  <div><p className="text-xs text-ink-muted">Produk</p><p className="font-medium">{a.payload.product_name}</p></div>
                  <div><p className="text-xs text-ink-muted">Minimum saat ini</p><p className="font-medium">{a.payload.current_minimum} {a.payload.unit}</p></div>
                  <div><p className="text-xs text-ink-muted">Minimum usulan baru</p><p className="font-semibold text-brand">{a.payload.recommended_minimum} {a.payload.unit}</p></div>
                </div>
              ) : (
                <>
                  <div className="grid gap-3 text-sm md:grid-cols-3">
                    <div><p className="text-xs text-ink-muted">Supplier terpilih</p><p className="font-medium">{a.payload.supplier_name}</p></div>
                    <div><p className="text-xs text-ink-muted">Estimasi biaya</p><p className="font-medium">{rupiah(a.payload.estimated_cost ?? 0)}</p></div>
                    <div><p className="text-xs text-ink-muted">Dibuat</p><p className="font-medium">{fmtDateTime(a.created_at)}</p></div></div>
                  <Table><thead><tr><Th>Produk</Th><Th>Jumlah</Th><Th>Harga satuan</Th><Th>Subtotal</Th></tr></thead><tbody>{(a.payload.items ?? []).map((i) => (
                    <tr key={i.product_id}><Td>{i.product_name}</Td><Td>{i.quantity} {i.unit}</Td><Td>{rupiah(i.unit_price)}</Td><Td>{rupiah(i.quantity * i.unit_price)}</Td></tr>))}</tbody></Table>
                </>
              )}
              <div className="grid gap-3 rounded-2xl border border-line/60 bg-canvas/60 p-3.5 text-sm md:grid-cols-2"><div><p className="text-xs font-medium text-ink-muted">Alasan (reasoning)</p><p className="mt-0.5 text-ink">{a.reasoning}</p></div><div><p className="text-xs font-medium text-ink-muted">Dampak yang diharapkan</p><p className="mt-0.5 text-ink">{a.payload.expected_impact}</p></div></div>
              {a.payload.edited_by && <p className="text-xs text-ink-muted">Usulan diubah oleh {a.payload.edited_by} sebelum disetujui.</p>}
              {a.status === "pending" ? (can ? (
                <div className="flex flex-wrap justify-end gap-2"><Button variant="danger" disabled={busyId === a.id} onClick={() => { setRejecting(a); setReason(""); }}>Reject</Button>
                  <Button variant="secondary" disabled={busyId === a.id} onClick={() => {
                    if (a.action_type === "update_minimum_stock") {
                      setEditingMin({ a, minimum: String(a.payload.recommended_minimum ?? 0) });
                    } else {
                      setEditing({ a, rows: (a.payload.items ?? []).map((i) => ({ product_id: i.product_id, name: i.product_name, unit: i.unit, quantity: String(i.quantity), price: String(i.unit_price) })) });
                    }
                  }}>Edit &amp; Approve</Button>
                  <Button disabled={busyId === a.id} onClick={() => setConfirm(a)}>{busyId === a.id ? "Memproses..." : "Approve"}</Button></div>) : null) : (
                <div className="rounded-2xl bg-white/70 p-3 text-sm"><p>{a.status === "rejected" ? "Ditolak" : "Disetujui"} oleh <b>{a.approved_by}</b> pada {fmtDateTime(a.approved_at)}.</p>
                  {a.execution_result?.rejected_reason && <p className="text-xs text-ink-muted">Alasan: {a.execution_result.rejected_reason}</p>}
                  {a.status === "executed" && <p className="mt-1 text-xs text-ink-muted">{a.action_type === "update_minimum_stock"
                    ? `Dieksekusi ${fmtDateTime(a.executed_at)}: minimum ${a.execution_result?.product_name} diubah dari ${a.execution_result?.old_minimum} menjadi ${a.execution_result?.new_minimum}.`
                    : `Dieksekusi ${fmtDateTime(a.executed_at)}: pengadaan #${a.execution_result?.procurement_id} menjadi ${a.execution_result?.new_status}.`}</p>}
                  {a.status === "failed" && <p className="mt-1 text-xs text-danger">Eksekusi gagal: {a.execution_result?.error}</p>}
                  {a.execution_result?.verification && <ul className="mt-2 space-y-1">{a.execution_result.verification.checks.map((c) => <li key={c.check} className="flex items-center gap-1.5 text-xs">{c.ok ? <CheckCircle2 className="h-3.5 w-3.5 text-success" /> : <XCircle className="h-3.5 w-3.5 text-danger" />}{c.check}</li>)}</ul>}</div>)}
            </GlassCard></motion.div>))}</AnimatePresence></div>)}

      <Confirm open={!!confirm} title="Setujui dan jalankan?" text={confirm?.action_type === "update_minimum_stock"
        ? `Batas stok minimum ${confirm.payload.product_name} akan diubah dari ${confirm.payload.current_minimum} menjadi ${confirm.payload.recommended_minimum} ${confirm.payload.unit}. Sistem akan memvalidasi, mengeksekusi, lalu memverifikasi hasilnya.`
        : `Purchase Order ke ${confirm?.payload.supplier_name} senilai ${confirm ? rupiah(confirm.payload.estimated_cost ?? 0) : ""} akan dikonfirmasi (status Ordered). Sistem akan memvalidasi ulang, mengeksekusi, lalu memverifikasi hasilnya.`}
        confirmLabel="Setujui & jalankan" busy={busyId !== null} onClose={() => setConfirm(null)} onConfirm={() => confirm && approve(confirm)} />
      <Modal open={!!rejecting} onClose={() => setRejecting(null)} title="Tolak permintaan">
        <div className="space-y-3"><p className="text-sm text-ink-muted">Draft pengadaan akan ditandai Rejected dan tidak akan pernah dieksekusi.</p>
          <TextAreaField label="Alasan (opsional)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setRejecting(null)}>Batal</Button><Button variant="danger" onClick={reject} disabled={busyId !== null}>Tolak</Button></div></div>
      </Modal>
      <Modal open={!!editing} onClose={() => setEditing(null)} title="Edit & Approve" wide>
        {editing && <div className="space-y-3"><p className="text-sm text-ink-muted">Ubah jumlah atau harga, lalu simpan. Permintaan akan langsung disetujui, dieksekusi, dan diverifikasi dengan nilai baru.</p>
          {editing.rows.map((r, i) => (<div key={r.product_id} className="grid grid-cols-[1fr_110px_140px] items-end gap-2"><p className="pb-2 text-sm font-medium">{r.name} ({r.unit})</p>
            <Field label={i === 0 ? "Jumlah" : ""} aria-label={`Jumlah ${r.name}`} inputMode="numeric" value={r.quantity} onChange={(e) => setEditing({ ...editing, rows: editing.rows.map((x, n) => (n === i ? { ...x, quantity: e.target.value } : x)) })} />
            <Field label={i === 0 ? "Harga satuan" : ""} aria-label={`Harga ${r.name}`} inputMode="decimal" value={r.price} onChange={(e) => setEditing({ ...editing, rows: editing.rows.map((x, n) => (n === i ? { ...x, price: e.target.value } : x)) })} /></div>))}
          <p className="text-sm">Estimasi biaya baru: <b>{rupiah(editTotal)}</b></p>
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setEditing(null)}>Batal</Button><Button onClick={editApprove} disabled={!editValid || busyId !== null}>Simpan & Approve</Button></div></div>}
      </Modal>
      <Modal open={!!editingMin} onClose={() => setEditingMin(null)} title="Edit & Approve Stok Minimum">
        {editingMin && <div className="space-y-3"><p className="text-sm text-ink-muted">Ubah batas stok minimum untuk <b>{editingMin.a.payload.product_name}</b> (saat ini {editingMin.a.payload.current_minimum} {editingMin.a.payload.unit}).</p>
          <Field label={`Minimum baru (${editingMin.a.payload.unit})`} inputMode="numeric" value={editingMin.minimum} onChange={(e) => setEditingMin({ ...editingMin, minimum: e.target.value })} />
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setEditingMin(null)}>Batal</Button><Button onClick={editApproveMin} disabled={!editMinValid || busyId !== null}>Simpan & Approve</Button></div></div>}
      </Modal>
      <Modal open={!!result} onClose={() => setResult(null)} title="Hasil eksekusi">
        {result && <div className="space-y-3 text-sm"><div className="flex items-center gap-2">{result.status === "executed" ? <ShieldCheck className="h-6 w-6 text-success" /> : <XCircle className="h-6 w-6 text-danger" />}<p className="font-medium">{result.status === "executed" ? "Berhasil dieksekusi" : "Eksekusi gagal"}</p><StatusBadge s={result.status} /></div>
          <p>Disetujui oleh <b>{result.approved_by}</b> pada {fmtDateTime(result.approved_at)}.</p>
          {result.execution_result?.error && <p className="text-danger">{result.execution_result.error}</p>}
          {result.execution_result?.verification && <div><p className="mb-1 font-medium">Verifikasi: {result.execution_result.verification.verified ? "lulus" : "ada yang tidak sesuai"}</p><ul className="space-y-1">{result.execution_result.verification.checks.map((c) => <li key={c.check} className="flex items-center gap-1.5">{c.ok ? <CheckCircle2 className="h-4 w-4 text-success" /> : <XCircle className="h-4 w-4 text-danger" />}{c.check}</li>)}</ul></div>}
          <div className="flex justify-end"><Button onClick={() => setResult(null)}>Tutup</Button></div></div>}
      </Modal>
    </MotionConfig>
  );
}
