"use client";
import { MotionConfig } from "framer-motion";
import { AlertTriangle, CheckCircle2, Clock, Package, Plus, Truck } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { WarehouseScene } from "@/components/dashboard/warehouse-scene";
import { TrackingCard } from "@/components/tracking/tracking-card";
import { TrackingTimeline } from "@/components/tracking/tracking-timeline";
import { useTrackingSim } from "@/components/tracking/use-tracking-sim";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Empty, ErrorBlock, GlassCard, KpiCard, LoadingBlock, Modal, PageHeader, SelectField, StatusBadge, Table, Td, Th, useAction } from "@/components/ui/kit";
import { api } from "@/lib/api";
import { ShipList } from "@/lib/models";
import { TrackingResponse } from "@/lib/types";
import { fmtDateTime, post, put, toIso, useApi } from "@/lib/use-api";

const NONE: TrackingResponse["shipments"] = [];

export default function DistributionPage() {
  const list = useApi<ShipList>("/api/shipments");
  const [tr, setTr] = useState<TrackingResponse | null>(null);
  const loadTr = useCallback(() => api<TrackingResponse>("/api/shipments/tracking").then(setTr).catch(() => undefined), []);
  useEffect(() => { loadTr(); const t = setInterval(loadTr, 30000); return () => clearInterval(t); }, [loadTr]);
  const { run, busy } = useAction(async () => { await Promise.all([list.reload(), loadTr()]); });
  const shipments = tr?.shipments ?? NONE;
  const sim = useTrackingSim(shipments);
  const [form, setForm] = useState<{ order_id: string; courier: string; tracking: string; eta: string } | null>(null);
  const status = sim.selected ? (sim.arrived ? "Delivered" : sim.selected.status) : null;

  return (
    <MotionConfig reducedMotion="user">
      <PageHeader title="Distribution" desc="Pantau pengiriman dengan komponen tracking yang sama seperti di Command Center."
        actions={<Button onClick={() => setForm({ order_id: "", courier: "", tracking: "", eta: "" })} disabled={!list.data?.orders_without_shipment.length}><Plus className="h-4 w-4" />Catat pengiriman</Button>} />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <KpiCard label="Total Pengiriman" value={list.data?.items.length} icon={Package} iconTone="bg-sky-soft text-brand" />
        <KpiCard label="Dalam Perjalanan" value={list.data ? list.data.items.filter((x) => x.status === "In Transit").length : undefined} icon={Truck} iconTone="bg-sky-soft text-brand" />
        <KpiCard label="Terlambat" value={list.data?.delayed.length} icon={Clock} iconTone={list.data?.delayed.length ? "bg-danger-soft text-danger" : "bg-sky-soft text-brand"} valueTone={list.data?.delayed.length ? "text-danger" : "text-navy"} />
        <KpiCard label="Terkirim" value={list.data ? list.data.items.filter((x) => x.status === "Delivered").length : undefined} icon={CheckCircle2} iconTone="bg-success-soft text-success" valueTone="text-success" />
      </div>
      {list.data && list.data.delayed.length > 0 && (
        <div role="alert" className="mb-4 flex items-start gap-2 rounded-2xl border border-danger/20 bg-danger-soft p-3.5 text-sm text-danger"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{list.data.delayed.length} pengiriman berstatus Delayed: {list.data.delayed.map((d) => `${d.tracking_number ?? `#${d.id}`} (${d.customer_name})`).join(", ")}.</span></div>)}
      <div className="mb-5 grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <GlassCard className="p-3 sm:p-4"><div className="relative h-[300px] overflow-hidden rounded-2xl bg-[#F8FAFF] sm:h-[390px]"><WarehouseScene shipments={shipments} progress={sim.progress} selectedId={sim.selectedId} /></div></GlassCard>
        <div className="space-y-4"><TrackingCard shipments={shipments} sim={sim} />
          <GlassCard><h2 className="mb-3 text-sm font-semibold">Shipment Detail Timeline <span className="ml-1 rounded-full bg-warning-soft px-2 py-0.5 text-[11px] text-warning">Demo Tracking</span></h2>
            {sim.selected && status ? <div className="space-y-3"><TrackingTimeline status={status} /><p className="text-xs text-ink-muted">{tr?.note}</p></div> : <p className="text-sm text-ink-muted">Pilih pengiriman untuk melihat timeline.</p>}</GlassCard></div>
      </div>

      <GlassCard>
        <h2 className="mb-3 text-base font-semibold">Daftar & Riwayat Pengiriman</h2>
        {list.loading ? <LoadingBlock /> : list.error ? <ErrorBlock text={list.error} retry={list.reload} /> : list.data!.items.length === 0 ? <Empty icon={Truck} title="Belum ada pengiriman" text="Pengiriman dibuat otomatis saat pesanan menjadi Ready to Ship, atau catat manual." /> : (
          <Table><thead><tr><Th>Resi</Th><Th>Pesanan</Th><Th>Tujuan</Th><Th>Kurir</Th><Th>Estimasi tiba</Th><Th>Status</Th><Th>Ubah status</Th><Th className="text-right">Aksi cepat</Th></tr></thead>
            <tbody>{list.data!.items.map((s) => (
              <tr
                key={s.id}
                onClick={() => sim.select(s.id)}
                className={sim.selectedId === s.id ? "cursor-pointer bg-sky-soft/55" : "cursor-pointer hover:bg-sky-soft/25"}
              >
                <Td className="font-semibold text-navy">{s.tracking_number ?? `#${s.id}`}</Td><Td>#{s.order_id}</Td><Td>{s.customer_name}</Td><Td>{s.courier ?? "-"}</Td><Td>{fmtDateTime(s.estimated_delivery)}</Td><Td><StatusBadge s={s.status} /></Td>
                <Td><div onClick={(e) => e.stopPropagation()}><select aria-label={`Status pengiriman ${s.id}`} value={s.status} disabled={busy} onChange={(e) => run(() => put(`/api/shipments/${s.id}`, { status: e.target.value }), "Status pengiriman diperbarui.")} className="h-9 rounded-xl border border-line bg-white px-2 text-xs">{list.data!.statuses.map((x) => <option key={x}>{x}</option>)}</select></div></Td>
                <Td className="text-right"><div onClick={(e) => e.stopPropagation()}>
                  {s.status !== "Delivered" ? (
                    <Button size="sm" variant="secondary" disabled={busy} onClick={() => run(() => put(`/api/shipments/${s.id}`, { status: "Delivered" }), `Pengiriman ${s.tracking_number ?? `#${s.id}`} selesai diterima.`)}>
                      <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                      Terkirim
                    </Button>
                  ) : (
                    <span className="text-xs font-medium text-success">Selesai</span>
                  )}
                </div></Td>
              </tr>))}</tbody></Table>)}
      </GlassCard>

      <Modal open={!!form} onClose={() => setForm(null)} title="Catat pengiriman">
        {form && <div className="space-y-3">
          <SelectField label="Pesanan" value={form.order_id} onChange={(e) => setForm({ ...form, order_id: e.target.value })}><option value="">Pilih pesanan...</option>{list.data?.orders_without_shipment.map((o) => <option key={o.id} value={o.id}>#{o.id} {o.customer_name} ({o.status})</option>)}</SelectField>
          <Field label="Kurir / layanan" value={form.courier} onChange={(e) => setForm({ ...form, courier: e.target.value })} /><Field label="Nomor resi (jika ada)" value={form.tracking} onChange={(e) => setForm({ ...form, tracking: e.target.value })} />
          <Field label="Estimasi tiba (jika ada)" type="datetime-local" value={form.eta} onChange={(e) => setForm({ ...form, eta: e.target.value })} />
          <div className="flex justify-end gap-2 pt-2"><Button variant="secondary" onClick={() => setForm(null)}>Batal</Button>
            <Button disabled={busy || !form.order_id} onClick={async () => { if (await run(() => post("/api/shipments", { order_id: Number(form.order_id), courier: form.courier.trim() || null, tracking_number: form.tracking.trim() || null, estimated_delivery: toIso(form.eta) }), "Pengiriman dicatat.")) setForm(null); }}>Simpan</Button></div></div>}
      </Modal>
    </MotionConfig>
  );
}
