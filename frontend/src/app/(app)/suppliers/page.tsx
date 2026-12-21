"use client";
import { MotionConfig } from "framer-motion";
import { CheckCircle2, Eye, Package, Pencil, Plus, Trash2, Users, Warehouse, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Badge, Confirm, Empty, ErrorBlock, GlassCard, KpiCard, LoadingBlock, Modal, PageHeader, SelectField, StatusBadge, Table, TextAreaField, Td, Th, useAction } from "@/components/ui/kit";
import { useAuth } from "@/lib/auth";
import { InventoryList, Supplier } from "@/lib/models";
import { rupiah } from "@/lib/types";
import { del, fmtDay, post, put, useApi } from "@/lib/use-api";

type OfferRow = { product_id: string; price: string; lead: string; availability: string };
const BLANK = { name: "", contact_person: "", phone: "", email: "", address: "", notes: "" };
type Cmp = { product: { id: number; name: string; unit: string }; offers: { supplier_id: number; supplier_name: string; price: number | null; lead_time_days: number | null }[]; cheapest_supplier_id: number | null; fastest_supplier_id: number | null; note: string };

export default function SuppliersPage() {
  const { me } = useAuth();
  const isMgr = me?.user.role !== "staff";
  const { data, error, loading, reload } = useApi<Supplier[]>("/api/suppliers");
  const prods = useApi<InventoryList>("/api/inventory");
  const { run, busy } = useAction(reload);
  const [form, setForm] = useState<{ id?: number; v: typeof BLANK; offers: OfferRow[] } | null>(null);
  const [detail, setDetail] = useState<number | null>(null);
  const det = useApi<Supplier>(detail ? `/api/suppliers/${detail}` : null);
  const [toDelete, setToDelete] = useState<Supplier | null>(null);
  const [cmpId, setCmpId] = useState("");
  const cmp = useApi<Cmp>(cmpId ? `/api/suppliers/compare?product_id=${cmpId}` : null);

  const openForm = (s?: Supplier) => setForm({ id: s?.id, v: s ? { name: s.name, contact_person: s.contact_person ?? "", phone: s.phone ?? "", email: s.email ?? "", address: s.address ?? "", notes: s.notes ?? "" } : BLANK,
    offers: s?.offers.map((o) => ({ product_id: String(o.product_id), price: o.price === null ? "" : String(o.price), lead: o.lead_time_days === null ? "" : String(o.lead_time_days), availability: o.availability ?? "" })) ?? [] });
  async function save() {
    if (!form) return;
    const body = { ...Object.fromEntries(Object.entries(form.v).map(([k, v]) => [k, v.trim() || null])), name: form.v.name.trim(),
      offers: form.offers.filter((o) => o.product_id).map((o) => ({ product_id: Number(o.product_id), price: o.price === "" ? null : Number(o.price), lead_time_days: o.lead === "" ? null : Number(o.lead), availability: o.availability.trim() || null })) };
    if (await run(() => (form.id ? put(`/api/suppliers/${form.id}`, body) : post("/api/suppliers", body)), form.id ? "Supplier diperbarui." : "Supplier ditambahkan.")) setForm(null);
  }
  const setV = (k: keyof typeof BLANK) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => form && setForm({ ...form, v: { ...form.v, [k]: e.target.value } });
  const setO = (i: number, k: keyof OfferRow, v: string) => form && setForm({ ...form, offers: form.offers.map((o, n) => (n === i ? { ...o, [k]: v } : o)) });

  return (
    <MotionConfig reducedMotion="user">
      <PageHeader title="Suppliers" desc="Kelola supplier, harga, dan lead time. Perbandingan hanya memakai data yang benar-benar terisi."
        actions={isMgr ? <Button onClick={() => openForm()}><Plus className="h-4 w-4" />Tambah supplier</Button> : undefined} />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <KpiCard label="Total Supplier" value={data?.length} icon={Users} iconTone="bg-sky-soft text-brand" />
        <KpiCard label="Produk Terhubung" value={data ? data.reduce((acc, s) => acc + s.offers.length, 0) : undefined} icon={Package} iconTone="bg-sky-soft text-brand" />
        <KpiCard label="Total Pengadaan" value={data ? data.reduce((acc, s) => acc + s.procurement_count, 0) : undefined} icon={Warehouse} iconTone="bg-orange-soft text-orange" />
        <KpiCard label="Pengadaan Diterima" value={data ? data.reduce((acc, s) => acc + s.received_count, 0) : undefined} icon={CheckCircle2} iconTone="bg-success-soft text-success" valueTone="text-success" />
      </div>
      <GlassCard className="mb-5">
        {loading ? <LoadingBlock /> : error ? <ErrorBlock text={error} retry={reload} /> : data!.length === 0 ? <Empty icon={Users} title="Belum ada supplier" text="Tambahkan supplier beserta produk, harga, dan lead time-nya." /> : (
          <Table><thead><tr><Th>Supplier</Th><Th>Kontak</Th><Th>Produk disuplai</Th><Th>Riwayat pengadaan</Th><Th className="text-right">Aksi</Th></tr></thead>
            <tbody>{data!.map((s) => (
              <tr key={s.id} className="hover:bg-sky-soft/30"><Td className="font-medium text-navy">{s.name}</Td><Td>{s.contact_person ?? "-"}<div className="text-xs text-ink-muted">{s.phone ?? ""} {s.email ?? ""}</div></Td>
                <Td>{s.offers.length === 0 ? <span className="text-ink-muted">belum diisi</span> : s.offers.map((o) => o.product_name).join(", ")}</Td>
                <Td>{s.procurement_count} pengadaan ({s.received_count} diterima)</Td>
                <Td><div className="flex justify-end gap-1"><Button variant="ghost" size="sm" aria-label={`Detail ${s.name}`} onClick={() => setDetail(s.id)}><Eye className="h-4 w-4" /></Button>
                  {isMgr && <><Button variant="ghost" size="sm" aria-label={`Edit ${s.name}`} onClick={() => openForm(s)}><Pencil className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="sm" aria-label={`Hapus ${s.name}`} onClick={() => setToDelete(s)}><Trash2 className="h-4 w-4 text-danger" /></Button></>}</div></Td></tr>))}</tbody></Table>)}
      </GlassCard>

      <GlassCard>
        <h2 className="text-base font-semibold">Bandingkan Supplier</h2><p className="mb-3 text-xs text-ink-muted">Penanda termurah/tercepat hanya muncul bila ada minimal 2 supplier dengan data harga dan lead time.</p>
        <div className="max-w-sm"><SelectField label="Produk" value={cmpId} onChange={(e) => setCmpId(e.target.value)}><option value="">Pilih produk...</option>{prods.data?.items.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</SelectField></div>
        {cmpId && (cmp.loading ? <div className="mt-3"><LoadingBlock /></div> : cmp.error ? <div className="mt-3"><ErrorBlock text={cmp.error} /></div> : cmp.data && (
          cmp.data.offers.length === 0 ? <p className="mt-3 text-sm text-ink-muted">Belum ada supplier untuk {cmp.data.product.name}.</p> : (
            <div className="mt-3"><Table><thead><tr><Th>Supplier</Th><Th>Harga / {cmp.data.product.unit}</Th><Th>Lead time</Th><Th>Penanda</Th></tr></thead><tbody>{cmp.data.offers.map((o) => (
              <tr key={o.supplier_id}><Td className="font-medium">{o.supplier_name}</Td><Td>{o.price === null ? <span className="text-ink-muted">tidak tersedia</span> : rupiah(o.price)}</Td>
                <Td>{o.lead_time_days === null ? <span className="text-ink-muted">tidak tersedia</span> : `${o.lead_time_days} hari`}</Td>
                <Td><div className="flex gap-1">{cmp.data!.cheapest_supplier_id === o.supplier_id && <Badge tone="green">Termurah</Badge>}{cmp.data!.fastest_supplier_id === o.supplier_id && <Badge tone="blue">Tercepat</Badge>}</div></Td></tr>))}</tbody></Table>
              {cmp.data.cheapest_supplier_id === null && <p className="mt-2 text-xs text-ink-muted">{cmp.data.note}</p>}</div>)))}
      </GlassCard>

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? "Edit supplier" : "Tambah supplier"} wide>
        {form && <div className="space-y-3">
          <div className="grid gap-3 md:grid-cols-2"><Field label="Nama supplier" value={form.v.name} onChange={setV("name")} /><Field label="Nama kontak" value={form.v.contact_person} onChange={setV("contact_person")} />
            <Field label="Telepon" value={form.v.phone} onChange={setV("phone")} /><Field label="Email" type="email" value={form.v.email} onChange={setV("email")} /></div>
          <TextAreaField label="Alamat" value={form.v.address} onChange={setV("address")} /><TextAreaField label="Catatan performa (ditulis sendiri)" value={form.v.notes} onChange={setV("notes")} />
          <div><div className="mb-2 flex items-center justify-between"><h3 className="text-sm font-semibold">Produk yang disuplai</h3>
            <Button size="sm" variant="secondary" onClick={() => setForm({ ...form, offers: [...form.offers, { product_id: "", price: "", lead: "", availability: "" }] })}><Plus className="h-4 w-4" />Tambah baris</Button></div>
            {form.offers.length === 0 && <p className="text-xs text-ink-muted">Belum ada produk. Kosongkan harga/lead time bila belum diketahui, jangan ditebak.</p>}
            <div className="space-y-2">{form.offers.map((o, i) => (
              <div key={i} className="grid grid-cols-[1fr_110px_90px_36px] items-end gap-2">
                <SelectField label={i === 0 ? "Produk" : ""} aria-label="Produk" value={o.product_id} onChange={(e) => setO(i, "product_id", e.target.value)}><option value="">Pilih...</option>{prods.data?.items.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</SelectField>
                <Field label={i === 0 ? "Harga (Rp)" : ""} aria-label="Harga" inputMode="decimal" value={o.price} onChange={(e) => setO(i, "price", e.target.value)} />
                <Field label={i === 0 ? "Lead (hari)" : ""} aria-label="Lead time hari" inputMode="numeric" value={o.lead} onChange={(e) => setO(i, "lead", e.target.value)} />
                <Button variant="ghost" size="icon" className="h-10 w-9" aria-label="Hapus baris" onClick={() => setForm({ ...form, offers: form.offers.filter((_, n) => n !== i) })}><X className="h-4 w-4" /></Button></div>))}</div></div>
          <div className="flex justify-end gap-2 pt-2"><Button variant="secondary" onClick={() => setForm(null)}>Batal</Button><Button onClick={save} disabled={busy || form.v.name.trim().length < 2}>{busy ? "Menyimpan..." : "Simpan"}</Button></div></div>}
      </Modal>

      <Modal open={!!detail} onClose={() => setDetail(null)} title={det.data?.name ?? "Detail supplier"} wide>
        {det.loading ? <LoadingBlock /> : det.error ? <ErrorBlock text={det.error} /> : det.data && (
          <div className="space-y-4 text-sm"><div className="grid gap-3 md:grid-cols-2">{[["Kontak", det.data.contact_person], ["Telepon", det.data.phone], ["Email", det.data.email], ["Alamat", det.data.address]].map(([l, v]) => <div key={l as string}><p className="text-xs text-ink-muted">{l}</p><p className="font-medium">{v || "-"}</p></div>)}</div>
            {det.data.notes && <div><p className="text-xs text-ink-muted">Catatan performa</p><p>{det.data.notes}</p></div>}
            <div><h3 className="mb-2 font-semibold">Produk & harga</h3>{det.data.offers.length === 0 ? <p className="text-ink-muted">Belum diisi.</p> : <Table><thead><tr><Th>Produk</Th><Th>Harga</Th><Th>Lead time</Th></tr></thead><tbody>{det.data.offers.map((o) => <tr key={o.product_id}><Td>{o.product_name}</Td><Td>{o.price === null ? "tidak tersedia" : rupiah(o.price)}</Td><Td>{o.lead_time_days === null ? "tidak tersedia" : `${o.lead_time_days} hari`}</Td></tr>)}</tbody></Table>}</div>
            <div><h3 className="mb-2 font-semibold">Riwayat pengadaan</h3>{!det.data.procurements?.length ? <p className="text-ink-muted">Belum ada pengadaan dari supplier ini. Metrik ketepatan waktu belum bisa dihitung.</p> : <Table><thead><tr><Th>ID</Th><Th>Tanggal</Th><Th>Status</Th><Th>Total</Th></tr></thead><tbody>{det.data.procurements.map((p) => <tr key={p.id}><Td>#{p.id}</Td><Td>{fmtDay(p.created_at)}</Td><Td><StatusBadge s={p.status} /></Td><Td>{rupiah(p.total_cost)}</Td></tr>)}</tbody></Table>}</div></div>)}
      </Modal>
      <Confirm open={!!toDelete} title="Hapus supplier?" text={`Supplier "${toDelete?.name}" akan dihapus. Supplier yang punya riwayat pengadaan tidak bisa dihapus.`} busy={busy}
        onClose={() => setToDelete(null)} onConfirm={async () => { if (toDelete && await run(() => del(`/api/suppliers/${toDelete.id}`), "Supplier dihapus.")) setToDelete(null); }} />
    </MotionConfig>
  );
}
