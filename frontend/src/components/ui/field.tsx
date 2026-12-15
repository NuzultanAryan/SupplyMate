"use client";
import { useId } from "react";
import { cn } from "@/lib/utils";

type FieldProps = React.InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  error?: string;
  icon?: React.ReactNode;
  endAdornment?: React.ReactNode;
};

export function Field({ label, error, icon, endAdornment, className, ...p }: FieldProps) {
  const auto = useId();
  const id = p.id ?? p.name ?? auto;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-ink">{label}</label>
      <div className="relative flex items-center">
        {icon && (
          <span className="pointer-events-none absolute left-3.5 flex items-center text-ink-muted">
            {icon}
          </span>
        )}
        <input
          id={id}
          aria-invalid={!!error}
          className={cn(
            "h-11 w-full rounded-control border border-line bg-surface px-3.5 text-sm text-ink transition placeholder:text-ink-muted/70 focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10",
            icon && "pl-10",
            endAdornment && "pr-10",
            error && "border-danger focus:border-danger focus:ring-danger/10",
            className,
          )}
          {...p}
        />
        {endAdornment && (
          <span className="absolute right-2 flex items-center">
            {endAdornment}
          </span>
        )}
      </div>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
