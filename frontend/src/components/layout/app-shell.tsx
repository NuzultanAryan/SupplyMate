"use client";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileBarChart,
  Info,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Package,
  RefreshCw,
  Search,
  Settings,
  ShoppingCart,
  Sparkles,
  Truck,
  User,
  Users,
  Warehouse,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { InventoryList, OrderList, Supplier } from "@/lib/models";
import { Summary } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useAdaptiveVisualQuality } from "@/hooks/use-adaptive-visual-quality";
import { Brand } from "./brand";

export const NAV_ITEMS = [
  { href: "/dashboard", label: "Command Center", icon: LayoutDashboard, keywords: "dashboard beranda ringkasan" },
  { href: "/inventory", label: "Inventory", icon: Package, keywords: "stok produk gudang sku" },
  { href: "/suppliers", label: "Suppliers", icon: Users, keywords: "pemasok vendor" },
  { href: "/procurement", label: "Procurement", icon: Warehouse, keywords: "pengadaan po pembelian" },
  { href: "/orders", label: "Orders", icon: ShoppingCart, keywords: "pesanan penjualan" },
  { href: "/distribution", label: "Distribution", icon: Truck, keywords: "pengiriman kurir tracking" },
  { href: "/assistant", label: "AI Assistant", icon: Sparkles, keywords: "agent ai chat analisis" },
  { href: "/approvals", label: "Approval Center", icon: ClipboardCheck, keywords: "persetujuan approve" },
  { href: "/reports", label: "Analytics", icon: FileBarChart, keywords: "laporan export csv" },
];

const ALL_ROUTES = [
  ...NAV_ITEMS,
  { href: "/settings", label: "Pengaturan", icon: Settings, keywords: "profil akun tim staf" },
];

const ROLE_LABEL: Record<string, string> = {
  owner: "Owner",
  manager: "Manager",
  staff: "Staf",
};

