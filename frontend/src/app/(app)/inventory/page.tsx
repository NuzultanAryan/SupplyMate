"use client";
import { MotionConfig } from "framer-motion";
import { AlertTriangle, Boxes, CheckCircle2, Eye, Package, Pencil, Plus, Search, SlidersHorizontal, Trash2, Wallet, XCircle } from "lucide-react";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Confirm, Empty, ErrorBlock, GlassCard, KpiCard, LoadingBlock, Modal, PageHeader, StatusBadge, Table, Td, Th, useAction } from "@/components/ui/kit";
import { useAuth } from "@/lib/auth";
import { InventoryList, Product, ProductDetail } from "@/lib/models";
import { rupiah, rupiahRingkas } from "@/lib/types";
import { del, fmtDateTime, post, put, useApi } from "@/lib/use-api";

const EMPTY = { sku: "", name: "", category: "Bahan Baku", unit: "pcs", purchase_price: "", selling_price: "", minimum_stock: "", quantity: "" };

export default function InventoryPage() {
  const { me } = useAuth();
  const isMgr = me?.user.role !== "staff";
  const [q, setQ] = useState({ search: "", category: "", status: "", sort: "name", dir: "asc" });
  const qs = new URLSearchParams(Object.entries(q).filter(([, v]) => v)).toString();
  const { data, error, loading, reload } = useApi<InventoryList>(`/api/inventory?${qs}`);
  const chart = useApi<{ date: string; masuk: number; keluar: number }[]>("/api/inventory/movement-chart");
  const { run, busy } = useAction(async () => { await Promise.all([reload(), chart.reload()]); });

  const [form, setForm] = useState<{ id?: number; v: typeof EMPTY } | null>(null);
  const [adjust, setAdjust] = useState<Product | null>(null);
  const [adj, setAdj] = useState({ delta: "", reason: "" });
  const [detail, setDetail] = useState<number | null>(null);
  const det = useApi<ProductDetail>(detail ? `/api/inventory/${detail}` : null);
  const [toDelete, setToDelete] = useState<Product | null>(null);

  const num = (s: string) => Number(s.replace(",", ".")) || 0;
  async function save() {
    if (!form) return;
    const v = form.v;
    const body = { sku: v.sku.trim(), name: v.name.trim(), category: v.category.trim() || "Umum", unit: v.unit.trim() || "pcs",
      purchase_price: num(v.purchase_price), selling_price: num(v.selling_price), minimum_stock: Math.round(num(v.minimum_stock)), quantity: Math.round(num(v.quantity)) };
    const ok = await run(() => (form.id ? put(`/api/inventory/${form.id}`, body) : post("/api/inventory", body)), form.id ? "Produk diperbarui." : "Produk ditambahkan.");
    if (ok) setForm(null);
  }
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement>) => form && setForm({ ...form, v: { ...form.v, [k]: e.target.value } });
  const s = data?.summary;

  return (
    <MotionConfig reducedMotion="user">
      <PageHeader title="Inventory" desc="Kelola produk, stok, dan riwayat pergerakan barang."
        actions={<Button onClick={() => setForm({ v: EMPTY })}><Plus className="h-4 w-4" />Tambah produk</Button>} />
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <KpiCard label="Total Produk" value={s?.total_products} icon={Package} iconTone="bg-sky-soft text-brand" />
        <KpiCard label="SKU Tersedia" value={s?.skus_in_stock} icon={CheckCircle2} iconTone="bg-success-soft text-success" valueTone="text-success" />
        <KpiCard label="Stok Rendah" value={s?.low_stock} icon={AlertTriangle} iconTone="bg-orange-soft text-orange" valueTone="text-orange" />
        <KpiCard label="Habis" value={s?.out_of_stock} icon={XCircle} iconTone="bg-danger-soft text-danger" valueTone="text-danger" />
        <KpiCard label="Nilai Inventori" formattedValue={s ? rupiahRingkas(s.inventory_value) : "-"} hint={s ? rupiah(s.inventory_value) : undefined} icon={Wallet} iconTone="bg-sky-soft text-brand" className="col-span-2 md:col-span-1" />
      </div>

      <GlassCard className="mb-5">
        <div className="mb-4 grid gap-2.5 md:grid-cols-[1fr_180px_180px_190px]">
          <div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-ink-muted" />
            <input aria-label="Cari produk" placeholder="Cari nama atau SKU..." value={q.search} onChange={(e) => setQ({ ...q, search: e.target.value })}
              className="h-10 w-full rounded-control border border-line bg-white pl-9 pr-3 text-sm transition focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10" /></div>
          <select aria-label="Filter kategori" value={q.category} onChange={(e) => setQ({ ...q, category: e.target.value })} className="h-10 rounded-control border border-line bg-white px-3 text-sm transition focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10">
            <option value="">Semua kategori</option>{data?.categories.map((c) => <option key={c}>{c}</option>)}</select>
          <select aria-label="Filter status" value={q.status} onChange={(e) => setQ({ ...q, status: e.target.value })} className="h-10 rounded-control border border-line bg-white px-3 text-sm transition focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10">
            <option value="">Semua status</option>{["In Stock", "Low Stock", "Out of Stock", "Overstock"].map((c) => <option key={c}>{c}</option>)}</select>
          <div className="flex gap-2"><select aria-label="Urutkan" value={q.sort} onChange={(e) => setQ({ ...q, sort: e.target.value })} className="h-10 min-w-0 flex-1 rounded-control border border-line bg-white px-3 text-sm transition focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10">
            <option value="name">Nama</option><option value="quantity">Stok</option><option value="status">Status</option><option value="category">Kategori</option></select>
            <Button variant="secondary" size="icon" aria-label="Balik urutan" onClick={() => setQ({ ...q, dir: q.dir === "asc" ? "desc" : "asc" })}><SlidersHorizontal className="h-4 w-4" /></Button></div>
        </div>
        {loading ? <LoadingBlock /> : error ? <ErrorBlock text={error} retry={reload} /> : data!.items.length === 0 ? (
          <Empty icon={Boxes} title={qs ? "Tidak ada produk yang cocok" : "Belum ada produk"} text={qs ? "Ubah kata kunci atau filter." : "Tambahkan produk pertama Anda untuk mulai memantau stok."} />
        ) : (
          <Table><thead><tr><Th>Produk</Th><Th>SKU</Th><Th>Kategori</Th><Th>Stok</Th><Th>Minimum</Th><Th>Status</Th><Th className="text-right">Aksi</Th></tr></thead>
            <tbody>{data!.items.map((p) => (
              <tr key={p.id} className="hover:bg-sky-soft/30"><Td className="font-medium text-navy">{p.name}</Td><Td className="font-mono text-xs text-ink-muted">{p.sku}</Td><Td>{p.category}</Td>
                <Td className="tabular-nums">{p.quantity} {p.unit}</Td><Td className="tabular-nums">{p.minimum_stock} {p.unit}</Td><Td><StatusBadge s={p.status} /></Td>
                <Td><div className="flex justify-end gap-1">
                  <Button variant="ghost" size="sm" aria-label={`Detail ${p.name}`} onClick={() => setDetail(p.id)}><Eye className="h-4 w-4" /></Button>
                  <Button variant="ghost" size="sm" onClick={() => { setAdjust(p); setAdj({ delta: "", reason: "" }); }}>Stok</Button>
                  <Button variant="ghost" size="sm" aria-label={`Edit ${p.name}`} onClick={() => setForm({ id: p.id, v: { sku: p.sku, name: p.name, category: p.category, unit: p.unit, purchase_price: String(p.purchase_price), selling_price: String(p.selling_price), minimum_stock: String(p.minimum_stock), quantity: "0" } })}><Pencil className="h-4 w-4" /></Button>
                  {isMgr && <Button variant="ghost" size="sm" aria-label={`Hapus ${p.name}`} onClick={() => setToDelete(p)}><Trash2 className="h-4 w-4 text-danger" /></Button>}</div></Td></tr>))}</tbody></Table>
        )}
      </GlassCard>

      <GlassCard>
        <h2 className="mb-1 text-base font-semibold">Pergerakan Stok (30 hari)</h2><p className="mb-3 text-xs text-ink-muted">Jumlah unit masuk dan keluar per hari, dari riwayat pergerakan stok.</p>
        {!chart.data?.length ? <p className="rounded-control bg-sky-soft/70 p-4 text-center text-sm text-ink-muted">Belum ada pergerakan stok dalam 30 hari terakhir.</p> : (
          <ResponsiveContainer width="100%" height={220}><BarChart data={chart.data}><CartesianGrid vertical={false} stroke="#E2E8F0" />
            <XAxis dataKey="date" tickFormatter={(v: string) => v.slice(5)} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis width={40} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
            <Tooltip /><Legend /><Bar dataKey="masuk" name="Masuk" fill="#2563EB" radius={[6, 6, 0, 0]} /><Bar dataKey="keluar" name="Keluar" fill="#F97316" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer>)}
      </GlassCard>

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? "Edit produk" : "Tambah produk"}>
        {form && <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3"><Field label="SKU" value={form.v.sku} onChange={set("sku")} /><Field label="Nama produk" value={form.v.name} onChange={set("name")} /></div>
          <div className="grid grid-cols-2 gap-3"><Field label="Kategori" value={form.v.category} onChange={set("category")} /><Field label="Satuan" value={form.v.unit} onChange={set("unit")} /></div>
          <div className="grid grid-cols-2 gap-3"><Field label="Harga beli (Rp)" inputMode="decimal" placeholder="0" value={form.v.purchase_price} onChange={set("purchase_price")} /><Field label="Harga jual (Rp)" inputMode="decimal" placeholder="0" value={form.v.selling_price} onChange={set("selling_price")} /></div>
          <div className="grid grid-cols-2 gap-3"><Field label="Stok minimum" inputMode="numeric" placeholder="0" value={form.v.minimum_stock} onChange={set("minimum_stock")} />
            {!form.id && <Field label="Stok awal" inputMode="numeric" placeholder="0" value={form.v.quantity} onChange={set("quantity")} />}</div>
          {form.id && <p className="text-xs text-ink-muted">Untuk mengubah jumlah stok, gunakan tombol &quot;Stok&quot; agar tercatat di riwayat.</p>}
          <div className="flex justify-end gap-2 pt-2"><Button variant="secondary" onClick={() => setForm(null)}>Batal</Button><Button onClick={save} disabled={busy || !form.v.sku.trim() || !form.v.name.trim()}>{busy ? "Menyimpan..." : "Simpan"}</Button></div></div>}
      </Modal>

      <Modal open={!!adjust} onClose={() => setAdjust(null)} title={`Sesuaikan stok: ${adjust?.name ?? ""}`}>
        {adjust && <div className="space-y-3"><p className="text-sm text-ink-muted">Stok saat ini {adjust.quantity} {adjust.unit}. Isi angka positif untuk menambah, negatif untuk mengurangi.</p>
          <Field label="Perubahan (+/-)" inputMode="numeric" value={adj.delta} onChange={(e) => setAdj({ ...adj, delta: e.target.value })} placeholder="contoh: 10 atau -5" />
          <Field label="Alasan" value={adj.reason} onChange={(e) => setAdj({ ...adj, reason: e.target.value })} placeholder="contoh: stok opname" />
          <div className="flex justify-end gap-2 pt-2"><Button variant="secondary" onClick={() => setAdjust(null)}>Batal</Button>
            <Button disabled={busy || !Number(adj.delta) || adj.reason.trim().length < 3} onClick={async () => { if (await run(() => post(`/api/inventory/${adjust.id}/adjust`, { delta: Math.round(Number(adj.delta)), reason: adj.reason.trim() }), "Stok diperbarui.")) setAdjust(null); }}>Simpan</Button></div></div>}
      </Modal>

      <Modal open={!!detail} onClose={() => setDetail(null)} title={det.data?.name ?? "Detail produk"} wide>
        {det.loading ? <LoadingBlock /> : det.error ? <ErrorBlock text={det.error} /> : det.data && (
          <div className="space-y-4"><div className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
            {[["SKU", det.data.sku], ["Kategori", det.data.category], ["Stok", `${det.data.quantity} ${det.data.unit}`], ["Minimum", `${det.data.minimum_stock} ${det.data.unit}`], ["Harga beli", rupiah(det.data.purchase_price)], ["Harga jual", rupiah(det.data.selling_price)], ["Diperbarui", fmtDateTime(det.data.updated_at)]].map(([l, v]) => <div key={l}><p className="text-xs text-ink-muted">{l}</p><p className="font-medium">{v}</p></div>)}
            <div><p className="text-xs text-ink-muted">Status</p><StatusBadge s={det.data.status} /></div></div>
            <div><h3 className="mb-2 text-sm font-semibold">Supplier</h3>{det.data.suppliers.length === 0 ? <p className="text-sm text-ink-muted">Belum ada supplier untuk produk ini.</p> :
              <ul className="space-y-1 text-sm">{det.data.suppliers.map((x) => <li key={x.supplier_id}>{x.name}: {x.price === null ? "harga belum diisi" : rupiah(x.price)}, lead time {x.lead_time_days === null ? "belum diisi" : `${x.lead_time_days} hari`}</li>)}</ul>}</div>
            <div><h3 className="mb-2 text-sm font-semibold">Riwayat pergerakan stok</h3>{det.data.movements.length === 0 ? <p className="text-sm text-ink-muted">Belum ada riwayat.</p> :
              <Table><thead><tr><Th>Waktu</Th><Th>Jenis</Th><Th>Jumlah</Th><Th>Keterangan</Th></tr></thead><tbody>{det.data.movements.map((m) => (
                <tr key={m.id}><Td>{fmtDateTime(m.created_at)}</Td><Td>{m.type}</Td><Td className={m.quantity > 0 ? "text-success" : "text-danger"}>{m.quantity > 0 ? "+" : ""}{m.quantity}</Td><Td>{m.description}</Td></tr>))}</tbody></Table>}</div></div>)}
      </Modal>

      <Confirm open={!!toDelete} title="Hapus produk?" text={`Produk "${toDelete?.name}" beserta riwayat stoknya akan dihapus permanen. Produk yang sudah dipakai pesanan atau pengadaan tidak bisa dihapus.`}
        busy={busy} onClose={() => setToDelete(null)} onConfirm={async () => { if (toDelete && await run(() => del(`/api/inventory/${toDelete.id}`), "Produk dihapus.")) setToDelete(null); }} />
    </MotionConfig>
  );
}
