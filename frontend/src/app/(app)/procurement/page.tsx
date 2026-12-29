"use client";
import { MotionConfig, motion } from "framer-motion";
import { ArrowRight, Bot, Eye, Plus, Printer, Warehouse, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Badge, Confirm, Empty, ErrorBlock, GlassCard, LoadingBlock, Modal, PageHeader, SelectField, StatusBadge, Table, Td, Th, useAction, useToast } from "@/components/ui/kit";
import { useAuth } from "@/lib/auth";
import { InventoryList, ProcList, Procurement, Supplier } from "@/lib/models";
import { printPurchaseOrder } from "@/lib/print-doc";
import { rupiah } from "@/lib/types";
import { del, fmtDay, post, put, useApi } from "@/lib/use-api";
import { cn } from "@/lib/utils";

const FLOW = [
  { label: "REQUEST", sub: "Draft", match: ["Draft"] }, { label: "AI ANALYSIS", sub: "dibuat AI Agent", match: [] as string[] },
  { label: "HUMAN APPROVAL", sub: "Pending Approval", match: ["Pending Approval"] }, { label: "PURCHASE ORDER", sub: "Approved / Ordered", match: ["Approved", "Ordered"] },
  { label: "RECEIVING", sub: "Received", match: ["Received"] },
];
const TIMELINE = ["Draft", "Pending Approval", "Approved", "Ordered", "Received"];
type Row = { product_id: string; quantity: string; price: string };