const SIDEBAR_STORAGE_KEY = "supplymate.sidebar_collapsed";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { me, loading, logout } = useAuth();
  const visualQuality = useAdaptiveVisualQuality();
  const router = useRouter();
  const path = usePathname();
  const [mobileMenu, setMobileMenu] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [profile, setProfile] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifBusy, setNotifBusy] = useState(false);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [palette, setPalette] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const [searching, setSearching] = useState(false);
  const [dataHits, setDataHits] = useState<{ key: string; href: string; label: string; sub: string; badge: string; icon: typeof Package }[]>([]);
  const [pending, setPending] = useState(0);
  const profileRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true") setCollapsed(true);
    } catch {
      // Abaikan jika localStorage tidak tersedia
    }
  }, []);

  const toggleSidebar = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // Abaikan jika localStorage tidak tersedia
      }
      return next;
    });
  };

  useEffect(() => {
    if (!loading && !me) router.replace("/login");
  }, [loading, me, router]);

  useEffect(() => {
    setMobileMenu(false);
    setProfile(false);
    setNotifOpen(false);
    setPalette(false);
    setQuery("");
  }, [path]);

  const loadNotifications = useMemo(
    () => () => {
      setNotifBusy(true);
      api<Summary>("/api/dashboard/summary")
        .then((d) => {
          setSummary(d);
          setPending(d.pending_approvals);
        })
        .catch(() => undefined)
        .finally(() => setNotifBusy(false));
    },
    [],
  );

  useEffect(() => {
    if (!me) return;
    loadNotifications();
    const t = setInterval(loadNotifications, 30000);
    return () => clearInterval(t);
  }, [me, path, loadNotifications]);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfile(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((v) => !v);
        setProfile(false);
        setNotifOpen(false);
        setMobileMenu(false);
      } else if (e.key === "Escape") {
        setProfile(false);
        setNotifOpen(false);
        setMobileMenu(false);
        setPalette(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  useEffect(() => {
    if (palette) {
      setQuery("");
      setActiveIdx(0);
      setTimeout(() => searchInputRef.current?.focus(), 20);
    }
  }, [palette]);

  const filteredRoutes = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ALL_ROUTES;
    return ALL_ROUTES.filter((r) => r.label.toLowerCase().includes(q) || r.keywords.includes(q));
  }, [query]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  // Pencarian data bisnis (produk, pesanan, supplier) saat query >= 2 karakter
  useEffect(() => {
    const q = query.trim();
    if (!palette || q.length < 2) {
      setDataHits([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(async () => {
      const ql = q.toLowerCase();
      const [invRes, ordRes, supRes] = await Promise.allSettled([
        api<InventoryList>(`/api/inventory?search=${encodeURIComponent(q)}`),
        api<OrderList>(`/api/orders?search=${encodeURIComponent(q)}`),
        api<Supplier[]>("/api/suppliers"),
      ]);
      if (cancelled) return;
      const hits: { key: string; href: string; label: string; sub: string; badge: string; icon: typeof Package }[] = [];
      if (invRes.status === "fulfilled") {
        for (const p of invRes.value.items.slice(0, 4)) {
          hits.push({
            key: `prod-${p.id}`,
            href: "/inventory",
            label: p.name,
            sub: `SKU ${p.sku} · Stok ${p.quantity} ${p.unit}`,
            badge: "Produk",
            icon: Package,
          });
        }
      }
      if (ordRes.status === "fulfilled") {
        for (const o of ordRes.value.items.slice(0, 4)) {
          hits.push({
            key: `ord-${o.id}`,
            href: "/orders",
            label: `Pesanan #${o.id} · ${o.customer_name}`,
            sub: `${o.items.length} item · ${o.status}`,
            badge: "Pesanan",
            icon: ShoppingCart,
          });
        }
      }
      if (supRes.status === "fulfilled") {
        for (const s of supRes.value.filter((x) => x.name.toLowerCase().includes(ql) || (x.contact_person ?? "").toLowerCase().includes(ql)).slice(0, 3)) {
          hits.push({
            key: `sup-${s.id}`,
            href: "/suppliers",
            label: s.name,
            sub: s.contact_person ? `Kontak: ${s.contact_person}` : `${s.offers.length} produk disuplai`,
            badge: "Supplier",
            icon: Users,
          });
        }
      }
      setDataHits(hits);
      setSearching(false);
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [palette, query]);

  const paletteItems = useMemo(
    () => [
      ...filteredRoutes.map((r) => ({
        key: `route-${r.href}`,
        href: r.href,
        label: r.label,
        sub: path.startsWith(r.href) ? "Halaman aktif" : "Buka modul",
        badge: "Menu",
        icon: r.icon,
      })),
      ...dataHits,
    ],
    [filteredRoutes, dataHits, path],
  );

  if (loading || !me) {
    return (
      <div className="grid min-h-screen place-items-center p-4">
        <div className="flex flex-col items-center gap-3 rounded-card border border-white bg-white/90 px-8 py-6 shadow-soft backdrop-blur">
          <Brand />
          <div className="flex items-center gap-2 text-xs text-ink-muted">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-brand" />
            Memuat ruang kerja...
          </div>
        </div>
      </div>
    );
  }

  const initials = me.user.name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="flex min-h-screen">
      {/* Sidebar kiri vertikal (Desktop) */}
      <aside
        id="primary-sidebar"
        aria-label="Navigasi utama"
        className={cn(
          "sticky top-0 z-30 hidden h-screen shrink-0 flex-col border-r border-line/70 bg-white/95 shadow-[6px_0_30px_-24px_rgba(23,37,84,0.2)] lg:flex",
          visualQuality === "full" && "backdrop-blur-md",
          collapsed ? "w-20" : "w-[248px]",
        )}
      >
        {/* Logo & tombol lipat sidebar */}
        <div className={cn("flex h-16 items-center border-b border-line/60 px-4", collapsed ? "justify-center" : "justify-between")}>
          <Link href="/dashboard" className="min-w-0 rounded-xl focus-visible:outline-offset-4" aria-label="SUPPLYMATE Dashboard">
            {collapsed ? (
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand text-white shadow-soft">
                <Package className="h-5 w-5" />
              </span>
            ) : (
              <Brand />
            )}
          </Link>
          {!collapsed && (
            <button
              type="button"
              onClick={toggleSidebar}
              aria-expanded={!collapsed}
              aria-controls="primary-sidebar"
              aria-label="Ciutkan sidebar"
              title="Ciutkan sidebar"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-ink-muted transition hover:bg-sky-soft/70 hover:text-navy"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
        </div>

        {collapsed && (
          <div className="flex justify-center border-b border-line/50 py-2">
            <button
              type="button"
              onClick={toggleSidebar}
              aria-expanded={!collapsed}
              aria-controls="primary-sidebar"
              aria-label="Bentangkan sidebar"
              title="Bentangkan sidebar"
              className="grid h-8 w-8 place-items-center rounded-lg text-ink-muted transition hover:bg-sky-soft/70 hover:text-navy"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Daftar 9 menu utama */}
        <nav aria-label="Menu modul" className="flex-1 overflow-y-auto px-3 py-4" data-lenis-prevent>
          <ul className="space-y-1">
            {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
              const active = path.startsWith(href);
              return (
                <li key={href} className="relative">
                  <Link
                    href={href}
                    title={collapsed ? label : undefined}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative z-10 flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-medium transition-colors",
                      collapsed && "justify-center px-2",
                      active ? "text-white" : "text-ink-muted hover:bg-sky-soft/60 hover:text-navy",
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId={visualQuality === "full" ? "sidebar-active-pill" : undefined}
                        transition={
                          visualQuality === "full"
                            ? { type: "spring", stiffness: 420, damping: 34 }
                            : { duration: 0.12, ease: "easeOut" }
                        }
                        className="absolute inset-0 -z-10 rounded-xl bg-brand shadow-sm"
                      />
                    )}
                    <Icon className="h-[18px] w-[18px] shrink-0" />
                    {!collapsed && <span className="truncate">{label}</span>}
                    {href === "/approvals" && pending > 0 && (
                      <span
                        className={cn(
                          "grid h-5 min-w-5 shrink-0 place-items-center rounded-full px-1.5 text-[11px] font-semibold",
                          collapsed && "absolute right-1.5 top-1.5 h-4 min-w-4 px-1 text-[10px]",
                          !collapsed && "ml-auto",
                          active ? "bg-white/25 text-white" : "bg-orange text-white",
                        )}
                      >
                        {pending}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Footer sidebar: Profil Saya, Pengaturan, Keluar */}
        <div className="border-t border-line/70 px-3 py-3">
          <ul className="space-y-1">
            <li>
              <Link
                href="/settings"
                title={collapsed ? "Profil Saya" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium text-ink-muted transition hover:bg-sky-soft/60 hover:text-navy",
                  collapsed && "justify-center px-2",
                )}
              >
                <User className="h-[17px] w-[17px] shrink-0" />
                {!collapsed && <span>Profil Saya</span>}
              </Link>
            </li>
            <li>
              <Link
                href="/settings"
                title={collapsed ? "Pengaturan" : undefined}
                aria-current={path.startsWith("/settings") ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium transition",
                  collapsed && "justify-center px-2",
                  path.startsWith("/settings")
                    ? "bg-sky-soft font-semibold text-brand"
                    : "text-ink-muted hover:bg-sky-soft/60 hover:text-navy",
                )}
              >
                <Settings className="h-[17px] w-[17px] shrink-0" />
                {!collapsed && <span>Pengaturan</span>}
              </Link>
            </li>
            <li>
              <button
                type="button"
                title={collapsed ? "Keluar" : undefined}
                onClick={() => {
                  logout();
                  router.replace("/login");
                }}
                className={cn(
                  "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium text-ink-muted transition hover:bg-danger-soft hover:text-danger",
                  collapsed && "justify-center px-2",
                )}
              >
                <LogOut className="h-[17px] w-[17px] shrink-0" />
                {!collapsed && <span>Keluar</span>}
              </button>
            </li>
          </ul>
        </div>
      </aside>

      {/* Kolom kanan: Top Header + Demo Banner + Konten Utama */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className={cn(
            "sticky top-0 z-20 border-b border-line/60 bg-white/80",
            visualQuality === "full" && "backdrop-blur-md",
          )}
        >
          <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-3 px-4 sm:px-6 lg:px-8">
            {/* Kontrol mobile/tablet */}
            <div className="flex items-center gap-2.5 lg:hidden">
              <button
                type="button"
                aria-label={mobileMenu ? "Tutup menu" : "Buka menu"}
                aria-expanded={mobileMenu}
                onClick={() => setMobileMenu((v) => !v)}
                className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line/80 bg-white text-navy shadow-sm transition hover:bg-sky-soft/50"
              >
                {mobileMenu ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
              <Link href="/dashboard" className="shrink-0">
                <Brand />
              </Link>
            </div>

            {/* Pencarian cepat Ctrl+K */}
            <button
              type="button"
              onClick={() => setPalette(true)}
              aria-label="Buka pencarian cepat"
              className="flex h-10 min-w-0 flex-1 items-center gap-2.5 rounded-xl border border-line/80 bg-white px-3 text-xs text-ink-muted shadow-sm transition hover:border-brand/40 hover:text-ink sm:max-w-[340px]"
            >
              <Search className="h-4 w-4 shrink-0" />
              <span className="truncate">Cari menu, produk, pesanan...</span>
              <kbd className="ml-auto hidden rounded-md border border-line bg-canvas px-1.5 py-0.5 text-[10px] font-semibold text-ink-muted sm:inline-block">
                Ctrl + K
              </kbd>
            </button>

            <div className="ml-auto flex shrink-0 items-center gap-2.5">
              {/* Pusat Notifikasi Proaktif */}
              {(() => {
                const stockIssues = (summary?.low_stock_count ?? 0) + (summary?.out_of_stock_count ?? 0);
                const notifications: { href: string; title: string; detail: string; tone: "orange" | "danger" | "warning" }[] = [];
                if (pending > 0) {
                  notifications.push({
                    href: "/approvals",
                    title: `${pending} pengadaan menunggu persetujuan`,
                    detail: "Buka Approval Center untuk meninjau & menyetujui.",
                    tone: "orange",
                  });
                }
                if ((summary?.at_risk_orders.length ?? 0) > 0) {
                  notifications.push({
                    href: "/orders",
                    title: `${summary!.at_risk_orders.length} pesanan berisiko terlambat`,
                    detail: summary!.at_risk_orders[0].reasons[0] ?? "Periksa ketersediaan stok pesanan.",
                    tone: "danger",
                  });
                }
                if ((summary?.shipments_delayed ?? 0) > 0) {
                  notifications.push({
                    href: "/distribution",
                    title: `${summary!.shipments_delayed} pengiriman berstatus Delayed`,
                    detail: "Pantau dan perbarui status pengiriman.",
                    tone: "danger",
                  });
                }
                if (stockIssues > 0) {
                  notifications.push({
                    href: "/inventory",
                    title: `${stockIssues} produk stok rendah / habis`,
                    detail: "Segera rencanakan restock atau minta bantuan AI Assistant.",
                    tone: "warning",
                  });
                }
                const notifCount = notifications.length;
                return (
                  <div className="relative" ref={notifRef}>
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen((v) => !v);
                        setProfile(false);
                      }}
                      aria-expanded={notifOpen}
                      aria-label="Pusat notifikasi"
                      title="Pusat notifikasi"
                      className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line/80 bg-white text-navy shadow-sm transition hover:border-brand/40 hover:text-brand"
                    >
                      <Bell className="h-[18px] w-[18px]" />
                      {notifCount > 0 && (
                        <span
                          className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-orange px-1 text-[10px] font-semibold text-white ring-2 ring-white"
                          aria-label={`${notifCount} notifikasi aktif`}
                        >
                          {notifCount}
                        </span>
                      )}
                    </button>

                    <AnimatePresence>
                      {notifOpen && (
                        <motion.div
                          initial={{ opacity: 0, y: 6, scale: 0.98 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 6, scale: 0.98 }}
                          transition={{ duration: 0.14 }}
                          className="absolute right-0 mt-2 w-80 rounded-2xl border border-line/80 bg-white p-2 shadow-soft"
                        >
                          <div className="flex items-center justify-between border-b border-line/70 px-2.5 py-2">
                            <div>
                              <p className="text-sm font-semibold text-navy">Notifikasi Operasional</p>
                              <p className="text-[11px] text-ink-muted">Pembaruan otomatis tiap 30 detik</p>
                            </div>
                            <button
                              type="button"
                              onClick={loadNotifications}
                              disabled={notifBusy}
                              aria-label="Segarkan notifikasi"
                              className="rounded-lg p-1.5 text-ink-muted transition hover:bg-sky-soft hover:text-brand disabled:opacity-50"
                            >
                              <RefreshCw className={cn("h-3.5 w-3.5", notifBusy && "animate-spin")} />
                            </button>
                          </div>

                          <div className="max-h-80 space-y-1 overflow-y-auto py-1.5">
                            {notifications.length === 0 ? (
                              <div className="flex flex-col items-center gap-1.5 px-3 py-6 text-center">
                                <CheckCircle2 className="h-6 w-6 text-success" />
                                <p className="text-sm font-medium text-navy">Semua aman terkendali</p>
                                <p className="text-xs text-ink-muted">Tidak ada stok kritis, keterlambatan, atau persetujuan tertunda.</p>
                              </div>
                            ) : (
                              <AnimatePresence initial={false} mode="popLayout">
                                {notifications.map((n) => (
                                  <motion.div
                                    key={n.href}
                                    layout
                                    initial={{ opacity: 0, y: 6 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, x: 16 }}
                                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                                  >
                                    <Link
                                      href={n.href}
                                      onClick={() => setNotifOpen(false)}
                                      className="flex items-start gap-2.5 rounded-xl p-2.5 transition hover:bg-sky-soft/60"
                                    >
                                      <span
                                        className={cn(
                                          "mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg",
                                          n.tone === "danger"
                                            ? "bg-danger-soft text-danger"
                                            : n.tone === "orange"
                                              ? "bg-orange-soft text-orange"
                                              : "bg-warning-soft text-warning",
                                        )}
                                      >
                                        <AlertTriangle className="h-3.5 w-3.5" />
                                      </span>
                                      <div className="min-w-0">
                                        <p className="text-xs font-semibold text-navy">{n.title}</p>
                                        <p className="mt-0.5 text-[11px] leading-snug text-ink-muted">{n.detail}</p>
                                      </div>
                                    </Link>
                                  </motion.div>
                                ))}
                              </AnimatePresence>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })()}

              {/* Profil pengguna & bisnis */}
              <div className="relative" ref={profileRef}>
                <button
                  type="button"
                  onClick={() => setProfile((v) => !v)}
                  aria-expanded={profile}
                  aria-label="Menu akun"
                  className="flex h-10 items-center gap-2.5 rounded-xl border border-line/80 bg-white py-1 pl-1.5 pr-2.5 shadow-sm transition hover:border-brand/40"
                >
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-navy to-brand text-[11px] font-semibold text-white">
                    {initials}
                  </span>
                  <span className="hidden text-left leading-tight sm:block">
                    <span className="block max-w-[130px] truncate text-[13px] font-semibold text-navy">
                      {me.user.name}
                    </span>
                    <span className="block max-w-[130px] truncate text-[11px] text-ink-muted">
                      {me.business.business_name}
                    </span>
                  </span>
                  <ChevronDown className={cn("h-3.5 w-3.5 shrink-0 text-ink-muted transition-transform", profile && "rotate-180")} />
                </button>

                <AnimatePresence>
                  {profile && (
                    <motion.div
                      initial={{ opacity: 0, y: 6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.98 }}
                      transition={{ duration: 0.14 }}
                      className="absolute right-0 mt-2 w-60 rounded-2xl border border-line/80 bg-white p-1.5 shadow-soft"
                    >
                      <div className="mb-1 border-b border-line/70 px-3 py-2">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-sm font-semibold text-navy">{me.user.name}</p>
                          <span className="shrink-0 rounded-full bg-sky-soft px-2 py-0.5 text-[10px] font-semibold text-brand">
                            {ROLE_LABEL[me.user.role] ?? me.user.role}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-ink-muted">{me.user.email}</p>
                      </div>
                      <Link
                        href="/settings"
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-ink transition hover:bg-sky-soft"
                      >
                        <Settings className="h-4 w-4 text-ink-muted" />
                        Pengaturan
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          logout();
                          router.replace("/login");
                        }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-danger transition hover:bg-danger-soft"
                      >
                        <LogOut className="h-4 w-4" />
                        Keluar
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>

          {/* Drawer navigasi tablet & mobile */}
          <AnimatePresence>
            {mobileMenu && (
              <motion.nav
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: visualQuality === "full" ? 0.16 : 0.1, ease: "easeOut" }}
                aria-label="Menu mobile"
                className="overflow-hidden border-t border-line/70 bg-white/95 lg:hidden"
              >
                <div className="grid grid-cols-2 gap-1.5 p-3 sm:grid-cols-3">
                  {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
                    const active = path.startsWith(href);
                    return (
                      <Link
                        key={href}
                        href={href}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                          active ? "bg-brand text-white shadow-sm" : "text-ink hover:bg-sky-soft",
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <Icon className="h-4 w-4 shrink-0" />
                          <span className="truncate">{label}</span>
                        </span>
                        {href === "/approvals" && pending > 0 && (
                          <span
                            className={cn(
                              "grid h-5 min-w-5 shrink-0 place-items-center rounded-full px-1 text-[11px] font-semibold",
                              active ? "bg-white/25 text-white" : "bg-orange text-white",
                            )}
                          >
                            {pending}
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between border-t border-line/60 px-4 py-2.5 text-xs">
                  <Link href="/settings" className="inline-flex items-center gap-1.5 font-medium text-ink-muted hover:text-navy">
                    <Settings className="h-3.5 w-3.5" />
                    Pengaturan
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      logout();
                      router.replace("/login");
                    }}
                    className="inline-flex items-center gap-1.5 font-medium text-danger"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Keluar
                  </button>
                </div>
              </motion.nav>
            )}
          </AnimatePresence>
        </header>

        {/* Banner Mode Demo */}
        {me.business.is_demo && (
          <div className="mx-auto w-full max-w-[1440px] px-4 pt-4 sm:px-6 lg:px-8">
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-warning/25 bg-[#FEF7E0] px-4 py-2 text-center text-xs font-medium text-[#B45309] shadow-sm">
              <Info className="h-3.5 w-3.5 shrink-0" />
              <span>Mode demo: seluruh data di akun ini adalah simulasi, bukan transaksi bisnis nyata.</span>
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>

      {/* Command Palette Ctrl + K */}
      <AnimatePresence>
        {palette && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[12vh]"
          >
            <button
              type="button"
              aria-label="Tutup pencarian"
              onClick={() => setPalette(false)}
              className="absolute inset-0 bg-navy/35 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, y: -10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.98 }}
              transition={{ duration: 0.14 }}
              role="dialog"
              aria-modal="true"
              aria-label="Navigasi cepat"
              className={cn(
                "relative w-full max-w-lg overflow-hidden rounded-2xl border border-white bg-white/95 shadow-2xl",
                visualQuality === "full" && "backdrop-blur-xl",
              )}
            >
              <div className="flex items-center gap-2.5 border-b border-line/80 px-4 py-3">
                <Search className="h-4 w-4 shrink-0 text-ink-muted" />
                <input
                  ref={searchInputRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowDown") {
                      e.preventDefault();
                      setActiveIdx((i) => (paletteItems.length ? (i + 1) % paletteItems.length : 0));
                    } else if (e.key === "ArrowUp") {
                      e.preventDefault();
                      setActiveIdx((i) =>
                        paletteItems.length ? (i - 1 + paletteItems.length) % paletteItems.length : 0,
                      );
                    } else if (e.key === "Enter" && paletteItems[activeIdx]) {
                      e.preventDefault();
                      router.push(paletteItems[activeIdx].href);
                      setPalette(false);
                    }
                  }}
                  placeholder="Ketik nama halaman, produk, SKU, pesanan, atau supplier..."
                  className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-ink-muted"
                />
                {searching && <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-brand" />}
                <button
                  type="button"
                  onClick={() => setPalette(false)}
                  className="rounded-md border border-line px-1.5 py-0.5 text-[10px] font-medium text-ink-muted hover:bg-canvas"
                >
                  ESC
                </button>
              </div>
              <ul className="max-h-80 overflow-y-auto p-2" data-lenis-prevent>
                {paletteItems.length === 0 ? (
                  <li className="px-3 py-6 text-center text-sm text-ink-muted">
                    {searching ? "Mencari data..." : "Tidak ada hasil yang cocok."}
                  </li>
                ) : (
                  paletteItems.map(({ key, href, label, sub, badge, icon: Icon }, idx) => {
                    const selected = idx === activeIdx;
                    return (
                      <li key={key}>
                        <button
                          type="button"
                          onMouseEnter={() => setActiveIdx(idx)}
                          onClick={() => {
                            router.push(href);
                            setPalette(false);
                          }}
                          className={cn(
                            "flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition",
                            selected ? "bg-sky-soft text-brand" : "text-ink hover:bg-canvas",
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <Icon className="h-4 w-4 shrink-0" />
                            <span className="min-w-0">
                              <span className="block truncate font-medium">{label}</span>
                              <span className="block truncate text-[11px] text-ink-muted">{sub}</span>
                            </span>
                          </span>
                          <span className="shrink-0 rounded-full bg-canvas px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
                            {badge}
                          </span>
                        </button>
                      </li>
                    );
                  })
                )}
              </ul>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
