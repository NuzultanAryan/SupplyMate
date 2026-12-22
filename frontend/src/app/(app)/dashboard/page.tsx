"use client";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { ArrowRight, Layers, PackagePlus, Pause, Play, RefreshCw, Sparkles, Users } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  AlertsPanel,
  ApprovalSummaryCard,
  FlowPanel,
  Glass,
  InsightsPanel,
  InventoryPanel,
  KpiSummaryRow,
  OperationalActivityPanel,
  PerformancePanel,
  SnapshotPanel,
} from "@/components/dashboard/panels";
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
  const [showSim, setShowSim] = useState(true);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const [s, t] = await Promise.all([api<Summary>("/api/dashboard/summary"), api<TrackingResponse>("/api/shipments/tracking")]);
      setD(s);
      setTr(t);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat data.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [load]);

  const shipments = tr?.shipments ?? NONE;
  const sim = useTrackingSim(shipments);

  if (error && !d) {
    return (
      <div role="alert" className="rounded-card border border-danger/20 bg-white p-5 text-sm text-danger shadow-soft">
        {error}
      </div>
    );
  }
  if (!d) {
    return (
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]" aria-busy="true">
        <div className="space-y-5">
          <div className="h-14 w-72 animate-pulse rounded-2xl bg-white/75" />
          <div className="h-[340px] animate-pulse rounded-card bg-white/80 shadow-soft" />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[0, 1, 2, 3].map((k) => (
              <div key={k} className="h-24 animate-pulse rounded-card bg-white/80 shadow-soft" />
            ))}
          </div>
          <div className="h-56 animate-pulse rounded-card bg-white/80 shadow-soft" />
        </div>
        <div className="space-y-5">
          <div className="h-64 animate-pulse rounded-card bg-white/80 shadow-soft" />
          <div className="h-56 animate-pulse rounded-card bg-white/80 shadow-soft" />
          <div className="h-44 animate-pulse rounded-card bg-white/80 shadow-soft" />
        </div>
      </div>
    );
  }

  const status = sim.selected ? (sim.arrived ? "Delivered" : sim.selected.status) : null;

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-5">
        {/* Bagian utama: 70:30 sesuai referensi visual SUPPLYMATE */}
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]">
          {/* Kolom kiri (~70%): Heading + Supply Chain Journey + 4 KPI + Aktivitas Operasional */}
          <div className="min-w-0 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-[24px] font-bold tracking-tight text-navy sm:text-[26px]">Command Center</h1>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-success/25 bg-success-soft px-2.5 py-0.5 text-[11px] font-semibold text-success">
                    <span className="h-1.5 w-1.5 rounded-full bg-success" />
                    Aktif
                  </span>
                </div>
                <p className="mt-0.5 text-sm text-ink-muted">
                  Pantau stok, pasokan, dan distribusi dalam satu tampilan. Data dimuat ulang otomatis tiap 30 detik.
                </p>
              </div>
              <button
                type="button"
                onClick={load}
                disabled={busy}
                className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-line/80 bg-white px-3.5 text-sm font-medium text-navy shadow-sm transition hover:border-brand/35 disabled:opacity-60"
              >
                <RefreshCw className={busy ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
                Muat ulang
              </button>
            </div>

            {error && (
              <p role="alert" className="rounded-xl bg-danger-soft px-4 py-2 text-sm text-danger">
                {error} (menampilkan data terakhir)
              </p>
            )}

            {/* Card Supply Chain Journey */}
            <section
              aria-label="Supply Chain Journey"
              className="overflow-hidden rounded-card border border-brand/15 bg-gradient-to-br from-white via-white to-[#F0F5FF] p-5 shadow-soft"
            >
              <div className="grid items-center gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
                <div className="min-w-0 space-y-3">
                  <div className="flex items-center gap-2.5">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand to-indigo-600 text-white shadow-sm">
                      <Layers className="h-4 w-4" />
                    </span>
                    <h2 className="text-base font-semibold text-navy">Supply Chain Journey</h2>
                  </div>
                  <p className="text-xs leading-relaxed text-ink-muted">
                    Visualisasi alur pasokan dari pemasok, pengelolaan stok di gudang, hingga distribusi ke toko pelanggan.
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (!showSim) setShowSim(true);
                        if (sim.canMove) sim.toggle();
                      }}
                      className="inline-flex h-9 items-center gap-2 rounded-xl bg-gradient-to-r from-brand to-[#1d4ed8] px-3.5 text-xs font-semibold text-white shadow-[0_6px_16px_-6px_rgba(37,99,235,0.55)] transition hover:brightness-105"
                    >
                      {sim.playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      {sim.playing ? "Jeda Simulasi" : "Lihat Simulasi"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSim((v) => !v)}
                      aria-expanded={showSim}
                      className="inline-flex h-9 items-center rounded-xl border border-line bg-white px-3 text-xs font-medium text-ink-muted shadow-sm transition hover:border-brand/30 hover:text-navy"
                    >
                      {showSim ? "Ringkas" : "Kontrol"}
                    </button>
                  </div>
                </div>

                <div className="relative h-[220px] min-w-0 overflow-hidden rounded-2xl bg-[#F8FAFF] ring-1 ring-brand/10 sm:h-[270px] lg:h-[290px]">
                  <WarehouseScene shipments={shipments} progress={sim.progress} selectedId={sim.selectedId} />
                </div>
              </div>

              <AnimatePresence initial={false}>
                {showSim && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.18 }}
                    className="overflow-hidden"
                  >
                    <div className="mt-4 border-t border-line/70 pt-4">
                      <TrackingCard shipments={shipments} sim={sim} className="border-line/70 bg-canvas/55 shadow-none" />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </section>

            {/* 4 Kartu KPI */}
            <KpiSummaryRow d={d} />

            {/* Tabel Aktivitas Operasional */}
            <OperationalActivityPanel d={d} shipments={shipments} />
          </div>

          {/* Kolom kanan (~30%): System Alerts + AI Business Insights + Approval Center */}
          <div className="min-w-0 space-y-5">
            <AlertsPanel d={d} delay={0.06} />
            <InsightsPanel d={d} delay={0.12} />
            <ApprovalSummaryCard d={d} delay={0.18} />
          </div>
        </div>

        {d.total_products === 0 && d.supplier_count === 0 && (
          <Glass className="border-brand/20 bg-gradient-to-r from-sky-soft/90 via-white/90 to-white/90">
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-brand/10 px-2.5 py-0.5 text-[11px] font-semibold text-brand">
                  <Sparkles className="h-3 w-3" />
                  Ruang Kerja Baru Siap Digunakan
                </span>
                <h2 className="text-base font-semibold text-navy">Mulai kelola rantai pasok bisnis Anda</h2>
                <p className="text-xs leading-relaxed text-ink-muted">
                  Belum ada produk maupun supplier yang tercatat. Tambahkan produk pertama Anda di <b>Inventory</b> lalu hubungkan dengan <b>Suppliers</b> agar stok, pesanan, dan analisis AI mulai bekerja.
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <Link href="/inventory" className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-dark">
                  <PackagePlus className="h-4 w-4" />
                  Tambah Produk Pertama
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link href="/suppliers" className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-white px-4 text-xs font-semibold text-navy transition hover:bg-sky-soft">
                  <Users className="h-4 w-4" />
                  Tambah Supplier
                </Link>
              </div>
            </div>
          </Glass>
        )}

        {/* Bagian Operational Overview (4 kolom desktop, 2 kolom tablet, 1 kolom mobile) */}
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <InventoryPanel d={d} delay={0.05} />
          <FlowPanel d={d} delay={0.09} />
          <PerformancePanel d={d} delay={0.13} />
          <SnapshotPanel d={d} delay={0.17} />
        </div>

        {/* Shipment Detail Timeline */}
        <Glass>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-navy">Shipment Detail Timeline</h2>
            <span className="rounded-full bg-warning-soft px-2.5 py-0.5 text-[11px] font-semibold text-warning">Demo Tracking</span>
          </div>
          {sim.selected && status ? (
            <div className="space-y-4">
              <TrackingTimeline status={status} />
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-canvas/80 p-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-navy">
                    Pesanan #{sim.selected.order_id} · {sim.selected.customer_name}
                  </p>
                  <p className="truncate text-xs text-ink-muted">{sim.selected.items.join(", ")}</p>
                </div>
                <p className="text-xs text-ink-muted">{tr?.note}</p>
              </div>
            </div>
          ) : (
            <p className="rounded-control bg-sky-soft/70 p-4 text-center text-sm text-ink-muted">
              Pilih pengiriman untuk melihat timeline.
            </p>
          )}
        </Glass>

        {/* Detail Supply Chain full-width */}
        <SupplyFlowSection d={d} shipments={shipments} status={status} />
      </div>
    </MotionConfig>
  );
}
