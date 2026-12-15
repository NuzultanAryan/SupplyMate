"use client";
import { motion } from "framer-motion";
import { memo } from "react";
import { AlertTriangle, Boxes, CheckCircle2, ClipboardCheck, Gauge, Info, Lightbulb, PackageSearch, Truck, Wallet } from "lucide-react";
import Link from "next/link";
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AnimatedNumber } from "@/components/motion/animated-number";
import { rupiahRingkas, Severity, Summary } from "@/lib/types";
import { cn } from "@/lib/utils";

export function Glass({ children, delay = 0, className }: { children: React.ReactNode; delay?: number; className?: string }) {
  return (
    <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, delay, ease: "easeOut" }}
      whileHover={{ y: -2 }} className={cn("rounded-card border border-white/80 bg-white/80 p-4 shadow-soft backdrop-blur-md", className)}>
      {children}
    </motion.section>
  );
}
const Head = ({ icon: Icon, title, hint }: { icon: React.ElementType; title: string; hint?: string }) => (
  <div className="mb-3 flex items-center gap-2.5">
    <span className="grid h-8 w-8 place-items-center rounded-xl bg-sky-soft text-brand"><Icon className="h-4 w-4" /></span>
    <div><h2 className="text-sm font-semibold leading-tight">{title}</h2>{hint && <p className="text-[11px] text-ink-muted">{hint}</p>}</div>
  </div>
);
const SEV: Record<Severity, string> = { danger: "bg-danger-soft text-danger", warning: "bg-orange-soft text-orange", info: "bg-sky-soft text-brand" };
const Bar2 = ({ pct, color }: { pct: number; color: string }) => (
  <div className="h-2 overflow-hidden rounded-full bg-sky-soft"><motion.div className={cn("h-full rounded-full", color)} initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.8, ease: "easeOut" }} /></div>
);

export const InventoryPanel = memo(function InventoryPanel({ d, delay }: { d: Summary; delay?: number }) {
  const cell = (label: string, v: number, tone = "") => (
    <div className="rounded-2xl bg-white/70 p-3"><p className="text-[11px] text-ink-muted">{label}</p><p className={cn("text-2xl font-semibold", tone)}><AnimatedNumber value={v} /></p></div>
  );
  return (
    <Glass delay={delay}>
      <Head icon={Boxes} title="Inventory Overview" hint="Dari database" />
      <div className="grid grid-cols-2 gap-2">
        {cell("Total Produk", d.total_products)}{cell("SKU Tersedia", d.skus_in_stock, "text-success")}
        {cell("Stok Rendah", d.low_stock_count, "text-orange")}{cell("Habis", d.out_of_stock_count, "text-danger")}
      </div>
      <div className="mt-2 flex items-center gap-2 rounded-2xl bg-white/70 p-3 text-sm"><Wallet className="h-4 w-4 text-orange" />
        <span className="text-ink-muted">Nilai inventori</span><b className="ml-auto"><AnimatedNumber value={d.inventory_value} format={(n) => rupiahRingkas(n)} /></b></div>
    </Glass>
  );
});

export const FlowPanel = memo(function FlowPanel({ d, delay }: { d: Summary; delay?: number }) {
  const incoming = (d.procurement_by_status["Ordered"] ?? 0) + (d.procurement_by_status["Approved"] ?? 0);
  const pct = d.shipments_total ? Math.round(d.shipments_delivered / d.shipments_total * 100) : 0;
  const row = (label: string, v: number) => <div className="flex justify-between text-sm"><span className="text-ink-muted">{label}</span><b><AnimatedNumber value={v} /></b></div>;
  return (
    <Glass delay={delay}>
      <Head icon={Truck} title="Live Supply Flow" hint="Pengadaan masuk dan distribusi keluar" />
      <div className="space-y-2">{row("Pasokan masuk (Approved/Ordered)", incoming)}{row("Pengiriman aktif", d.active_shipments)}{row("Pesanan terkirim", d.shipments_delivered)}</div>
      <div className="mt-3"><div className="mb-1 flex justify-between text-[11px] text-ink-muted"><span>Progres pengiriman selesai</span><span>{pct}%</span></div><Bar2 pct={pct} color="bg-success" /></div>
    </Glass>
  );
});

