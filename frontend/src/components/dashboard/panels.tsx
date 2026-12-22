"use client";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Boxes,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  FileCheck2,
  Gauge,
  Info,
  Layers,
  Lightbulb,
  Package,
  PackageSearch,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Truck,
  Wallet,
  Warehouse,
} from "lucide-react";
import Link from "next/link";
import { memo } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AnimatedNumber } from "@/components/motion/animated-number";
import { fmtDate } from "@/lib/tracking";
import { rupiahRingkas, Severity, Summary, TrackedShipment } from "@/lib/types";
import { fmtDateTime } from "@/lib/use-api";
import { cn } from "@/lib/utils";
import { StatusBadge } from "../ui/kit";

export function Glass({ children, delay = 0, className }: { children: React.ReactNode; delay?: number; className?: string }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay, ease: "easeOut" }}
      className={cn(
        "min-w-0 rounded-card border border-line/70 bg-white/95 p-5 shadow-soft transition-[border-color,box-shadow] duration-200 hover:border-brand/20 hover:shadow-[0_18px_40px_-18px_rgba(37,99,235,0.26),0_2px_8px_-2px_rgba(23,37,84,0.08)]",
        className,
      )}
    >
      {children}
    </motion.section>
  );
}

const Head = ({
  icon: Icon,
  title,
  hint,
  action,
  iconTone = "bg-sky-soft text-brand",
}: {
  icon: React.ElementType;
  title: string;
  hint?: string;
  action?: React.ReactNode;
  iconTone?: string;
}) => (
  <div className="mb-3.5 flex items-start justify-between gap-2.5">
    <div className="flex min-w-0 items-center gap-2.5">
      <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl", iconTone)}>
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0">
        <h2 className="truncate text-sm font-semibold leading-tight text-navy">{title}</h2>
        {hint && <p className="mt-0.5 truncate text-[11px] text-ink-muted">{hint}</p>}
      </div>
    </div>
    {action}
  </div>
);

const SEV: Record<Severity, string> = {
  danger: "bg-danger-soft text-danger",
  warning: "bg-orange-soft text-orange",
  info: "bg-sky-soft text-brand",
};

const Bar2 = ({ pct, color }: { pct: number; color: string }) => (
  <div className="h-2 overflow-hidden rounded-full bg-sky-soft">
    <motion.div className={cn("h-full rounded-full", color)} initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.8, ease: "easeOut" }} />
  </div>
);

export const KpiSummaryRow = memo(function KpiSummaryRow({ d }: { d: Summary }) {
  const items = [
    {
      href: "/inventory",
      label: "Total Produk",
      value: d.total_products,
      hint: `${d.skus_in_stock} SKU tersedia`,
      icon: Package,
      iconTone: "bg-sky-soft text-brand",
      valueTone: "text-navy",
      barTone: "from-brand to-accent",
    },
    {
      href: "/inventory",
      label: "Stok Rendah",
      value: d.low_stock_count,
      hint: d.out_of_stock_count > 0 ? `${d.out_of_stock_count} produk habis` : "Tidak ada stok habis",
      icon: AlertTriangle,
      iconTone: d.low_stock_count > 0 ? "bg-orange-soft text-orange" : "bg-success-soft text-success",
      valueTone: d.low_stock_count > 0 ? "text-orange" : "text-success",
      barTone: d.low_stock_count > 0 ? "from-orange to-amber-400" : "from-success to-emerald-400",
    },
    {
      href: "/orders",
      label: "Pesanan Tertunda",
      value: d.pending_orders,
      hint: d.at_risk_orders.length > 0 ? `${d.at_risk_orders.length} pesanan berisiko` : "Pemenuhan aman",
      icon: d.pending_orders > 0 ? Clock : ShoppingCart,
      iconTone: d.pending_orders > 0 ? "bg-warning-soft text-warning" : "bg-sky-soft text-brand",
      valueTone: "text-navy",
      barTone: d.at_risk_orders.length > 0 ? "from-danger to-orange" : "from-brand to-blue-400",
    },
    {
      href: "/distribution",
      label: "Pengiriman Aktif",
      value: d.active_shipments,
      hint: d.shipments_delayed > 0 ? `${d.shipments_delayed} terlambat` : `${d.shipments_in_transit} dalam perjalanan`,
      icon: Truck,
      iconTone: d.shipments_delayed > 0 ? "bg-danger-soft text-danger" : "bg-sky-soft text-brand",
      valueTone: d.shipments_delayed > 0 ? "text-danger" : "text-navy",
      barTone: d.shipments_delayed > 0 ? "from-danger to-rose-400" : "from-accent to-brand",
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
      {items.map((item, idx) => (
        <motion.div
          key={item.label}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: idx * 0.04, ease: "easeOut" }}
        >
          <Link
            href={item.href}
            className="group relative flex h-full items-center justify-between gap-3 overflow-hidden rounded-card border border-line/70 bg-white/95 p-4 shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-[0_18px_36px_-16px_rgba(37,99,235,0.28)]"
          >
            <span className={cn("absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r opacity-85", item.barTone)} aria-hidden />
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-ink-muted">{item.label}</p>
              <p className={cn("mt-1.5 text-[28px] font-bold leading-none tracking-tight tabular-nums", item.valueTone)}>
                <AnimatedNumber value={item.value} />
              </p>
              <p className="mt-1.5 truncate text-[11px] font-medium text-ink-muted">{item.hint}</p>
            </div>
            <span className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-2xl transition-transform duration-200 group-hover:scale-105", item.iconTone)}>
              <item.icon className="h-5 w-5" />
            </span>
          </Link>
        </motion.div>
      ))}
    </div>
  );
});

