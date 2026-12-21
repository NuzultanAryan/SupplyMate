"use client";
import { motion } from "framer-motion";
import { ArrowRight, Factory, Home, PackageCheck, ShoppingCart, Warehouse } from "lucide-react";
import { fmtDate, STATUS_STYLE } from "@/lib/tracking";
import { ShipmentStatus, Summary, TrackedShipment, rupiahRingkas } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Glass } from "./panels";

const STAGES = [
  { key: "supplier", label: "SUPPLIER", icon: Factory }, { key: "warehouse", label: "WAREHOUSE", icon: Warehouse },
  { key: "inventory", label: "INVENTORY", icon: PackageCheck }, { key: "order", label: "ORDER", icon: ShoppingCart }, { key: "customer", label: "CUSTOMER", icon: Home },
];
const ACTIVE: Record<ShipmentStatus, string> = { Preparing: "inventory", Ready: "order", "In Transit": "customer", Delayed: "customer", Delivered: "customer" };

export function SupplyFlowSection({ d, shipments, status }: { d: Summary; shipments: TrackedShipment[]; status: ShipmentStatus | null }) {
  const active = status ? ACTIVE[status] : null;
  const counts: Record<string, string> = {
    supplier: `${d.supplier_count} supplier`, warehouse: `${(d.procurement_by_status["Ordered"] ?? 0) + (d.procurement_by_status["Approved"] ?? 0)} pasokan masuk`,
    inventory: `${d.total_products} produk`, order: `${d.pending_orders} pesanan tertunda`, customer: `${d.shipments_delivered} terkirim`,
  };
  const outgoing = shipments.filter((s) => s.status !== "Delivered").slice(0, 4);
  return (
    <Glass className="space-y-5">
      <div><h2 className="text-base font-semibold">Live Supply Flow</h2><p className="text-xs text-ink-muted">Tahap yang disorot mengikuti status pengiriman yang sedang dipilih.</p></div>
      <ol className="flex flex-wrap items-center gap-2" aria-label="Alur pasokan">
        {STAGES.map((s, i) => (
          <li key={s.key} className="flex items-center gap-2">
            <motion.div animate={{ scale: active === s.key ? 1.04 : 1 }} className={cn("flex items-center gap-2.5 rounded-2xl border px-3.5 py-2.5",
              active === s.key ? "border-brand bg-brand text-white shadow-soft" : "border-line/70 bg-canvas/70")}>
              <s.icon className="h-5 w-5" /><div><p className="text-[11px] font-semibold tracking-wide">{s.label}</p><p className={cn("text-[11px]", active === s.key ? "text-blue-100" : "text-ink-muted")}>{counts[s.key]}</p></div>
            </motion.div>
            {i < STAGES.length - 1 && <ArrowRight className="h-4 w-4 text-ink-muted" aria-hidden />}
          </li>))}
      </ol>
      <div className="grid gap-4 lg:grid-cols-3">
        <div><h3 className="mb-2 text-sm font-semibold">Incoming Supplies</h3>
          {d.incoming_supplies.length === 0 ? <p className="rounded-control bg-sky-soft/70 p-3 text-sm text-ink-muted">Tidak ada pengadaan terbuka.</p> :
            <ul className="space-y-2">{d.incoming_supplies.map((p) => (
              <li key={p.id} className="rounded-2xl border border-line/60 bg-canvas/65 p-3 text-sm"><div className="flex justify-between gap-2"><b className="truncate text-navy">{p.supplier_name}</b><span className="shrink-0 rounded-full bg-sky-soft px-2 text-xs font-medium text-brand">{p.status}</span></div>
                <p className="text-xs text-ink-muted">{p.items.join(", ")} · {rupiahRingkas(p.total_cost)}</p></li>))}</ul>}</div>
        <div><h3 className="mb-2 text-sm font-semibold">Warehouse Operations</h3>
          <ul className="space-y-2">{d.stock.filter((s) => s.status === "Low Stock" || s.status === "Out of Stock").slice(0, 4).map((s) => (
            <li key={s.id} className="flex items-center justify-between rounded-2xl border border-line/60 bg-canvas/65 p-3 text-sm"><span className="font-medium text-navy">{s.name}</span><span className="text-xs font-medium text-orange">{s.quantity}/{s.minimum} {s.unit}</span></li>))}
            {d.low_stock_count + d.out_of_stock_count === 0 && <li className="rounded-control bg-sky-soft/70 p-3 text-sm text-ink-muted">Semua stok di atas minimum.</li>}</ul></div>
        <div><h3 className="mb-2 text-sm font-semibold">Outgoing Distribution</h3>
          {outgoing.length === 0 ? <p className="rounded-control bg-sky-soft/70 p-3 text-sm text-ink-muted">Tidak ada pengiriman berjalan.</p> :
            <ul className="space-y-2">{outgoing.map((s) => (
              <li key={s.id} className="rounded-2xl border border-line/60 bg-canvas/65 p-3 text-sm"><div className="flex justify-between gap-2"><b className="text-navy">{s.code}</b><span className={cn("rounded-full px-2 text-xs", STATUS_STYLE[s.status])}>{s.status}</span></div>
                <p className="truncate text-xs text-ink-muted">{s.customer_name} · {fmtDate(s.estimated_delivery)}</p></li>))}</ul>}</div>
      </div>
    </Glass>
  );
}
