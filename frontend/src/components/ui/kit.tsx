"use client";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Info, Loader2, X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from "react";
import { AnimatedNumber } from "@/components/motion/animated-number";
import { cn } from "@/lib/utils";
import { Button } from "./button";

/* ---------- Toast ---------- */
type Toast = { id: number; kind: "success" | "error"; text: string };
const ToastCtx = createContext<{ success: (t: string) => void; error: (t: string) => void } | null>(null);
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((kind: Toast["kind"], text: string) => {
    const id = Date.now() + Math.random();
    setItems((p) => [...p, { id, kind, text }]);
    setTimeout(() => setItems((p) => p.filter((x) => x.id !== id)), 4500);
  }, []);
  const api = { success: (t: string) => push("success", t), error: (t: string) => push("error", t) };
  return (
    <ToastCtx.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[min(92vw,380px)] flex-col gap-2" aria-live="polite">
        <AnimatePresence>
          {items.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, x: 40 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 40 }}
              role={t.kind === "error" ? "alert" : "status"}
              className={cn(
                "pointer-events-auto flex items-start gap-2.5 rounded-2xl border bg-white p-3.5 text-sm shadow-soft",
                t.kind === "error" ? "border-danger/30" : "border-success/30",
              )}
            >
              {t.kind === "error" ? (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
              )}
              <span>{t.text}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => {
  const c = useContext(ToastCtx);
  if (!c) throw new Error("ToastProvider hilang");
  return c;
};

/** Jalankan aksi API: tampilkan toast sukses/gagal, muat ulang data, kembalikan true bila berhasil. */
export function useAction(reload: () => unknown) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async (fn: () => Promise<unknown>, ok: string) => {
      setBusy(true);
      try {
        await fn();
        toast.success(ok);
        await reload();
        return true;
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Terjadi kesalahan.");
        return false;
      } finally {
        setBusy(false);
      }
    },
    [reload, toast],
  );
  return { run, busy };
}

