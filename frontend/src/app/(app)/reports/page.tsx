"use client";
import { MotionConfig, motion } from "framer-motion";
import { Download } from "lucide-react";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { Empty, ErrorBlock, GlassCard, LoadingBlock, PageHeader, Table, Td, Th, useToast } from "@/components/ui/kit";
import { downloadFile } from "@/lib/api";
import { rupiah } from "@/lib/types";
import { useApi } from "@/lib/use-api";
import { cn } from "@/lib/utils";

type Report = { kind: string; title: string; columns: string[]; rows: Record<string, string | number | null>[]; summary: Record<string, number | null>;
  chart: { type: "bar" | "line"; x: string; series: { key: string; label: string }[]; data: Record<string, string | number>[] }; categories: string[] };
const TABS = [["inventory", "Inventory"], ["sales", "Sales"], ["procurement", "Procurement"], ["fulfillment", "Order Fulfillment"], ["distribution", "Distribution"], ["ai_activity", "AI Activity"]];
const MONEY = new Set(["nilai", "pendapatan", "total_biaya", "total", "nilai_inventori", "total_pendapatan"]);
const COLORS = ["#2563EB", "#F97316"];
const label = (k: string) => k.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
const cell = (k: string, v: string | number | null) => (v === null || v === "" ? "-" : MONEY.has(k) && typeof v === "number" ? rupiah(v) : String(v));

export default function ReportsPage() {
  const toast = useToast();
  const [kind, setKind] = useState("inventory");
  const [f, setF] = useState({ date_from: "", date_to: "", category: "" });
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
  const { data, error, loading, reload } = useApi<Report>(`/api/reports/${kind}${qs ? `?${qs}` : ""}`);
  const [dl, setDl] = useState(false);
  async function exportCsv() {
    setDl(true);
    try { await downloadFile(`/api/reports/${kind}/csv${qs ? `?${qs}` : ""}`, `supplymate-${kind}.csv`); toast.success("File CSV diunduh."); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Gagal mengunduh."); } finally { setDl(false); }
  }
  const showCat = kind === "inventory" || kind === "sales";

  return (
    <MotionConfig reducedMotion="user">
      <PageHeader title="Analytics & Reports" desc="Laporan dari data aplikasi. Filter tanggal dan kategori, lalu ekspor ke CSV."
        actions={<Button onClick={exportCsv} disabled={dl || !data?.rows.length}><Download className="h-4 w-4" />{dl ? "Mengunduh..." : "Export CSV"}</Button>} />
      <div className="mb-4 flex flex-wrap gap-1 rounded-2xl border border-line/70 bg-white p-1.5 shadow-soft" role="tablist">
        {TABS.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={kind === k} onClick={() => setKind(k)} className={cn("relative z-10 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors", kind === k ? "text-white" : "text-ink-muted hover:text-navy")}>
            {kind === k && (
              <motion.span
                layoutId="reports-tab-pill"
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
                className="absolute inset-0 -z-10 rounded-xl bg-brand shadow-sm"
              />
            )}
            {l}
          </button>
        ))}</div>
      <GlassCard className="mb-5"><div className="grid gap-3 md:grid-cols-3">
        <div className="space-y-1.5"><label htmlFor="df" className="text-sm font-medium text-ink">Dari tanggal</label><input id="df" type="date" value={f.date_from} onChange={(e) => setF({ ...f, date_from: e.target.value })} className="h-10 w-full rounded-control border border-line bg-white px-3 text-sm transition focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10" /></div>
        <div className="space-y-1.5"><label htmlFor="dt" className="text-sm font-medium text-ink">Sampai tanggal</label><input id="dt" type="date" value={f.date_to} onChange={(e) => setF({ ...f, date_to: e.target.value })} className="h-10 w-full rounded-control border border-line bg-white px-3 text-sm transition focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10" /></div>
        <div className="space-y-1.5"><label htmlFor="ct" className="text-sm font-medium text-ink">Kategori produk</label><select id="ct" disabled={!showCat} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} className="h-10 w-full rounded-control border border-line bg-white px-3 text-sm transition focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10 disabled:opacity-50">
          <option value="">Semua kategori</option>{data?.categories.map((c) => <option key={c}>{c}</option>)}</select></div></div>
        {(f.date_from || f.date_to || f.category) && <button onClick={() => setF({ date_from: "", date_to: "", category: "" })} className="mt-2 text-xs font-medium text-brand">Hapus filter</button>}</GlassCard>

      {loading ? <LoadingBlock /> : error ? <ErrorBlock text={error} retry={reload} /> : data && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{Object.entries(data.summary).map(([k, v]) => <GlassCard key={k} className="p-4"><p className="text-xs font-medium text-ink-muted">{label(k)}</p><p className="mt-1 text-xl font-bold tracking-tight text-navy tabular-nums">{v === null ? "Belum ada data" : MONEY.has(k) ? rupiah(v) : v}</p></GlassCard>)}</div>
          <GlassCard><h2 className="mb-3 text-base font-semibold text-navy">{data.title}</h2>
            {data.chart.data.length === 0 ? <p className="rounded-control bg-sky-soft/70 p-4 text-center text-sm text-ink-muted">Tidak ada data untuk ditampilkan pada grafik.</p> : (
              <ResponsiveContainer width="100%" height={240}>{data.chart.type === "line" ? (
                <LineChart data={data.chart.data}><CartesianGrid vertical={false} stroke="#E2E8F0" /><XAxis dataKey={data.chart.x} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis width={56} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} /><Tooltip /><Legend />
                  {data.chart.series.map((s, i) => <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={COLORS[i % 2]} strokeWidth={2.5} dot={{ r: 3 }} />)}</LineChart>) : (
                <BarChart data={data.chart.data}><CartesianGrid vertical={false} stroke="#E2E8F0" /><XAxis dataKey={data.chart.x} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis width={40} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} /><Tooltip /><Legend />
                  {data.chart.series.map((s, i) => <Bar key={s.key} dataKey={s.key} name={s.label} fill={COLORS[i % 2]} radius={[6, 6, 0, 0]} />)}</BarChart>)}</ResponsiveContainer>)}</GlassCard>
          <GlassCard>{data.rows.length === 0 ? <Empty title="Tidak ada data" text="Ubah filter tanggal atau kategori." /> : (
            <Table><thead><tr>{data.columns.map((c) => <Th key={c}>{label(c)}</Th>)}</tr></thead><tbody>{data.rows.map((r, i) => <tr key={i}>{data.columns.map((c) => <Td key={c}>{cell(c, r[c])}</Td>)}</tr>)}</tbody></Table>)}</GlassCard>
        </div>)}
    </MotionConfig>
  );
}
