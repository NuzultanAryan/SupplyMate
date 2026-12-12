"use client";
import { motion } from "framer-motion";
import { Pause, Play, RotateCcw } from "lucide-react";
import { useState } from "react";
import { fmtDate, STATUS_STYLE } from "@/lib/tracking";
import { ShipmentStatus, TrackedShipment } from "@/lib/types";
import { cn } from "@/lib/utils";
import { TrackingSim } from "./use-tracking-sim";

const FILTERS: { label: string; match: (s: ShipmentStatus) => boolean }[] = [
  { label: "Semua status", match: () => true },
  { label: "In Transit", match: (s) => s === "In Transit" },
  { label: "Delayed", match: (s) => s === "Delayed" },
  { label: "Preparing / Ready", match: (s) => s === "Preparing" || s === "Ready" },
  { label: "Delivered", match: (s) => s === "Delivered" },
];

/** Komponen tracking yang sama dipakai di Command Center dan halaman Distribution. */
export function TrackingCard({ shipments, sim, className }: { shipments: TrackedShipment[]; sim: TrackingSim; className?: string }) {
  const [filter, setFilter] = useState(0);
  const { selected: s } = sim;
  if (!s) {
    return <div className={cn("rounded-card border border-white/80 bg-white/90 p-4 text-sm text-ink-muted shadow-soft backdrop-blur-md", className)}>
      Belum ada pengiriman. Buat pesanan dan pengiriman agar pelacakan tampil di sini.</div>;
  }
  const status: ShipmentStatus = sim.arrived ? "Delivered" : s.status;
  const pct = Math.round(sim.selectedProgress * 100);
  const visible = shipments.filter((x) => FILTERS[filter].match(x.status));
  const list = visible.some((x) => x.id === s.id) ? visible : [s, ...visible];
  return (
    <div className={cn("rounded-card border border-white/80 bg-white/90 p-4 shadow-soft backdrop-blur-md", className)}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-base font-semibold">Shipment {s.code}</h3>
        <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", STATUS_STYLE[status])}>{status}{sim.arrived ? " (simulasi)" : ""}</span>
        <span className="ml-auto rounded-full bg-warning-soft px-2.5 py-0.5 text-[11px] font-semibold text-warning">Demo Tracking</span>
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
        <div><dt className="text-ink-muted">Kurir</dt><dd className="truncate font-medium">{s.courier ?? "-"}</dd></div>
        <div><dt className="text-ink-muted">Tujuan</dt><dd className="truncate font-medium">{s.customer_name}</dd></div>
        <div><dt className="text-ink-muted">Estimasi tiba</dt><dd className="truncate font-medium">{fmtDate(s.estimated_delivery)}</dd></div>
      </dl>
      <div className="mt-3 flex items-center gap-3">
        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-sky-soft" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progres pengiriman">
          <motion.div className="h-full rounded-full bg-gradient-to-r from-orange to-brand" animate={{ width: `${pct}%` }} transition={{ duration: 0.4, ease: "easeOut" }} />
        </div>
        <span className="w-10 text-right text-sm font-semibold tabular-nums">{pct}%</span>
      </div>
      {!sim.canMove && <p className="mt-2 text-xs text-ink-muted">Pengiriman belum berangkat atau sudah selesai, jadi tidak ada pergerakan untuk disimulasikan.</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button onClick={sim.toggle} disabled={!sim.canMove} aria-label={sim.playing ? "Jeda simulasi" : "Putar simulasi"}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-brand px-3 text-sm font-medium text-white transition-transform active:scale-95 disabled:opacity-50">
          {sim.playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}{sim.playing ? "Pause" : "Play"}
        </button>
        <button onClick={sim.reset} aria-label="Reset simulasi" className="grid h-9 w-9 place-items-center rounded-xl border border-line bg-white transition-transform active:scale-95"><RotateCcw className="h-4 w-4" /></button>
        <select aria-label="Filter status" value={filter} onChange={(e) => setFilter(Number(e.target.value))} className="h-9 min-w-0 flex-1 rounded-xl border border-line bg-white px-2 text-xs">
          {FILTERS.map((f, i) => <option key={f.label} value={i}>{f.label}</option>)}
        </select>
        <select aria-label="Pilih pengiriman" value={s.id} onChange={(e) => sim.select(Number(e.target.value))} className="h-9 min-w-0 flex-1 rounded-xl border border-line bg-white px-2 text-xs">
          {list.map((x) => <option key={x.id} value={x.id}>{x.code} · {x.status}</option>)}
        </select>
      </div>
    </div>
  );
}
