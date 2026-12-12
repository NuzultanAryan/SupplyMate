import { cn } from "@/lib/utils";

export const Card = ({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) =>
  <div className={cn("rounded-card border border-white bg-white/85 p-5 shadow-soft backdrop-blur", className)} {...p} />;

export const CardTitle = ({ title, hint, right }: { title: string; hint?: string; right?: React.ReactNode }) => (
  <div className="mb-4 flex items-start justify-between gap-2">
    <div><h2 className="text-base font-semibold">{title}</h2>{hint && <p className="text-xs text-ink-muted">{hint}</p>}</div>
    {right}
  </div>
);

export const EmptyNote = ({ children }: { children: React.ReactNode }) =>
  <p className="rounded-control bg-sky-soft/70 px-3 py-4 text-center text-sm text-ink-muted">{children}</p>;