export const AlertsPanel = memo(function AlertsPanel({ d, delay }: { d: Summary; delay?: number }) {
  const low = d.alerts.filter((a) => a.severity !== "info");
  const rows: { sev: Severity | "ok"; title: string; detail: string }[] = [
    low.length ? { sev: low.some((a) => a.severity === "danger") ? "danger" : "warning", title: `Stok rendah: ${low.length} produk`, detail: low.slice(0, 2).map((a) => a.title.replace(" di bawah minimum", "")).join(", ") }
      : { sev: "ok", title: "Stok aman", detail: "Tidak ada produk di bawah minimum" },
    d.at_risk_orders.length ? { sev: "danger", title: `Risiko pemenuhan: ${d.at_risk_orders.length} pesanan`, detail: d.at_risk_orders[0].reasons[0] ?? "" }
      : { sev: "ok", title: "Pemenuhan aman", detail: "Stok cukup untuk pesanan tertunda" },
    d.pending_approvals ? { sev: "warning", title: `Menunggu persetujuan: ${d.pending_approvals}`, detail: "Buka Approval Center" }
      : { sev: "ok", title: "Tidak ada persetujuan tertunda", detail: "Approval Center kosong" },
    d.shipments_delayed ? { sev: "warning", title: `Pengiriman terlambat: ${d.shipments_delayed}`, detail: "Status Delayed" }
      : { sev: "ok", title: "Tidak ada keterlambatan", detail: "Semua pengiriman sesuai status" },
  ];
  return (
    <Glass delay={delay}>
      <Head icon={AlertTriangle} title="System Alerts" hint="Dihitung dari stok, pesanan, approval, pengiriman" />
      <ul className="space-y-1.5">{rows.map((r, i) => (
        <li key={i} className="flex items-start gap-2.5 rounded-2xl bg-white/70 p-2.5">
          <span className={cn("mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg", r.sev === "ok" ? "bg-success-soft text-success" : SEV[r.sev])}>
            {r.sev === "ok" ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}</span>
          <div className="min-w-0"><p className="text-[13px] font-medium leading-tight">{r.title}</p><p className="truncate text-[11px] text-ink-muted">{r.detail}</p></div>
        </li>))}</ul>
    </Glass>
  );
});

export const InsightsPanel = memo(function InsightsPanel({ d, delay }: { d: Summary; delay?: number }) {
  return (
    <Glass delay={delay}>
      <Head icon={Lightbulb} title="AI Business Insights" hint="Ringkasan otomatis berbasis aturan data" />
      <ul className="space-y-1.5">{d.insights.slice(0, 4).map((i, k) => (
        <li key={k} className="flex gap-2 rounded-2xl bg-white/70 p-2.5 text-[12.5px] leading-snug">
          <span className={cn("mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md", SEV[i.severity])}>{i.severity === "info" ? <Info className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}</span>{i.text}</li>))}</ul>
      <p className="mt-2 text-[11px] text-ink-muted">{d.insights_source} <Link href="/assistant" className="font-medium text-brand">AI Assistant</Link></p>
    </Glass>
  );
});

export const PerformancePanel = memo(function PerformancePanel({ d, delay }: { d: Summary; delay?: number }) {
  const m = (label: string, v: number | null, hint: string) => (
    <div><div className="mb-1 flex justify-between text-sm"><span>{label}</span><b>{v === null ? "Belum ada data" : <><AnimatedNumber value={v} />%</>}</b></div>
      {v !== null && <Bar2 pct={v} color={v >= 70 ? "bg-success" : "bg-orange"} />}<p className="mt-0.5 text-[11px] text-ink-muted">{hint}</p></div>
  );
  const proc = Object.values(d.procurement_by_status).reduce((a, b) => a + b, 0);
  return (
    <Glass delay={delay} className="h-full">
      <Head icon={Gauge} title="Performance Insights" hint="Hanya dihitung bila datanya ada" />
      <div className="space-y-3">
        {m("Order Fulfillment Rate", d.fulfillment_rate, "Pesanan Completed dari semua pesanan non-batal")}
        {m("Delivery Performance", d.delivery_performance, "Delivered dibanding Delivered + Delayed")}
        <div className="flex justify-between text-sm"><span>Aktivitas Procurement</span><b><AnimatedNumber value={proc} /> pengadaan</b></div>
        <div className="flex justify-between text-sm"><span>Inventory Turnover</span><span className="text-xs text-ink-muted">Belum cukup riwayat penjualan</span></div>
      </div>
    </Glass>
  );
});

export const SnapshotPanel = memo(function SnapshotPanel({ d, delay }: { d: Summary; delay?: number }) {
  const data = d.stock.filter((s) => s.pct_of_minimum !== null);
  return (
    <Glass delay={delay} className="h-full">
      <Head icon={PackageSearch} title="Inventory Snapshot" hint="Stok dibanding minimum (100% = minimum)" />
      {data.length === 0 ? <p className="rounded-control bg-sky-soft/70 p-4 text-center text-sm text-ink-muted">Belum ada produk.</p> : (
        <ResponsiveContainer width="100%" height={190}>
          <BarChart data={data}>
            <CartesianGrid vertical={false} stroke="#E2E8F0" />
            <XAxis dataKey="name" tickFormatter={(v: string) => v.slice(0, 5)} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
            <YAxis width={36} tickFormatter={(v: number) => `${v}%`} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
            <Tooltip formatter={(v) => [`${v}% dari minimum`, "Stok"]} />
            <ReferenceLine y={100} stroke="#F97316" strokeDasharray="4 4" />
            <Bar dataKey="pct_of_minimum" radius={[6, 6, 0, 0]} animationDuration={900}>
              {data.map((s) => <Cell key={s.id} fill={(s.pct_of_minimum ?? 0) < 100 ? "#F97316" : "#2563EB"} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      )}
    </Glass>
  );
});
export { ClipboardCheck };
