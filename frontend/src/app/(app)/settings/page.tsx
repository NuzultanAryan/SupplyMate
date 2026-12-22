"use client";
import { MotionConfig } from "framer-motion";
import { Check, ShieldCheck, Trash2, UserPlus, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Badge, Confirm, ErrorBlock, GlassCard, LoadingBlock, Modal, PageHeader, SelectField, useAction } from "@/components/ui/kit";
import { useAuth } from "@/lib/auth";
import { del, post, put, useApi } from "@/lib/use-api";

type Settings = { business: { business_name: string; business_type: string; address: string | null; is_demo: boolean }; members: { id: number; name: string; email: string; role: string }[]; me: number };
const ROLE_LABEL: Record<string, string> = { owner: "Owner", manager: "Manager", staff: "Staf" };

export default function SettingsPage() {
  const { me } = useAuth();
  const role = me?.user.role ?? "staff";
  const { data, error, loading, reload } = useApi<Settings>("/api/settings");
  const { run, busy } = useAction(reload);
  const [biz, setBiz] = useState<{ business_name: string; address: string } | null>(null);
  const [member, setMember] = useState<{ name: string; email: string; password: string; role: string } | null>(null);
  const [rm, setRm] = useState<Settings["members"][number] | null>(null);
  const b = biz ?? (data ? { business_name: data.business.business_name, address: data.business.address ?? "" } : null);

  return (
    <MotionConfig reducedMotion="user">
      <PageHeader title="Settings" desc="Profil bisnis dan anggota tim. Hak akses: owner dan manager boleh menyetujui; staf hanya melihat dan mengelola operasional harian." />
      {loading ? <LoadingBlock /> : error ? <ErrorBlock text={error} retry={reload} /> : data && b && (
        <div className="grid gap-5 lg:grid-cols-2">
          <GlassCard className="space-y-4"><h2 className="text-base font-semibold text-navy">Profil Bisnis</h2>
            {data.business.is_demo && <Badge tone="amber">Data simulasi (demo)</Badge>}
            <Field label="Nama bisnis" value={b.business_name} disabled={role === "staff"} onChange={(e) => setBiz({ ...b, business_name: e.target.value })} />
            <Field label="Alamat" value={b.address} disabled={role === "staff"} onChange={(e) => setBiz({ ...b, address: e.target.value })} />
            {role !== "staff" ? <div className="flex justify-end"><Button disabled={busy || b.business_name.trim().length < 2 || !biz} onClick={async () => { if (await run(() => put("/api/settings/business", { business_name: b.business_name.trim(), business_type: data.business.business_type, address: b.address.trim() || null }), "Profil bisnis disimpan.")) setBiz(null); }}>Simpan</Button></div> : <p className="text-xs text-ink-muted">Hanya owner atau manager yang dapat mengubah profil.</p>}</GlassCard>
          <GlassCard className="space-y-4"><div className="flex items-center justify-between"><h2 className="text-base font-semibold text-navy">Anggota Tim</h2>
            {role === "owner" && <Button size="sm" onClick={() => setMember({ name: "", email: "", password: "", role: "staff" })}><UserPlus className="h-4 w-4" />Tambah</Button>}</div>
            <ul className="space-y-2">{data.members.map((m) => {
              const ini = m.name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
              const avTone = m.role === "owner" ? "from-navy to-brand text-white" : m.role === "manager" ? "from-brand to-sky-500 text-white" : "from-slate-200 to-slate-300 text-slate-700";
              return (
              <li key={m.id} className="flex items-center justify-between gap-3 rounded-2xl border border-line/60 bg-canvas/60 px-3.5 py-2.5 text-sm transition hover:border-brand/25">
                <div className="flex min-w-0 items-center gap-3">
                  <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-xs font-semibold ${avTone}`}>{ini}</span>
                  <div className="min-w-0"><p className="truncate font-medium text-navy">{m.name}{m.id === data.me && " (Anda)"}</p><p className="truncate text-xs text-ink-muted">{m.email}</p></div>
                </div>
                <div className="flex items-center gap-2"><Badge tone={m.role === "staff" ? "gray" : "blue"}>{ROLE_LABEL[m.role]}</Badge>
                  {role === "owner" && m.id !== data.me && <Button variant="ghost" size="sm" aria-label={`Hapus ${m.name}`} onClick={() => setRm(m)}><Trash2 className="h-4 w-4 text-danger" /></Button>}</div></li>); })}</ul></GlassCard>
          <GlassCard className="space-y-3 lg:col-span-2">
            <div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-xl bg-sky-soft text-brand"><ShieldCheck className="h-4 w-4" /></span><div><h2 className="text-base font-semibold text-navy">Matriks Hak Akses (RBAC)</h2><p className="text-xs text-ink-muted">Ditegakkan langsung di backend FastAPI pada setiap endpoint.</p></div></div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-sm">
                <thead><tr className="border-b border-line text-left text-xs text-ink-muted"><th className="py-2 pr-4">Kemampuan</th><th className="px-3 py-2 text-center">Owner</th><th className="px-3 py-2 text-center">Manager</th><th className="px-3 py-2 text-center">Staf</th></tr></thead>
                <tbody className="divide-y divide-line/60">
                  {[
                    ["Lihat dashboard, stok, pesanan & pengiriman", true, true, true],
                    ["Tambah/edit produk, pesanan & pengiriman", true, true, true],
                    ["Approve / Edit / Reject usulan AI (Approval Center)", true, true, false],
                    ["Ubah profil bisnis", true, true, false],
                    ["Tambah / hapus anggota tim", true, false, false],
                  ].map(([label, o, m, s]) => (
                    <tr key={String(label)}>
                      <td className="py-2.5 pr-4 text-ink">{label}</td>
                      {[o, m, s].map((ok, i) => (
                        <td key={i} className="px-3 py-2.5 text-center">
                          {ok ? <Check className="mx-auto h-4 w-4 text-success" /> : <X className="mx-auto h-4 w-4 text-line" />}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </GlassCard>
        </div>)}
      <Modal open={!!member} onClose={() => setMember(null)} title="Tambah anggota tim">
        {member && <div className="space-y-3"><Field label="Nama" value={member.name} onChange={(e) => setMember({ ...member, name: e.target.value })} /><Field label="Email" type="email" value={member.email} onChange={(e) => setMember({ ...member, email: e.target.value })} />
          <Field label="Kata sandi sementara (min. 8 karakter)" type="password" value={member.password} onChange={(e) => setMember({ ...member, password: e.target.value })} />
          <SelectField label="Peran" value={member.role} onChange={(e) => setMember({ ...member, role: e.target.value })}><option value="staff">Staf (tidak bisa approve)</option><option value="manager">Manager (bisa approve)</option></SelectField>
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setMember(null)}>Batal</Button>
            <Button disabled={busy || member.name.trim().length < 2 || !member.email.includes("@") || member.password.length < 8} onClick={async () => { if (await run(() => post("/api/settings/team", member), "Anggota ditambahkan.")) setMember(null); }}>Tambah</Button></div></div>}
      </Modal>
      <Confirm open={!!rm} title="Hapus anggota?" text={`Akun ${rm?.name} tidak akan bisa masuk lagi.`} busy={busy} onClose={() => setRm(null)} onConfirm={async () => { if (rm && await run(() => del(`/api/settings/team/${rm.id}`), "Anggota dihapus.")) setRm(null); }} />
    </MotionConfig>
  );
}