/* ---------- Modal ---------- */
export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    document.addEventListener("keydown", k);
    ref.current?.focus();
    return () => document.removeEventListener("keydown", k);
  }, [open]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 grid place-items-center p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <button aria-label="Tutup" className="absolute inset-0 bg-navy/40 backdrop-blur-[2px]" onClick={onClose} />
          <motion.div
            ref={ref}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            data-lenis-prevent
            initial={{ y: 16, scale: 0.98 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 16, scale: 0.98 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            className={cn(
              "relative max-h-[90vh] w-full overflow-y-auto rounded-card border border-line/60 bg-white p-6 shadow-2xl outline-none",
              wide ? "max-w-3xl" : "max-w-lg",
            )}
          >
            <div className="mb-4 flex items-center justify-between gap-3 border-b border-line/70 pb-3">
              <h2 className="text-lg font-semibold text-navy">{title}</h2>
              <button
                onClick={onClose}
                aria-label="Tutup"
                className="rounded-xl p-1.5 text-ink-muted transition hover:bg-canvas hover:text-navy"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Confirm({
  open,
  title,
  text,
  confirmLabel = "Hapus",
  onConfirm,
  onClose,
  busy,
}: {
  open: boolean;
  title: string;
  text: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onClose: () => void;
  busy?: boolean;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <p className="text-sm leading-relaxed text-ink-muted">{text}</p>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Batal
        </Button>
        <Button variant="danger" onClick={onConfirm} disabled={busy}>
          {busy ? "Memproses..." : confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

/* ---------- Bagian kecil & Design Tokens ---------- */
const TONES: Record<string, string> = {
  green: "bg-success-soft text-success",
  amber: "bg-warning-soft text-warning",
  red: "bg-danger-soft text-danger",
  blue: "bg-sky-soft text-brand",
  orange: "bg-orange-soft text-orange",
  gray: "bg-canvas text-ink-muted",
};
export const Badge = ({ tone = "gray", children }: { tone?: keyof typeof TONES; children: React.ReactNode }) => (
  <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium", TONES[tone])}>
    {children}
  </span>
);

export const STATUS_TONE: Record<string, keyof typeof TONES> = {
  "In Stock": "green",
  "Low Stock": "amber",
  "Out of Stock": "red",
  Overstock: "blue",
  New: "blue",
  Processing: "blue",
  Packaging: "blue",
  "Ready to Ship": "orange",
  Shipped: "orange",
  Completed: "green",
  Cancelled: "gray",
  Draft: "gray",
  "Pending Approval": "amber",
  Approved: "blue",
  Ordered: "orange",
  Received: "green",
  Rejected: "red",
  Preparing: "blue",
  Ready: "blue",
  "In Transit": "orange",
  Delivered: "green",
  Delayed: "red",
  pending: "amber",
  approved: "blue",
  executing: "orange",
  executed: "green",
  rejected: "red",
  failed: "red",
};
export const StatusBadge = ({ s, label }: { s: string; label?: string }) => (
  <Badge tone={STATUS_TONE[s] ?? "gray"}>{label ?? s}</Badge>
);

export function PageHeader({
  title,
  desc,
  actions,
}: {
  title: string;
  desc?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-[24px] font-bold tracking-tight text-navy sm:text-[26px]">{title}</h1>
        {desc && <p className="mt-0.5 text-sm text-ink-muted">{desc}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function KpiCard({
  label,
  value,
  hint,
  icon: Icon,
  iconTone = "bg-sky-soft text-brand",
  valueTone = "text-navy",
  formattedValue,
  className,
}: {
  label: string;
  value?: number;
  hint?: string;
  icon: React.ElementType;
  iconTone?: string;
  valueTone?: string;
  formattedValue?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 items-center justify-between gap-3 rounded-card border border-line/70 bg-white p-4 shadow-soft",
        className,
      )}
    >
      <div className="min-w-0">
        <p className="truncate text-xs font-medium text-ink-muted">{label}</p>
        <p className={cn("mt-1 truncate text-2xl font-bold tracking-tight tabular-nums", valueTone)}>
          {formattedValue !== undefined ? (
            formattedValue
          ) : value !== undefined ? (
            <AnimatedNumber value={value} />
          ) : (
            "-"
          )}
        </p>
        {hint && <p className="mt-0.5 truncate text-[11px] text-ink-muted">{hint}</p>}
      </div>
      <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-2xl", iconTone)}>
        <Icon className="h-5 w-5" />
      </span>
    </div>
  );
}

export const Spinner = () => <Loader2 className="h-4 w-4 animate-spin" aria-label="Memuat" />;
export function LoadingBlock() {
  return (
    <div className="space-y-3" aria-busy="true">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-14 animate-pulse rounded-2xl bg-white/80" />
      ))}
    </div>
  );
}
export function ErrorBlock({ text, retry }: { text: string; retry?: () => void }) {
  return (
    <div role="alert" className="flex items-center justify-between gap-3 rounded-2xl border border-danger/20 bg-danger-soft p-4 text-sm text-danger">
      <span>{text}</span>
      {retry && (
        <Button size="sm" variant="secondary" onClick={retry}>
          Coba lagi
        </Button>
      )}
    </div>
  );
}
export const Empty = ({
  icon: Icon = Info,
  title,
  text,
  action,
}: {
  icon?: React.ElementType;
  title: string;
  text?: string;
  action?: React.ReactNode;
}) => (
  <div className="grid place-items-center gap-2 rounded-2xl border border-dashed border-line bg-canvas/60 px-4 py-10 text-center">
    <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white text-ink-muted shadow-sm">
      <Icon className="h-5 w-5" />
    </span>
    <p className="font-semibold text-navy">{title}</p>
    {text && <p className="max-w-sm text-sm text-ink-muted">{text}</p>}
    {action}
  </div>
);

export function SelectField({ label, children, ...p }: React.SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  const auto = useId();
  const id = p.id ?? p.name ?? auto;
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-ink">
          {label}
        </label>
      )}
      <select
        id={id}
        className="h-10 w-full rounded-control border border-line bg-white px-3 text-sm text-ink transition focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10"
        {...p}
      >
        {children}
      </select>
    </div>
  );
}
export function TextAreaField({ label, ...p }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string }) {
  const auto = useId();
  const id = p.id ?? p.name ?? auto;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
      </label>
      <textarea
        id={id}
        rows={3}
        className="w-full rounded-control border border-line bg-white px-3 py-2 text-sm text-ink transition focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10"
        {...p}
      />
    </div>
  );
}
export const GlassCard = ({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn("min-w-0 rounded-card border border-line/70 bg-white p-5 shadow-soft", className)}
    {...p}
  />
);
export const Table = ({ children }: { children: React.ReactNode }) => (
  <div className="overflow-x-auto" data-lenis-prevent>
    <table className="w-full min-w-[640px] text-sm">{children}</table>
  </div>
);
export const Th = ({ children, className }: { children?: React.ReactNode; className?: string }) => (
  <th className={cn("border-b border-line pb-2.5 pr-3 text-left text-[11px] font-semibold uppercase tracking-wider text-ink-muted", className)}>
    {children}
  </th>
);
export const Td = ({ children, className }: { children?: React.ReactNode; className?: string }) => (
  <td className={cn("border-b border-line/60 py-3 pr-3 align-middle text-ink last:pr-0", className)}>{children}</td>
);
