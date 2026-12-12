"use client";
import { MotionConfig } from "framer-motion";
import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { AlertsPanel, FlowPanel, Glass, InsightsPanel, InventoryPanel, PerformancePanel, SnapshotPanel } from "@/components/dashboard/panels";
import { SupplyFlowSection } from "@/components/dashboard/supply-flow";
import { WarehouseScene } from "@/components/dashboard/warehouse-scene";
import { TrackingCard } from "@/components/tracking/tracking-card";
import { TrackingTimeline } from "@/components/tracking/tracking-timeline";
import { useTrackingSim } from "@/components/tracking/use-tracking-sim";
import { api } from "@/lib/api";
import { Summary, TrackedShipment, TrackingResponse } from "@/lib/types";

const NONE: TrackedShipment[] = [];

export default function CommandCenter() {
  const [d, setD] = useState<Summary | null>(null);
  const [tr, setTr] = useState<TrackingResponse | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const [s, t] = await Promise.all([api<Summary>("/api/dashboard/summary"), api<TrackingResponse>("/api/shipments/tracking")]);
      setD(s); setTr(t); setError("");
    } catch (e) { setError(e instanceof Error ? e.message : "Gagal memuat data."); }
    finally { setBusy(false); }
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, [load]);

  const shipments = tr?.shipments ?? NONE;
  const sim = useTrackingSim(shipments);

  if (error && !d) return <div role="alert" className="rounded-card border border-white bg-white/85 p-5 text-sm text-danger shadow-soft">{error}</div>;
  if (!d) return <div className="h-[640px] animate-pulse rounded-card bg-white/60" aria-busy="true" />;

  const status = sim.selected ? (sim.arrived ? "Delivered" : sim.selected.status) : null;
  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div><h1 className="text-2xl font-semibold">Command Center</h1>
            <p className="text-sm text-ink-muted">Pantau stok, pasokan, dan distribusi dalam satu tampilan. Data dimuat ulang otomatis tiap 30 detik.</p></div>
          <button onClick={load} disabled={busy} className="inline-flex h-10 items-center gap-2 rounded-xl border border-white bg-white/85 px-3 text-sm shadow-soft disabled:opacity-60">
            <RefreshCw className={busy ? "h-4 w-4 animate-spin" : "h-4 w-4"} />Muat ulang</button>
        </div>
        {error && <p role="alert" className="rounded-xl bg-danger-soft px-4 py-2 text-sm text-danger">{error} (menampilkan data terakhir)</p>}

        <section className="relative overflow-hidden rounded-[28px] border border-white bg-white/40 shadow-soft" aria-label="Command Center">
          <div className="relative h-[300px] sm:h-[380px] xl:absolute xl:inset-x-0 xl:top-0 xl:h-[560px]">
            <WarehouseScene shipments={shipments} progress={sim.progress} selectedId={sim.selectedId} />
          </div>
          <div className="relative grid gap-4 p-4 xl:min-h-[760px] xl:grid-cols-[320px_minmax(0,1fr)_340px] xl:p-5">
            <div className="space-y-4"><InventoryPanel d={d} delay={0.05} /><FlowPanel d={d} delay={0.12} /></div>
            <div className="flex items-end justify-center"><TrackingCard shipments={shipments} sim={sim} className="w-full max-w-[520px]" /></div>
            <div className="space-y-4"><AlertsPanel d={d} delay={0.08} /><InsightsPanel d={d} delay={0.15} /></div>
          </div>
        </section>

        <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr_1fr]">
          <Glass>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-semibold">Shipment Detail Timeline</h2>
              <span className="rounded-full bg-warning-soft px-2.5 py-0.5 text-[11px] font-semibold text-warning">Demo Tracking</span></div>
            {sim.selected && status ? (
              <div className="space-y-4">
                <TrackingTimeline status={status} />
                <div className="rounded-2xl bg-white/70 p-3 text-sm"><p className="font-medium">Pesanan #{sim.selected.order_id} · {sim.selected.customer_name}</p>
                  <p className="text-xs text-ink-muted">{sim.selected.items.join(", ")}</p></div>
                <p className="text-xs text-ink-muted">{tr?.note}</p>
              </div>
            ) : <p className="rounded-control bg-sky-soft/70 p-4 text-center text-sm text-ink-muted">Pilih pengiriman untuk melihat timeline.</p>}
          </Glass>
          <PerformancePanel d={d} delay={0.1} />
          <SnapshotPanel d={d} delay={0.15} />
        </div>

        <SupplyFlowSection d={d} shipments={shipments} status={status} />
      </div>
    </MotionConfig>
  );
}
