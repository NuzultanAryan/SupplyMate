"use client";
import { AlertCircle, ArrowRight, Eye, EyeOff, Loader2, Lock, Mail, Sparkles } from "lucide-react";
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
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await login(email.trim(), password);
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal masuk.");
    } finally {
      setBusy(false);
    }
  }

  function fillDemo() {
    setEmail("demo@supplymate.id");
    setPassword("demo12345");
    setError("");
  }

  return (
    <AuthShell title="Selamat datang kembali" subtitle="Masuk dengan akun bisnis Anda untuk membuka Command Center.">
      <form onSubmit={onSubmit} className="space-y-4">
        <Field
          label="Email bisnis"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="nama@bisnis.id"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          icon={<Mail className="h-4 w-4" />}
          required
        />

        <Field
          label="Kata sandi"
          name="password"
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          placeholder="Masukkan kata sandi"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          icon={<Lock className="h-4 w-4" />}
          endAdornment={
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
              className="rounded-lg p-1.5 text-ink-muted transition hover:bg-canvas hover:text-ink"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          }
          required
        />

        {error && (
          <div role="alert" className="flex items-start gap-2.5 rounded-control border border-danger/20 bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <Button type="submit" className="h-11 w-full shadow-sm" disabled={busy}>
          {busy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Memproses...
            </>
          ) : (
            <>
              Masuk ke Dashboard
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </Button>
      </form>

      <div className="rounded-2xl border border-line/80 bg-canvas/80 p-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-navy">
              <Sparkles className="h-3.5 w-3.5 text-brand" />
              Ingin langsung mencoba?
            </p>
            <p className="mt-0.5 truncate text-xs text-ink-muted">
              Akun demo: <span className="font-medium text-ink">demo@supplymate.id</span>
            </p>
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={fillDemo} className="shrink-0 text-xs">
            Isi Akun Demo
          </Button>
        </div>
      </div>

      <p className="text-center text-sm text-ink-muted">
        Belum punya akun?{" "}
        <Link href="/register" className="font-semibold text-brand hover:text-brand-dark hover:underline">
          Daftar bisnis baru
        </Link>
      </p>
    </AuthShell>
  );
}
