"use client";
import { MotionConfig, motion } from "framer-motion";
import { AlertTriangle, Eye, Plus, Printer, Search, ShoppingCart, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Badge, Confirm, Empty, ErrorBlock, GlassCard, LoadingBlock, Modal, PageHeader, SelectField, StatusBadge, Table, Td, Th, useAction, useToast } from "@/components/ui/kit";
import { useAuth } from "@/lib/auth";
import { InventoryList, Order, OrderList } from "@/lib/models";
import { printOrderInvoice } from "@/lib/print-doc";
import { rupiah } from "@/lib/types";
import { fmtDateTime, fmtDay, post, put, toIso, useApi } from "@/lib/use-api";
import { cn } from "@/lib/utils";

const PIPE = ["New", "Processing", "Packaging", "Ready to Ship", "Shipped", "Completed"];
type Row = { product_id: string; quantity: string };

export default function OrdersPage() {
  const { me } = useAuth();
  const toast = useToast();
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const qs = new URLSearchParams(Object.entries({ status, search }).filter(([, v]) => v)).toString();
  const { data, error, loading, reload } = useApi<OrderList>(`/api/orders?${qs}`);
  const prods = useApi<InventoryList>("/api/inventory");
  const { run, busy } = useAction(reload);
  const [form, setForm] = useState<{ customer: string; est: string; rows: Row[] } | null>(null);
  const [detail, setDetail] = useState<number | null>(null);
  const det = useApi<Order>(detail ? `/api/orders/${detail}` : null);
  const [cancel, setCancel] = useState<Order | null>(null);

  const pmap = new Map(prods.data?.items.map((p) => [String(p.id), p]));
  const total = form?.rows.reduce((s, r) => s + (pmap.get(r.product_id)?.selling_price ?? 0) * (Number(r.quantity) || 0), 0) ?? 0;
  const setRow = (i: number, k: keyof Row, v: string) => form && setForm({ ...form, rows: form.rows.map((r, n) => (n === i ? { ...r, [k]: v } : r)) });
  const valid = !!form && form.customer.trim().length >= 2 && form.rows.length > 0 && form.rows.every((r) => r.product_id && Number(r.quantity) > 0) && new Set(form.rows.map((r) => r.product_id)).size === form.rows.length;

  async function create() {
    if (!form) return;
    const ok = await run(() => post("/api/orders", { customer_name: form.customer.trim(), estimated_completion: toIso(form.est),
      items: form.rows.map((r) => ({ product_id: Number(r.product_id), quantity: Math.round(Number(r.quantity)) })) }), "Pesanan dibuat.");
    if (ok) setForm(null);
  }
  async function move(o: Order, to: string) {
    const ok = await run(() => put(`/api/orders/${o.id}`, { status: to }), `Status pesanan #${o.id} menjadi ${to}.`);
    if (ok) det.reload();
  }

  return (
    <MotionConfig reducedMotion="user">
      <PageHeader title="Orders" desc="Pantau pesanan pelanggan dari baru sampai selesai. Stok berkurang saat pesanan dikirim."
        actions={<Button onClick={() => setForm({ customer: "", est: "", rows: [{ product_id: "", quantity: "1" }] })}><Plus className="h-4 w-4" />Buat pesanan</Button>} />
      <GlassCard className="mb-5"><ol className="grid grid-cols-2 gap-2 md:grid-cols-6" aria-label="Pipeline pesanan">
        {PIPE.map((s, i) => (
          <li key={s}><button onClick={() => setStatus(status === s ? "" : s)} aria-pressed={status === s}
            className={cn("relative z-10 w-full rounded-2xl border p-3.5 text-left transition-colors", status === s ? "border-transparent text-white" : "border-line/70 bg-canvas/70 hover:border-brand/35 hover:bg-sky-soft/60")}>
            {status === s && (
              <motion.span
                layoutId="orders-pipe-pill"
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
                className="absolute inset-0 -z-10 rounded-2xl bg-brand shadow-sm"
              />
            )}
            <p className="text-[11px] font-semibold tracking-wide">{i + 1}. {s.toUpperCase()}</p>
            <motion.p key={data?.counts[s]} initial={{ scale: 1.18, opacity: 0.6 }} animate={{ scale: 1, opacity: 1 }} className="mt-1 text-2xl font-bold tabular-nums">{data?.counts[s] ?? "-"}</motion.p></button></li>))}
      </ol></GlassCard>

      <GlassCard>
        <div className="mb-4 grid gap-2.5 md:grid-cols-[1fr_200px]">
          <div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-ink-muted" /><input aria-label="Cari pesanan" placeholder="Cari pelanggan atau nomor pesanan..." value={search} onChange={(e) => setSearch(e.target.value)} className="h-10 w-full rounded-control border border-line bg-white pl-9 pr-3 text-sm transition focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10" /></div>
          <select aria-label="Filter status" value={status} onChange={(e) => setStatus(e.target.value)} className="h-10 rounded-control border border-line bg-white px-3 text-sm transition focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10"><option value="">Semua status</option>{data?.statuses.map((s) => <option key={s}>{s}</option>)}</select></div>
        {loading ? <LoadingBlock /> : error ? <ErrorBlock text={error} retry={reload} /> : data!.items.length === 0 ? <Empty icon={ShoppingCart} title={qs ? "Tidak ada pesanan yang cocok" : "Belum ada pesanan"} text={qs ? "Ubah pencarian atau filter." : "Buat pesanan pertama untuk mulai memantau pemenuhan."} /> : (
          <Table><thead><tr><Th>#</Th><Th>Pelanggan</Th><Th>Tanggal</Th><Th>Produk</Th><Th>Total</Th><Th>Status</Th><Th>Pengiriman</Th><Th>Risiko</Th><Th className="text-right">Aksi</Th></tr></thead>
            <tbody>{data!.items.map((o) => (
              <tr key={o.id} className="hover:bg-sky-soft/30"><Td className="font-mono text-xs text-ink-muted">#{o.id}</Td><Td className="font-medium text-navy">{o.customer_name}</Td><Td>{fmtDay(o.order_date)}</Td>
                <Td className="max-w-[220px] truncate">{o.items.map((i) => `${i.product_name} ×${i.quantity}`).join(", ")}</Td><Td>{rupiah(o.total_amount)}</Td>
                <Td><StatusBadge s={o.status} /></Td><Td>{o.shipment ? <StatusBadge s={o.shipment.status} /> : <span className="text-ink-muted">-</span>}</Td>
                <Td>{o.stock_short ? <Badge tone="red">Stok kurang</Badge> : o.overdue ? <Badge tone="amber">Lewat estimasi</Badge> : <span className="text-ink-muted">-</span>}</Td>
                <Td><div className="flex justify-end"><Button variant="ghost" size="sm" aria-label={`Detail pesanan ${o.id}`} onClick={() => setDetail(o.id)}><Eye className="h-4 w-4" /></Button></div></Td></tr>))}</tbody></Table>)}
      </GlassCard>

      <Modal open={!!form} onClose={() => setForm(null)} title="Buat pesanan" wide>
        {form && <div className="space-y-3">
          <div className="grid gap-3 md:grid-cols-2"><Field label="Nama pelanggan" value={form.customer} onChange={(e) => setForm({ ...form, customer: e.target.value })} />
            <Field label="Estimasi selesai" type="datetime-local" value={form.est} onChange={(e) => setForm({ ...form, est: e.target.value })} /></div>
          <div><div className="mb-2 flex items-center justify-between"><h3 className="text-sm font-semibold">Produk</h3><Button size="sm" variant="secondary" onClick={() => setForm({ ...form, rows: [...form.rows, { product_id: "", quantity: "1" }] })}><Plus className="h-4 w-4" />Tambah</Button></div>
            <div className="space-y-2">{form.rows.map((r, i) => { const p = pmap.get(r.product_id); const short = p && Number(r.quantity) > p.quantity; return (
              <div key={i}><div className="grid grid-cols-[1fr_100px_36px] items-end gap-2">
                <SelectField label={i === 0 ? "Produk" : ""} aria-label="Produk" value={r.product_id} onChange={(e) => setRow(i, "product_id", e.target.value)}><option value="">Pilih...</option>{prods.data?.items.map((x) => <option key={x.id} value={x.id}>{x.name} (stok {x.quantity} {x.unit})</option>)}</SelectField>
                <Field label={i === 0 ? "Jumlah" : ""} aria-label="Jumlah" inputMode="numeric" value={r.quantity} onChange={(e) => setRow(i, "quantity", e.target.value)} />
                <Button variant="ghost" size="icon" className="h-10 w-9" aria-label="Hapus baris" disabled={form.rows.length === 1} onClick={() => setForm({ ...form, rows: form.rows.filter((_, n) => n !== i) })}><X className="h-4 w-4" /></Button></div>
                {short && <p className="mt-1 flex items-center gap-1 text-xs text-warning"><AlertTriangle className="h-3 w-3" />Stok tersedia {p!.quantity} {p!.unit}. Pesanan tetap bisa dibuat tetapi tidak bisa dikirim sebelum stok cukup.</p>}</div>); })}</div></div>
          <p className="text-sm">Total: <b>{rupiah(total)}</b></p>
          <div className="flex justify-end gap-2 pt-2"><Button variant="secondary" onClick={() => setForm(null)}>Batal</Button><Button onClick={create} disabled={busy || !valid}>{busy ? "Menyimpan..." : "Buat pesanan"}</Button></div></div>}
      </Modal>

      <Modal open={!!detail} onClose={() => setDetail(null)} title={det.data ? `Pesanan #${det.data.id}: ${det.data.customer_name}` : "Detail pesanan"} wide>
        {det.loading ? <LoadingBlock /> : det.error ? <ErrorBlock text={det.error} /> : det.data && (() => { const o = det.data; return (
          <div className="space-y-4 text-sm">
            <ol className="flex flex-wrap gap-1.5" aria-label="Progres status">{PIPE.map((s) => { const cur = PIPE.indexOf(o.status), idx = PIPE.indexOf(s); return (
              <li key={s}><Badge tone={o.status === "Cancelled" ? "gray" : idx < cur ? "green" : idx === cur ? "orange" : "gray"}>{s}</Badge></li>); })}{o.status === "Cancelled" && <li><Badge tone="red">Cancelled</Badge></li>}</ol>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[["Tanggal pesanan", fmtDateTime(o.order_date)], ["Estimasi selesai", fmtDateTime(o.estimated_completion)], ["Total", rupiah(o.total_amount)], ["Pengiriman", o.shipment ? o.shipment.status : "Belum ada"]].map(([l, v]) => <div key={l}><p className="text-xs text-ink-muted">{l}</p><p className="font-medium">{v}</p></div>)}</div>
            <Table><thead><tr><Th>Produk</Th><Th>Jumlah</Th><Th>Harga</Th><Th>Stok tersedia</Th><Th>Cek stok</Th></tr></thead><tbody>{o.items.map((i) => (
              <tr key={i.product_id}><Td>{i.product_name}</Td><Td>{i.quantity} {i.unit}</Td><Td>{rupiah(i.unit_price)}</Td><Td>{i.available} {i.unit}</Td>
                <Td>{["Shipped", "Completed", "Cancelled"].includes(o.status) ? <span className="text-ink-muted">-</span> : i.shortage > 0 ? <Badge tone="red">Kurang {i.shortage}</Badge> : <Badge tone="green">Cukup</Badge>}</Td></tr>))}</tbody></Table>
            {o.at_risk && <p className="flex items-center gap-2 rounded-2xl bg-warning-soft p-3 text-warning"><AlertTriangle className="h-4 w-4" />Pesanan ini berisiko terlambat: {o.stock_short ? "stok belum cukup" : "melewati estimasi penyelesaian"}.</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => { if (!printOrderInvoice(o, me?.business.business_name ?? "SUPPLYMATE")) toast.error("Jendela cetak diblokir browser. Izinkan pop-up untuk situs ini, lalu klik lagi."); }}><Printer className="h-4 w-4" />Cetak Invoice / PDF</Button>
              {(o.next_statuses ?? []).map((n) => n === "Cancelled" ? <Button key={n} variant="secondary" onClick={() => setCancel(o)}>Batalkan pesanan</Button> : <Button key={n} disabled={busy} onClick={() => move(o, n)}>Ubah ke {n}</Button>)}
              {(o.next_statuses ?? []).length === 0 && <p className="text-ink-muted">Pesanan sudah final.</p>}</div></div>); })()}
      </Modal>
      <Confirm open={!!cancel} title="Batalkan pesanan?" text={`Pesanan #${cancel?.id} akan dibatalkan dan tidak bisa dibuka kembali.`} confirmLabel="Batalkan pesanan" busy={busy} onClose={() => setCancel(null)}
        onConfirm={async () => { if (cancel && await run(() => put(`/api/orders/${cancel.id}`, { status: "Cancelled" }), "Pesanan dibatalkan.")) { setCancel(null); det.reload(); } }} />
    </MotionConfig>
  );
}
