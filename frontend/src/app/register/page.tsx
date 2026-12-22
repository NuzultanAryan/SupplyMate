"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AuthShell } from "@/components/layout/auth-shell";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { useAuth } from "@/lib/auth";

export default function RegisterPage() {
  const { register } = useAuth();
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    if (f.password.length < 8) { setError("Kata sandi minimal 8 karakter."); return; }
    setBusy(true); setError("");
    try { await register({ ...f, business_type: "food_beverage" }); router.push("/dashboard"); }
    catch (err) { setError(err instanceof Error ? err.message : "Gagal mendaftar."); }
    finally { setBusy(false); }
  }
  return (
    <AuthShell title="Daftarkan bisnis Anda" subtitle="Akun baru langsung mendapat ruang kerja bisnis sendiri.">
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label="Nama Anda" name="name" required minLength={2} />
        <Field label="Nama bisnis" name="business_name" required minLength={2} />
        <Field label="Email" name="email" type="email" autoComplete="email" required />
        <Field label="Kata sandi (min. 8 karakter)" name="password" type="password" autoComplete="new-password" required />
        {error && <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "Memproses..." : "Buat akun"}</Button>
      </form>
      <p className="text-center text-sm text-ink-muted">Sudah punya akun? <Link href="/login" className="font-semibold text-brand hover:text-brand-dark hover:underline">Masuk</Link></p>
    </AuthShell>
  );
}
