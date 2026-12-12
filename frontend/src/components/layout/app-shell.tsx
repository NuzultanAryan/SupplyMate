"use client";
import { ChevronDown, ClipboardCheck, LayoutDashboard, LogOut, Menu, Package, Settings, ShoppingCart, Sparkles,
  Truck, Users, Warehouse, FileBarChart, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { Brand } from "./brand";

const NAV = [
  { href: "/dashboard", label: "Command Center", icon: LayoutDashboard },
  { href: "/inventory", label: "Inventory", icon: Package },
  { href: "/suppliers", label: "Suppliers", icon: Users },
  { href: "/procurement", label: "Procurement", icon: Warehouse },
  { href: "/orders", label: "Orders", icon: ShoppingCart },
  { href: "/distribution", label: "Distribution", icon: Truck },
  { href: "/assistant", label: "AI Assistant", icon: Sparkles },
  { href: "/approvals", label: "Approval Center", icon: ClipboardCheck },
  { href: "/reports", label: "Analytics", icon: FileBarChart },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { me, loading, logout } = useAuth();
  const router = useRouter();
  const path = usePathname();
  const [menu, setMenu] = useState(false);
  const [profile, setProfile] = useState(false);
  const [pending, setPending] = useState(0);

  useEffect(() => { if (!loading && !me) router.replace("/login"); }, [loading, me, router]);
  useEffect(() => { setMenu(false); setProfile(false); }, [path]);
  useEffect(() => {
    if (!me) return;
    const load = () => api<{ pending_count: number }>("/api/approvals?status=pending").then((d) => setPending(d.pending_count)).catch(() => undefined);
    load(); const t = setInterval(load, 30000); return () => clearInterval(t);
  }, [me, path]);
  if (loading || !me) return <div className="grid min-h-screen place-items-center text-sm text-ink-muted">Memuat...</div>;

  const initials = me.user.name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 px-4 pt-4 lg:px-8">
        <div className="mx-auto flex max-w-[1500px] items-center gap-4">
          <Brand />
          <nav aria-label="Menu utama" className="ml-4 hidden flex-1 xl:block">
            <ul className="flex w-fit items-center gap-1 rounded-2xl border border-white bg-white/85 p-1.5 shadow-soft backdrop-blur">
              {NAV.map(({ href, label }) => {
                const active = path.startsWith(href);
                return (
                  <li key={href}>
                    <Link href={href} aria-current={active ? "page" : undefined}
                      className={cn("block rounded-xl px-4 py-2 text-sm font-medium transition-colors",
                        active ? "bg-brand text-white shadow-sm" : "text-ink hover:bg-sky-soft")}>{label}</Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <Link href="/approvals" aria-label="Buka Approval Center" title="Approval Center"
              className="relative grid h-11 w-11 place-items-center rounded-xl border border-white bg-white/85 shadow-soft"><ClipboardCheck className="h-5 w-5" />
              {pending > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-orange px-1 text-[11px] font-semibold text-white" aria-label={`${pending} menunggu persetujuan`}>{pending}</span>}</Link>
            <div className="relative">
              <button onClick={() => setProfile((v) => !v)} aria-expanded={profile} aria-label="Menu akun"
                className="flex items-center gap-2 rounded-xl border border-white bg-white/85 py-1.5 pl-1.5 pr-3 shadow-soft">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-navy text-xs font-semibold text-white">{initials}</span>
                <span className="hidden text-left text-sm leading-tight sm:block">
                  <span className="block font-medium">{me.user.name}</span>
                  <span className="block text-xs text-ink-muted">{me.business.business_name}</span>
                </span>
                <ChevronDown className="h-4 w-4 text-ink-muted" />
              </button>
              {profile && (
                <div className="absolute right-0 mt-2 w-52 rounded-2xl border border-white bg-white p-1.5 shadow-soft">
                  <Link href="/settings" className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-sky-soft"><Settings className="h-4 w-4" />Pengaturan</Link>
                  <button onClick={() => { logout(); router.replace("/login"); }}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-danger hover:bg-danger-soft"><LogOut className="h-4 w-4" />Keluar</button>
                </div>
              )}
            </div>
            <button aria-label={menu ? "Tutup menu" : "Buka menu"} onClick={() => setMenu((v) => !v)}
              className="grid h-11 w-11 place-items-center rounded-xl border border-white bg-white/85 shadow-soft xl:hidden">
              {menu ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
        {menu && (
          <nav aria-label="Menu utama" className="mx-auto mt-3 grid max-w-[1500px] grid-cols-2 gap-1 rounded-2xl border border-white bg-white p-2 shadow-soft sm:grid-cols-3 xl:hidden">
            {NAV.map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} className={cn("flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm",
                path.startsWith(href) ? "bg-brand text-white" : "hover:bg-sky-soft")}><Icon className="h-4 w-4" />{label}</Link>
            ))}
          </nav>
        )}
      </header>
      {me.business.is_demo && (
        <div className="mx-auto mt-3 max-w-[1500px] px-4 lg:px-8">
          <p className="rounded-xl bg-warning-soft px-4 py-2 text-center text-xs text-warning">
            Mode demo: semua data di akun ini adalah simulasi, bukan transaksi bisnis nyata.
          </p>
        </div>
      )}
      <main className="mx-auto max-w-[1500px] p-4 lg:p-8">{children}</main>
    </div>
  );
}
