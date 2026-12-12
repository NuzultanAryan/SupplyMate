"use client";
import { useId } from "react";
import { cn } from "@/lib/utils";

export function Field({ label, error, ...p }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  const auto = useId();
  const id = p.id ?? p.name ?? auto;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium text-ink">{label}</label>
      <input id={id} aria-invalid={!!error}
        className={cn("h-10 w-full rounded-control border border-line bg-surface px-3 text-sm placeholder:text-ink-muted",
          error && "border-danger")} {...p} />
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