export const OperationalActivityPanel = memo(function OperationalActivityPanel({
  d,
  shipments,
  delay = 0.1,
}: {
  d: Summary;
  shipments: TrackedShipment[];
  delay?: number;
}) {
  type Row = {
    key: string;
    icon: React.ElementType;
    iconTone: string;
    title: string;
    ref: string;
    status: string;
    time: string;
    href: string;
  };

  const rows: Row[] = [
    ...d.incoming_supplies.slice(0, 2).map((p) => ({
      key: `po-${p.id}`,
      icon: Warehouse,
      iconTone: "bg-sky-soft text-brand",
      title: `Restock ${p.supplier_name}`,
      ref: `PO-${String(p.id).padStart(3, "0")}`,
      status: p.status,
      time: p.items[0] ?? rupiahRingkas(p.total_cost),
      href: "/procurement",
    })),
    ...d.attention_orders.slice(0, 2).map((o) => ({
      key: `ord-${o.id}`,
      icon: ShoppingCart,
      iconTone: "bg-orange-soft text-orange",
      title: `Pesanan #ORD-${String(o.id).padStart(3, "0")} · ${o.customer_name}`,
      ref: `ORD-${String(o.id).padStart(3, "0")}`,
      status: o.status,
      time: fmtDateTime(o.order_date),
      href: "/orders",
    })),
    ...shipments.slice(0, 2).map((s) => ({
      key: `shp-${s.id}`,
      icon: Truck,
      iconTone: "bg-sky-soft text-brand",
      title: `Pengiriman ke ${s.customer_name}`,
      ref: s.code,
      status: s.status,
      time: fmtDate(s.estimated_delivery),
      href: "/distribution",
    })),
  ].slice(0, 5);

  return (
    <Glass delay={delay}>
      <Head
        icon={Layers}
        title="Aktivitas Operasional"
        hint="Ringkasan pengadaan, pesanan, dan pengiriman terbaru"
        action={
          <Link href="/orders" className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-brand hover:text-brand-dark">
            Lihat Semua
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        }
      />

      {rows.length === 0 ? (
        <p className="rounded-2xl bg-canvas p-4 text-center text-sm text-ink-muted">
          Belum ada aktivitas operasional tercatat.
        </p>
      ) : (
        <div className="overflow-x-auto" data-lenis-prevent>
          <table className="w-full min-w-[540px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <th className="pb-2.5 pr-3">Aktivitas</th>
                <th className="pb-2.5 pr-3">Referensi</th>
                <th className="pb-2.5 pr-3">Status</th>
                <th className="pb-2.5 pr-3">Waktu / Keterangan</th>
                <th className="pb-2.5 text-right" aria-label="Buka" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} className="border-b border-line/60 last:border-b-0 hover:bg-sky-soft/30">
                  <td className="py-2.5 pr-3">
                    <div className="flex items-center gap-2.5">
                      <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-lg", r.iconTone)}>
                        <r.icon className="h-3.5 w-3.5" />
                      </span>
                      <span className="max-w-[240px] truncate font-medium text-navy">{r.title}</span>
                    </div>
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-xs text-ink-muted">{r.ref}</td>
                  <td className="py-2.5 pr-3">
                    <StatusBadge s={r.status} />
                  </td>
                  <td className="py-2.5 pr-3 text-xs text-ink-muted">{r.time}</td>
                  <td className="py-2.5 text-right">
                    <Link
                      href={r.href}
                      aria-label={`Buka ${r.title}`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-ink-muted transition hover:bg-sky-soft hover:text-brand"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Glass>
  );
});

export const AlertsPanel = memo(function AlertsPanel({ d, delay, className }: { d: Summary; delay?: number; className?: string }) {
  const low = d.alerts.filter((a) => a.severity !== "info");
  const rows: { sev: Severity | "ok"; title: string; detail: string; href: string }[] = [
    low.length
      ? {
          sev: low.some((a) => a.severity === "danger") ? "danger" : "warning",
          title: `Stok rendah: ${low.length} produk`,
          detail: low.slice(0, 2).map((a) => a.title.replace(" di bawah minimum", "")).join(", "),
          href: "/inventory",
        }
      : { sev: "ok", title: "Stok aman", detail: "Tidak ada produk di bawah minimum", href: "/inventory" },
    d.at_risk_orders.length
      ? {
          sev: "danger",
          title: `Risiko pemenuhan: ${d.at_risk_orders.length} pesanan`,
          detail: d.at_risk_orders[0].reasons[0] ?? "",
          href: "/orders",
        }
      : { sev: "ok", title: "Pemenuhan aman", detail: "Stok cukup untuk pesanan tertunda", href: "/orders" },
    d.pending_approvals
      ? {
          sev: "warning",
          title: `Menunggu persetujuan: ${d.pending_approvals}`,
          detail: "Buka Approval Center",
          href: "/approvals",
        }
      : { sev: "ok", title: "Tidak ada persetujuan tertunda", detail: "Approval Center kosong", href: "/approvals" },
    d.shipments_delayed
      ? {
          sev: "warning",
          title: `Pengiriman terlambat: ${d.shipments_delayed}`,
          detail: "Status Delayed",
          href: "/distribution",
        }
      : { sev: "ok", title: "Tidak ada keterlambatan", detail: "Semua pengiriman sesuai status", href: "/distribution" },
  ];

  return (
    <Glass delay={delay} className={className}>
      <Head icon={Bell} title="System Alerts" hint="Dihitung dari stok, pesanan, approval, pengiriman" />
      <ul className="space-y-2">
        {rows.map((r, i) => (
          <li key={i}>
            <Link
              href={r.href}
              className="group flex items-center gap-2.5 rounded-2xl border border-line/60 bg-canvas/55 p-2.5 transition-all duration-150 hover:border-brand/30 hover:bg-sky-soft/50"
            >
              <span
                className={cn(
                  "grid h-8 w-8 shrink-0 place-items-center rounded-xl transition-transform duration-150 group-hover:scale-105",
                  r.sev === "ok" ? "bg-success-soft text-success" : SEV[r.sev],
                )}
              >
                {r.sev === "ok" ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold leading-tight text-navy">{r.title}</p>
                <p className="mt-0.5 truncate text-[11px] text-ink-muted">{r.detail}</p>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-brand" />
            </Link>
          </li>
        ))}
      </ul>
    </Glass>
  );
});

export const InsightsPanel = memo(function InsightsPanel({ d, delay, className }: { d: Summary; delay?: number; className?: string }) {
  const topInsight = d.insights[0];
  const rest = d.insights.slice(1, 3);

  return (
    <Glass delay={delay} className={cn("relative overflow-hidden border-brand/15 bg-gradient-to-br from-white via-white to-[#EEF4FF]", className)}>
      <div className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full bg-brand/10 blur-2xl" aria-hidden />
      <Head icon={Sparkles} title="AI Business Insights" hint="Ringkasan otomatis berbasis data aktual" iconTone="bg-gradient-to-br from-brand to-indigo-600 text-white shadow-sm" />
      {topInsight && (
        <div className="mb-3 flex items-start gap-3 rounded-2xl border border-brand/15 bg-white/90 p-3.5 shadow-sm">
          <span className={cn("mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl", SEV[topInsight.severity])}>
            <Lightbulb className="h-4 w-4" />
          </span>
          <p className="text-[13px] font-medium leading-snug text-navy">{topInsight.text}</p>
        </div>
      )}
      {rest.length > 0 && (
        <ul className="mb-3 space-y-1.5">
          {rest.map((i, k) => (
            <li key={k} className="flex items-start gap-2 rounded-xl border border-line/50 bg-white/75 px-3 py-2 text-xs leading-snug text-ink-muted">
              <span className={cn("mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded", SEV[i.severity])}>
                {i.severity === "info" ? <Info className="h-2.5 w-2.5" /> : <AlertTriangle className="h-2.5 w-2.5" />}
              </span>
              <span>{i.text}</span>
            </li>
          ))}
        </ul>
      )}
      <Link
        href="/assistant"
        className="group inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand to-[#1d4ed8] px-4 text-sm font-semibold text-white shadow-[0_8px_20px_-6px_rgba(37,99,235,0.5)] transition hover:brightness-105"
      >
        Tanya AI Assistant
        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
      </Link>
      <p className="mt-2.5 text-[11px] leading-snug text-ink-muted">{d.insights_source}</p>
    </Glass>
  );
});

export const ApprovalSummaryCard = memo(function ApprovalSummaryCard({ d, delay = 0.18 }: { d: Summary; delay?: number }) {
  const hasPending = d.pending_approvals > 0;
  return (
    <Glass delay={delay} className={cn(hasPending && "border-orange/25 bg-gradient-to-br from-white via-white to-[#FFF7ED]")}>
      <Head
        icon={ShieldCheck}
        title="Approval Center"
        hint="Human-in-the-Loop verification"
        iconTone={hasPending ? "bg-orange-soft text-orange" : "bg-success-soft text-success"}
      />
      <div className={cn("mb-3.5 flex items-center justify-between gap-3 rounded-2xl border p-3.5", hasPending ? "border-orange/20 bg-white/85" : "border-line/60 bg-canvas/65")}>
        <div>
          <p className="flex items-baseline gap-2">
            <span className={cn("text-3xl font-bold tabular-nums", hasPending ? "text-orange" : "text-success")}>
              <AnimatedNumber value={d.pending_approvals} />
            </span>
            <span className="text-sm font-medium text-navy">
              {hasPending ? "menunggu tindakan" : "antrean bersih"}
            </span>
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            {hasPending ? "Keputusan pengadaan AI menunggu persetujuan Anda." : "Semua usulan AI telah ditinjau."}
          </p>
        </div>
        <span className={cn("grid h-12 w-12 shrink-0 place-items-center rounded-2xl", hasPending ? "bg-orange-soft text-orange" : "bg-success-soft text-success")}>
          <FileCheck2 className="h-6 w-6" />
        </span>
      </div>
      <Link
        href="/approvals"
        className="group inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-line bg-white px-4 text-sm font-medium text-navy shadow-sm transition hover:border-brand/40 hover:bg-sky-soft/45"
      >
        Tinjau Persetujuan
        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
      </Link>
    </Glass>
  );
});

export const InventoryPanel = memo(function InventoryPanel({ d, delay, className }: { d: Summary; delay?: number; className?: string }) {
  const cell = (label: string, v: number, tone = "") => (
    <div className="rounded-2xl bg-canvas/80 p-3">
      <p className="text-[11px] text-ink-muted">{label}</p>
      <p className={cn("text-2xl font-bold tabular-nums", tone)}>
        <AnimatedNumber value={v} />
      </p>
    </div>
  );
  return (
    <Glass delay={delay} className={cn("h-full", className)}>
      <Head icon={Boxes} title="Inventory Overview" hint="Dari database" />
      <div className="grid grid-cols-2 gap-2">
        {cell("Total Produk", d.total_products)}
        {cell("SKU Tersedia", d.skus_in_stock, "text-success")}
        {cell("Stok Rendah", d.low_stock_count, "text-orange")}
        {cell("Habis", d.out_of_stock_count, "text-danger")}
      </div>
      <div className="mt-2.5 flex items-center gap-2 rounded-2xl bg-canvas/80 p-3 text-sm">
        <Wallet className="h-4 w-4 shrink-0 text-orange" />
        <span className="truncate text-ink-muted">Nilai inventori</span>
        <b className="ml-auto shrink-0 text-navy">
          <AnimatedNumber value={d.inventory_value} format={(n) => rupiahRingkas(n)} />
        </b>
      </div>
    </Glass>
  );
});

export const FlowPanel = memo(function FlowPanel({ d, delay, className }: { d: Summary; delay?: number; className?: string }) {
  const incoming = (d.procurement_by_status["Ordered"] ?? 0) + (d.procurement_by_status["Approved"] ?? 0);
  const pct = d.shipments_total ? Math.round((d.shipments_delivered / d.shipments_total) * 100) : 0;
  const row = (label: string, v: number) => (
    <div className="flex justify-between gap-2 text-sm">
      <span className="truncate text-ink-muted">{label}</span>
      <b className="shrink-0 tabular-nums text-navy">
        <AnimatedNumber value={v} />
      </b>
    </div>
  );
  return (
    <Glass delay={delay} className={cn("h-full", className)}>
      <Head icon={Truck} title="Live Supply Flow" hint="Pengadaan masuk dan distribusi keluar" />
      <div className="space-y-2.5">
        {row("Pasokan masuk (Approved/Ordered)", incoming)}
        {row("Pengiriman aktif", d.active_shipments)}
        {row("Pesanan terkirim", d.shipments_delivered)}
      </div>
      <div className="mt-4">
        <div className="mb-1.5 flex justify-between text-[11px] text-ink-muted">
          <span>Progres pengiriman selesai</span>
          <span className="font-semibold text-navy">{pct}%</span>
        </div>
        <Bar2 pct={pct} color="bg-success" />
      </div>
    </Glass>
  );
});

export const PerformancePanel = memo(function PerformancePanel({ d, delay }: { d: Summary; delay?: number }) {
  const m = (label: string, v: number | null, hint: string) => (
    <div>
      <div className="mb-1 flex justify-between text-sm">
        <span className="text-ink">{label}</span>
        <b className="text-navy">{v === null ? "Belum ada data" : <><AnimatedNumber value={v} />%</>}</b>
      </div>
      {v !== null && <Bar2 pct={v} color={v >= 70 ? "bg-success" : "bg-orange"} />}
      <p className="mt-0.5 text-[11px] text-ink-muted">{hint}</p>
    </div>
  );
  const proc = Object.values(d.procurement_by_status).reduce((a, b) => a + b, 0);
  return (
    <Glass delay={delay} className="h-full">
      <Head icon={Gauge} title="Performance Insights" hint="Hanya dihitung bila datanya ada" />
      <div className="space-y-3">
        {m("Order Fulfillment Rate", d.fulfillment_rate, "Pesanan Completed dari semua pesanan non-batal")}
        {m("Delivery Performance", d.delivery_performance, "Delivered dibanding Delivered + Delayed")}
        <div className="flex justify-between text-sm">
          <span className="text-ink-muted">Aktivitas Procurement</span>
          <b className="text-navy">
            <AnimatedNumber value={proc} /> pengadaan
          </b>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-ink-muted">Inventory Turnover</span>
          <span className="text-xs text-ink-muted">Belum cukup riwayat penjualan</span>
        </div>
      </div>
    </Glass>
  );
});

export const SnapshotPanel = memo(function SnapshotPanel({ d, delay }: { d: Summary; delay?: number }) {
  const data = d.stock.filter((s) => s.pct_of_minimum !== null);
  return (
    <Glass delay={delay} className="h-full">
      <Head icon={PackageSearch} title="Inventory Snapshot" hint="Stok dibanding minimum (100% = minimum)" />
      {data.length === 0 ? (
        <p className="rounded-control bg-sky-soft/70 p-4 text-center text-sm text-ink-muted">Belum ada produk.</p>
      ) : (
        <ResponsiveContainer width="100%" height={190}>
          <BarChart data={data}>
            <CartesianGrid vertical={false} stroke="#E2E8F0" />
            <XAxis dataKey="name" tickFormatter={(v: string) => v.slice(0, 5)} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
            <YAxis width={36} tickFormatter={(v: number) => `${v}%`} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
            <Tooltip formatter={(v) => [`${v}% dari minimum`, "Stok"]} />
            <ReferenceLine y={100} stroke="#F97316" strokeDasharray="4 4" />
            <Bar dataKey="pct_of_minimum" radius={[6, 6, 0, 0]} animationDuration={900}>
              {data.map((s) => (
                <Cell key={s.id} fill={(s.pct_of_minimum ?? 0) < 100 ? "#F97316" : "#2563EB"} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      )}
    </Glass>
  );
});

export { ClipboardCheck };