export default function ProcurementPage() {
  const { me } = useAuth();
  const role = me?.user.role ?? "staff";
  const isMgr = role !== "staff";
  const toast = useToast();
  const [status, setStatus] = useState("");
  const { data, error, loading, reload } = useApi<ProcList>(`/api/procurements${status ? `?status=${encodeURIComponent(status)}` : ""}`);
  const sup = useApi<Supplier[]>("/api/suppliers");
  const prods = useApi<InventoryList>("/api/inventory");
  const { run, busy } = useAction(reload);
  const [form, setForm] = useState<{ id?: number; supplier: string; rows: Row[] } | null>(null);
  const [detail, setDetail] = useState<number | null>(null);
  const det = useApi<Procurement>(detail ? `/api/procurements/${detail}` : null);
  const [toDelete, setToDelete] = useState<Procurement | null>(null);

  const offerPrice = (supplierId: string, productId: string) => sup.data?.find((s) => String(s.id) === supplierId)?.offers.find((o) => String(o.product_id) === productId)?.price ?? null;
  const setRow = (i: number, k: keyof Row, v: string) => {
    if (!form) return;
    const rows = form.rows.map((r, n) => (n === i ? { ...r, [k]: v } : r));
    if (k === "product_id") { const p = offerPrice(form.supplier, v); rows[i].price = p === null ? "" : String(p); }
    setForm({ ...form, rows });
  };
  const total = form?.rows.reduce((s, r) => s + (Number(r.price) || 0) * (Number(r.quantity) || 0), 0) ?? 0;
  const valid = !!form && !!form.supplier && form.rows.length > 0 && form.rows.every((r) => r.product_id && Number(r.quantity) > 0) && new Set(form.rows.map((r) => r.product_id)).size === form.rows.length;
  async function save() {
    if (!form) return;
    const body = { supplier_id: Number(form.supplier), items: form.rows.map((r) => ({ product_id: Number(r.product_id), quantity: Math.round(Number(r.quantity)), unit_price: r.price === "" ? null : Number(r.price) })) };
    if (await run(() => (form.id ? put(`/api/procurements/${form.id}`, body) : post("/api/procurements", body)), form.id ? "Draft diperbarui." : "Draft pengadaan dibuat.")) { setForm(null); det.reload(); }
  }
  const step = async (p: Procurement, action: string, ok: string) => { if (await run(() => post(`/api/procurements/${p.id}/${action}`), ok)) det.reload(); };

  return (
    <MotionConfig reducedMotion="user">
      <PageHeader title="Procurement" desc="Pengadaan barang: dari permintaan, persetujuan manusia, sampai barang diterima."
        actions={isMgr ? <Button onClick={() => setForm({ supplier: "", rows: [{ product_id: "", quantity: "1", price: "" }] })}><Plus className="h-4 w-4" />Buat pengadaan</Button> : undefined} />
      <GlassCard className="mb-5"><ol className="flex flex-wrap items-stretch gap-2" aria-label="Alur pengadaan">
        {FLOW.map((f, i) => { const n = f.label === "AI ANALYSIS" ? data?.items.filter((p) => p.created_by_agent).length : f.match.reduce((s, m) => s + (data?.counts[m] ?? 0), 0); return (
          <li key={f.label} className="flex flex-1 items-center gap-2"><div className="min-w-[130px] flex-1 rounded-2xl border border-line/70 bg-canvas/70 p-3.5">
            <p className="text-[11px] font-semibold tracking-wide text-navy">{f.label}</p><p className="text-[11px] text-ink-muted">{f.sub}</p>
            <motion.p key={n} initial={{ scale: 1.18 }} animate={{ scale: 1 }} className="mt-1 text-2xl font-bold tabular-nums text-navy">{n ?? "-"}</motion.p></div>
            {i < FLOW.length - 1 && <ArrowRight className="hidden h-4 w-4 shrink-0 text-ink-muted md:block" aria-hidden />}</li>); })}</ol></GlassCard>

      <GlassCard>
        <div className="mb-4 max-w-xs"><select aria-label="Filter status" value={status} onChange={(e) => setStatus(e.target.value)} className="h-10 w-full rounded-control border border-line bg-white px-3 text-sm transition focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10"><option value="">Semua status</option>{data?.statuses.map((s) => <option key={s}>{s}</option>)}</select></div>
        {loading ? <LoadingBlock /> : error ? <ErrorBlock text={error} retry={reload} /> : data!.items.length === 0 ? <Empty icon={Warehouse} title="Belum ada pengadaan" text="Buat pengadaan manual, atau minta AI Assistant menyusun rencana restock." /> : (
          <Table><thead><tr><Th>#</Th><Th>Tanggal</Th><Th>Supplier</Th><Th>Produk</Th><Th>Estimasi biaya</Th><Th>Status</Th><Th className="text-right">Aksi</Th></tr></thead>
            <tbody>{data!.items.map((p) => (
              <tr key={p.id} className="hover:bg-sky-soft/30"><Td className="font-mono text-xs text-ink-muted">#{p.id}</Td><Td>{fmtDay(p.created_at)}</Td><Td className="font-medium text-navy">{p.supplier_name}{p.created_by_agent && <span className="ml-1.5 align-middle"><Badge tone="blue">AI</Badge></span>}</Td>
                <Td className="max-w-[240px] truncate">{p.items.map((i) => `${i.product_name} ×${i.quantity}`).join(", ")}</Td><Td>{rupiah(p.total_cost)}</Td><Td><StatusBadge s={p.status} /></Td>
                <Td><div className="flex justify-end"><Button variant="ghost" size="sm" aria-label={`Detail pengadaan ${p.id}`} onClick={() => setDetail(p.id)}><Eye className="h-4 w-4" /></Button></div></Td></tr>))}</tbody></Table>)}
      </GlassCard>

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? "Edit draft pengadaan" : "Buat pengadaan"} wide>
        {form && <div className="space-y-3">
          <SelectField label="Supplier" value={form.supplier} onChange={(e) => setForm({ ...form, supplier: e.target.value, rows: form.rows.map((r) => ({ ...r, price: offerPrice(e.target.value, r.product_id)?.toString() ?? "" })) })}>
            <option value="">Pilih supplier...</option>{sup.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</SelectField>
          <div><div className="mb-2 flex items-center justify-between"><h3 className="text-sm font-semibold">Item</h3><Button size="sm" variant="secondary" onClick={() => setForm({ ...form, rows: [...form.rows, { product_id: "", quantity: "1", price: "" }] })}><Plus className="h-4 w-4" />Tambah</Button></div>
            <div className="space-y-2">{form.rows.map((r, i) => (
              <div key={i} className="grid grid-cols-[1fr_90px_120px_36px] items-end gap-2">
                <SelectField label={i === 0 ? "Produk" : ""} aria-label="Produk" value={r.product_id} onChange={(e) => setRow(i, "product_id", e.target.value)}><option value="">Pilih...</option>{prods.data?.items.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.unit})</option>)}</SelectField>
                <Field label={i === 0 ? "Jumlah" : ""} aria-label="Jumlah" inputMode="numeric" value={r.quantity} onChange={(e) => setRow(i, "quantity", e.target.value)} />
                <Field label={i === 0 ? "Harga satuan" : ""} aria-label="Harga satuan" inputMode="decimal" value={r.price} placeholder="otomatis" onChange={(e) => setRow(i, "price", e.target.value)} />
                <Button variant="ghost" size="icon" className="h-10 w-9" aria-label="Hapus baris" disabled={form.rows.length === 1} onClick={() => setForm({ ...form, rows: form.rows.filter((_, n) => n !== i) })}><X className="h-4 w-4" /></Button></div>))}</div></div>
          <p className="text-sm">Estimasi total: <b>{rupiah(total)}</b> <span className="text-xs text-ink-muted">(harga kosong diisi otomatis dari data supplier)</span></p>
          <div className="flex justify-end gap-2 pt-2"><Button variant="secondary" onClick={() => setForm(null)}>Batal</Button><Button onClick={save} disabled={busy || !valid}>{busy ? "Menyimpan..." : "Simpan draft"}</Button></div></div>}
      </Modal>

      <Modal open={!!detail} onClose={() => setDetail(null)} title={det.data ? `Pengadaan #${det.data.id}` : "Detail pengadaan"} wide>
        {det.loading ? <LoadingBlock /> : det.error ? <ErrorBlock text={det.error} /> : det.data && (() => { const p = det.data; const cur = TIMELINE.indexOf(p.status); return (
          <div className="space-y-4 text-sm">
            <ol className="flex flex-wrap items-center gap-2" aria-label="Timeline status">{TIMELINE.map((s, i) => <li key={s}><motion.span layout className={cn("inline-block rounded-full px-3 py-1 text-xs font-medium", p.status === "Rejected" ? "bg-canvas text-ink-muted" : i < cur ? "bg-success-soft text-success" : i === cur ? "bg-orange-soft text-orange ring-2 ring-orange/30" : "bg-canvas text-ink-muted")}>{s}</motion.span></li>)}{p.status === "Rejected" && <li><Badge tone="red">Rejected</Badge></li>}</ol>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[["Supplier", p.supplier_name], ["Tanggal", fmtDay(p.created_at)], ["Total", rupiah(p.total_cost)], ["Dibuat oleh", p.created_by_agent ? "AI Agent" : "Pengguna"]].map(([l, v]) => <div key={l}><p className="text-xs text-ink-muted">{l}</p><p className="font-medium">{v}</p></div>)}</div>
            <Table><thead><tr><Th>Produk</Th><Th>Jumlah</Th><Th>Harga</Th><Th>Subtotal</Th></tr></thead><tbody>{p.items.map((i) => <tr key={i.product_id}><Td>{i.product_name}</Td><Td>{i.quantity} {i.unit}</Td><Td>{rupiah(i.unit_price)}</Td><Td>{rupiah(i.subtotal)}</Td></tr>)}</tbody></Table>
            {p.status === "Pending Approval" && p.created_by_agent && <p className="flex items-center gap-2 rounded-2xl bg-sky-soft p-3"><Bot className="h-4 w-4 text-brand" />Pengadaan buatan AI diproses lewat <Link href="/approvals" className="font-medium text-brand">Approval Center</Link> agar ada jejak audit.</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => { if (!printPurchaseOrder(p, me?.business.business_name ?? "SUPPLYMATE")) toast.error("Jendela cetak diblokir browser. Izinkan pop-up untuk situs ini, lalu klik lagi."); }}><Printer className="h-4 w-4" />Cetak / PDF PO</Button>
              {p.status === "Draft" && isMgr && <><Button variant="secondary" onClick={() => setToDelete(p)}>Hapus draft</Button>
                <Button variant="secondary" onClick={() => setForm({ id: p.id, supplier: String(p.supplier_id), rows: p.items.map((i) => ({ product_id: String(i.product_id), quantity: String(i.quantity), price: String(i.unit_price) })) })}>Edit</Button>
                <Button disabled={busy} onClick={() => step(p, "submit", "Diajukan untuk persetujuan.")}>Ajukan persetujuan</Button></>}
              {p.status === "Pending Approval" && !p.created_by_agent && role !== "staff" && <><Button variant="danger" disabled={busy} onClick={() => step(p, "reject", "Pengadaan ditolak.")}>Tolak</Button><Button disabled={busy} onClick={() => step(p, "approve", "Pengadaan disetujui.")}>Setujui</Button></>}
              {p.status === "Approved" && isMgr && <Button disabled={busy} onClick={() => step(p, "order", "Pengadaan ditandai Ordered.")}>Tandai sudah dipesan</Button>}
              {p.status === "Ordered" && isMgr && <Button disabled={busy} onClick={() => step(p, "receive", "Barang diterima dan stok bertambah.")}>Terima barang</Button>}</div></div>); })()}
      </Modal>
      <Confirm open={!!toDelete} title="Hapus draft?" text={`Draft pengadaan #${toDelete?.id} akan dihapus permanen.`} busy={busy} onClose={() => setToDelete(null)}
        onConfirm={async () => { if (toDelete && await run(() => del(`/api/procurements/${toDelete.id}`), "Draft dihapus.")) { setToDelete(null); setDetail(null); } }} />
    </MotionConfig>
  );
}
