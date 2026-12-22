"use client";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { Bot, Check, CheckCircle2, ChevronRight, CircleDashed, Copy, Loader2, MinusCircle, Plus, Send, Sparkles, Wrench, XCircle } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge, ErrorBlock, GlassCard, PageHeader, StatusBadge } from "@/components/ui/kit";
import { RichText } from "@/components/ui/rich-text";
import { API_BASE, api, tokenStore } from "@/lib/api";
import { Approval } from "@/lib/models";
import { rupiah } from "@/lib/types";
import { useApi } from "@/lib/use-api";
import { cn } from "@/lib/utils";

type StepState = "pending" | "running" | "done" | "waiting" | "skipped" | "error";
type Msg = { id: number | string; role: "user" | "assistant"; content: string; meta?: { mode?: string; tools?: string[]; approvals?: number[] } | null };
type ToolRun = { name: string; kind: string; status: "running" | "success" | "error"; summary?: string };
type Status = { mode: "live" | "demo"; label: string; steps: { key: string; label: string }[] };
type SessionItem = { id: number; title: string };
type SessionDetail = { id: number; messages: Msg[]; approvals: Approval[] };

const PROMPTS = ["Analisis kondisi supply chain bisnis saya minggu ini. Periksa stok, pesanan yang belum dipenuhi, dan supplier. Buatkan rencana tindakan untuk menghindari keterlambatan.",
  "Buat rencana restock untuk produk yang hampir habis", "Bandingkan supplier untuk produk yang stoknya rendah", "Apakah stok cukup untuk pesanan yang belum selesai?", "Bagaimana status pengiriman saya?"];
const KIND_TONE: Record<string, "blue" | "amber" | "orange" | "green"> = { read: "blue", analysis: "amber", planning: "orange", execution: "green" };

