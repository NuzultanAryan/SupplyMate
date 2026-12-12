"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AuthShell } from "@/components/layout/auth-shell";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { useAuth } from "@/lib/auth";

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setError("");
    try { await login(String(f.get("email")), String(f.get("password"))); router.push("/dashboard"); }
    catch (err) { setError(err instanceof Error ? err.message : "Gagal masuk."); }
    finally { setBusy(false); }
  }
  return (
    <AuthShell title="Masuk ke SUPPLYMATE" subtitle="Gunakan email dan kata sandi akun bisnis Anda.">
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label="Email" name="email" type="email" autoComplete="email" required />
        <Field label="Kata sandi" name="password" type="password" autoComplete="current-password" required />
        {error && <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "Memproses..." : "Masuk"}</Button>
      </form>
      <p className="text-sm text-ink-muted">Belum punya akun? <Link href="/register" className="font-medium text-brand">Daftar bisnis</Link></p>
    </AuthShell>
  );
}