export default function AssistantPage() {
  const status = useApi<Status>("/api/agent/status");
  const sessions = useApi<SessionItem[]>("/api/agent/sessions");
  const [sid, setSid] = useState<number | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [steps, setSteps] = useState<Record<string, StepState>>({});
  const [tools, setTools] = useState<ToolRun[]>([]);
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState("");
  const [copiedId, setCopiedId] = useState<string | number | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [msgs, busy]);

  function copyMsg(id: string | number, text: string) {
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
    }).catch(() => undefined);
  }

  const loadSession = useCallback(async (id: number) => {
    const d = await api<SessionDetail>(`/api/agent/sessions/${id}`);
    setApprovals(d.approvals);
    return d;
  }, []);

  // Langkah 7-8 (eksekusi & verifikasi) mengikuti status approval yang sebenarnya, bukan animasi
  const derived: Record<string, StepState> = { ...steps };
  if (approvals.length) {
    const ex = approvals.filter((a) => a.status === "executed"), rj = approvals.filter((a) => a.status === "rejected"), fl = approvals.filter((a) => a.status === "failed");
    const pend = approvals.filter((a) => a.status === "pending");
    derived.approval = pend.length ? "waiting" : "done";
    derived.execution = fl.length ? "error" : ex.length ? "done" : pend.length ? "pending" : rj.length ? "skipped" : "pending";
    derived.verification = ex.length ? (ex.every((a) => a.execution_result?.verification?.verified) ? "done" : "error") : pend.length ? "pending" : rj.length ? "skipped" : "pending";
  }
  useEffect(() => { // pantau approval sesi ini selama masih menunggu
    if (!sid || !approvals.some((a) => a.status === "pending")) return;
    const t = setInterval(() => loadSession(sid).catch(() => undefined), 4000);
    return () => clearInterval(t);
  }, [sid, approvals, loadSession]);

  async function openSession(id: number) {
    setError(""); setTools([]); setNotice("");
    try {
      const d = await loadSession(id);
      setSid(id); setMsgs(d.messages);
      setSteps(Object.fromEntries((status.data?.steps ?? []).slice(0, 6).map((s) => [s.key, "done" as StepState])));
    } catch (e) { setError(e instanceof Error ? e.message : "Gagal membuka sesi."); }
  }
  const newChat = () => { setSid(null); setMsgs([]); setSteps({}); setTools([]); setApprovals([]); setNotice(""); setError(""); };

  async function send(text: string) {
    const message = text.trim();
    if (message.length < 2 || busy) return;
    setBusy(true); setError(""); setNotice(""); setTools([]); setSteps({});
    setMsgs((m) => [...m, { id: `u${Date.now()}`, role: "user", content: message }]);
    setInput("");
    let currentSid = sid;
    try {
      const res = await fetch(`${API_BASE}/api/agent/chat`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenStore.get() ?? ""}` }, body: JSON.stringify({ message, session_id: sid }) });
      if (!res.ok || !res.body) throw new Error(res.status === 422 ? "Pesan terlalu pendek atau terlalu panjang." : "Agent tidak dapat dihubungi.");
      const reader = res.body.getReader(), dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n"); buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const ev = JSON.parse(line);
          if (ev.type === "session") { currentSid = ev.session_id; setSid(ev.session_id); }
          else if (ev.type === "step") setSteps((s) => ({ ...s, [ev.key]: ev.status }));
          else if (ev.type === "tool") setTools((t) => {
            if (ev.status === "running") return [...t, { name: ev.name, kind: ev.kind, status: "running" }];
            const i = [...t].reverse().findIndex((x) => x.name === ev.name && x.status === "running");
            if (i < 0) return t;
            const idx = t.length - 1 - i;
            return t.map((x, n) => (n === idx ? { ...x, status: ev.status, summary: ev.summary } : x));
          });
          else if (ev.type === "notice") setNotice(ev.text);
          else if (ev.type === "message") setMsgs((m) => [...m, { id: `a${Date.now()}`, role: "assistant", content: ev.text, meta: ev.meta }]);
          else if (ev.type === "error") setError(ev.message);
        }
      }
      if (currentSid) await loadSession(currentSid);
      sessions.reload();
    } catch (e) { setError(e instanceof Error ? e.message : "Terjadi kesalahan."); }
    finally { setBusy(false); }
  }

  const stepList = status.data?.steps ?? [];
  const completedSteps = stepList.filter((s) => (derived[s.key] ?? "pending") === "done").length;
  const stepPct = stepList.length ? Math.round((completedSteps / stepList.length) * 100) : 0;
  const icon = (s: StepState) => s === "done" ? <CheckCircle2 className="h-4 w-4 text-success" /> : s === "running" ? <Loader2 className="h-4 w-4 animate-spin text-brand" /> :
    s === "waiting" ? <CircleDashed className="h-4 w-4 text-orange" /> : s === "error" ? <XCircle className="h-4 w-4 text-danger" /> : s === "skipped" ? <MinusCircle className="h-4 w-4 text-ink-muted" /> : <CircleDashed className="h-4 w-4 text-line" />;
  const stateLabel: Record<StepState, string> = { pending: "Belum", running: "Berjalan", done: "Selesai", waiting: "Menunggu Anda", skipped: "Dilewati", error: "Gagal" };

  return (
    <MotionConfig reducedMotion="user">
      <PageHeader title="AI Assistant" desc="Supply Chain Orchestrator: membaca data, menganalisis, menyusun rencana, lalu menunggu persetujuan Anda."
        actions={<>{status.data && <Badge tone={status.data.mode === "live" ? "green" : "amber"}>{status.data.mode === "live" ? "Live: terhubung ke model AI" : "Demo Mode"}</Badge>}<button onClick={newChat} className="inline-flex h-10 items-center gap-2 rounded-control border border-line bg-white px-3.5 text-sm font-medium text-navy shadow-sm transition hover:border-brand/35 hover:bg-sky-soft/40"><Plus className="h-4 w-4" />Percakapan baru</button></>} />
      {status.data?.mode === "demo" && <p className="mb-4 rounded-2xl border border-warning/25 bg-[#FEF7E0] p-3.5 text-xs text-[#B45309]">{status.data.label}. Tools yang dipanggil tetap sungguhan dan membaca data aplikasi Anda; yang berbeda hanya pemilihan langkah memakai aturan, bukan model AI. Isi GEMINI_API_KEY di backend untuk mode Live.</p>}
      <div className="grid gap-5 xl:grid-cols-[230px_minmax(0,1fr)_340px]">
        <GlassCard className="hidden h-fit xl:block"><h2 className="mb-2.5 text-sm font-semibold text-navy">Riwayat</h2>
          {!sessions.data?.length ? <p className="text-xs text-ink-muted">Belum ada percakapan.</p> : <ul className="space-y-1">{sessions.data.map((s) => (
            <li key={s.id}><button onClick={() => openSession(s.id)} className={cn("w-full truncate rounded-xl px-2.5 py-2 text-left text-xs transition hover:bg-sky-soft/70", sid === s.id && "bg-sky-soft font-semibold text-brand")}>{s.title}</button></li>))}</ul>}</GlassCard>

        <GlassCard className="flex min-h-[560px] flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto pr-1" aria-live="polite" data-lenis-prevent>
            {msgs.length === 0 && (
              <div className="grid place-items-center gap-3 py-8 text-center">
                <span className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-brand to-indigo-600 text-white shadow-[0_10px_24px_-8px_rgba(37,99,235,0.55)]">
                  <Sparkles className="h-7 w-7" />
                </span>
                <p className="text-lg font-semibold text-navy">Apa yang ingin Anda periksa hari ini?</p>
                <p className="max-w-md text-sm text-ink-muted">Saya membaca data aktual bisnis Anda lewat tools, menganalisis risiko, lalu mengajukan rencana yang tetap menunggu persetujuan Anda.</p>
                <div className="grid w-full max-w-2xl gap-2 pt-2 sm:grid-cols-2">
                  {PROMPTS.map((p) => (
                    <button key={p} onClick={() => send(p)} disabled={busy} className="group flex items-start justify-between gap-2 rounded-2xl border border-line/80 bg-canvas/70 px-3.5 py-3 text-left text-xs leading-relaxed text-ink transition hover:-translate-y-0.5 hover:border-brand/40 hover:bg-sky-soft/60 hover:text-navy disabled:opacity-60">
                      <span>{p.length > 95 ? p.slice(0, 93) + "..." : p}</span>
                      <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-muted transition-transform group-hover:translate-x-0.5 group-hover:text-brand" />
                    </button>
                  ))}
                </div>
              </div>)}
            <AnimatePresence initial={false}>{msgs.map((m) => (
              <motion.div key={m.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={cn("flex", m.role === "user" && "justify-end")}>
                <div className={cn("max-w-[92%] rounded-2xl px-4 py-3", m.role === "user" ? "bg-gradient-to-r from-brand to-[#1d4ed8] text-white shadow-sm" : "border border-line/70 bg-canvas/75")}>
                  {m.role === "user" ? <p className="text-sm">{m.content}</p> : <RichText text={m.content} />}
                  {m.role === "assistant" && (
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-line/60 pt-2">
                      <p className="flex flex-wrap items-center gap-1 text-[11px] text-ink-muted">
                        {m.meta?.tools && m.meta.tools.length > 0 && <><Wrench className="h-3 w-3" /><span>{m.meta.tools.join(", ")}</span></>}
                      </p>
                      <button
                        type="button"
                        onClick={() => copyMsg(m.id, m.content)}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-ink-muted transition hover:bg-white hover:text-navy"
                        aria-label="Salin jawaban"
                      >
                        {copiedId === m.id ? <><Check className="h-3 w-3 text-success" /><span className="text-success">Tersalin</span></> : <><Copy className="h-3 w-3" /><span>Salin</span></>}
                      </button>
                    </div>
                  )}
                </div></motion.div>))}</AnimatePresence>
            {busy && <div className="flex items-center gap-2 text-sm text-ink-muted"><Loader2 className="h-4 w-4 animate-spin" />Agent sedang bekerja...</div>}
            {notice && <p className="rounded-2xl bg-warning-soft p-3 text-xs text-warning">{notice}</p>}
            {error && <ErrorBlock text={error} />}
            {approvals.length > 0 && <div className="space-y-2"><h3 className="text-sm font-semibold">Rencana tindakan</h3>{approvals.map((a) => (
              <div key={a.id} className="rounded-2xl border border-line bg-white p-3 text-sm"><div className="flex flex-wrap items-center justify-between gap-2">
                <b>{a.action_type === "update_minimum_stock" ? `Ubah Minimum: ${a.payload.product_name}` : `PO ke ${a.payload.supplier_name}`}</b><StatusBadge s={a.status} /></div>
                <p className="mt-1 text-xs text-ink-muted">{a.action_type === "update_minimum_stock"
                  ? `${a.payload.current_minimum} -> ${a.payload.recommended_minimum} ${a.payload.unit}`
                  : `${(a.payload.items ?? []).map((i) => `${i.product_name} ×${i.quantity} ${i.unit}`).join(", ")} · ${rupiah(a.payload.estimated_cost ?? 0)}`}</p>
                {a.status === "pending" && <Link href="/approvals" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-brand">Tinjau di Approval Center<ChevronRight className="h-3 w-3" /></Link>}</div>))}</div>}
            <div ref={endRef} />
          </div>
          <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); send(input); }}>
            <input aria-label="Pesan untuk AI Assistant" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Tulis pertanyaan atau instruksi..." maxLength={2000} className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-white px-3.5 text-sm transition focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10" />
            <button type="submit" disabled={busy || input.trim().length < 2} aria-label="Kirim" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand text-white shadow-sm transition hover:bg-brand-dark disabled:opacity-50"><Send className="h-4 w-4" /></button></form>
        </GlassCard>

        <div className="space-y-4">
          <GlassCard>
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-navy">Alur Kerja Agent</h2>
              <span className="rounded-full bg-sky-soft px-2 py-0.5 text-[11px] font-semibold tabular-nums text-brand">
                {completedSteps}/{stepList.length}
              </span>
            </div>
            <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-sky-soft">
              <motion.div className="h-full rounded-full bg-gradient-to-r from-brand to-success" initial={false} animate={{ width: `${stepPct}%` }} transition={{ duration: 0.35 }} />
            </div>
            <ol className="space-y-2">{stepList.map((s) => { const st = derived[s.key] ?? "pending"; return (
              <li key={s.key} className={cn("flex items-center gap-2.5 rounded-xl px-2 py-1 text-sm transition-colors", st === "running" && "bg-sky-soft/70", st === "waiting" && "bg-orange-soft/60")}>{icon(st)}<span className={cn(st === "pending" && "text-ink-muted", st === "running" && "font-medium text-navy")}>{s.label}</span><span className="ml-auto text-[11px] text-ink-muted">{stateLabel[st]}</span></li>); })}</ol>
            <p className="mt-3 text-[11px] text-ink-muted">Status berasal dari kejadian backend yang sebenarnya. Langkah 7-8 baru berjalan setelah Anda menyetujui di Approval Center.</p></GlassCard>
          <GlassCard>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-navy">Eksekusi Tools</h2>
              {tools.length > 0 && <Badge tone="blue">{tools.length} dipanggil</Badge>}
            </div>
            {tools.length === 0 ? <p className="text-xs text-ink-muted">Belum ada tool yang dipanggil pada permintaan ini.</p> : <ul className="space-y-2">{tools.map((t, i) => (
              <motion.li key={i} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} className="rounded-xl border border-line/60 bg-canvas/70 p-2.5 text-xs"><div className="flex items-center gap-2"><Badge tone={KIND_TONE[t.kind] ?? "blue"}>{t.kind}</Badge><code className="truncate font-medium">{t.name}</code>
                <span className="ml-auto">{t.status === "running" ? <Loader2 className="h-3.5 w-3.5 animate-spin text-brand" /> : t.status === "success" ? <CheckCircle2 className="h-3.5 w-3.5 text-success" /> : <XCircle className="h-3.5 w-3.5 text-danger" />}</span></div>
                {t.summary && <p className="mt-1 text-ink-muted">{t.summary}</p>}</motion.li>))}</ul>}</GlassCard>
        </div>
      </div>
    </MotionConfig>
  );
}
