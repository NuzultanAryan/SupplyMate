"use client";
import { motion } from "framer-motion";
import { AlertTriangle, Check } from "lucide-react";
import { buildSteps } from "@/lib/tracking";
import { ShipmentStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export function TrackingTimeline({ status }: { status: ShipmentStatus }) {
  const steps = buildSteps(status);
  const done = steps.filter((s) => s.state === "completed").length;
  return (
    <ol className="relative grid grid-cols-3 gap-y-5 sm:grid-cols-6" aria-label="Timeline pengiriman">
      <div className="absolute left-[8%] right-[8%] top-4 hidden h-0.5 bg-line sm:block" aria-hidden>
        <motion.div className="h-full bg-brand" initial={false} animate={{ width: `${Math.max(0, done - 1) / (steps.length - 1) * 100}%` }} transition={{ duration: 0.5 }} />
      </div>
      {steps.map((s, i) => (
        <li key={s.label} className="relative flex flex-col items-center gap-1.5 text-center" aria-current={s.state === "current" ? "step" : undefined}>
          <motion.span layout className={cn("grid h-8 w-8 place-items-center rounded-full border-2 bg-white text-xs font-semibold",
            s.state === "completed" && "border-brand bg-brand text-white", s.state === "current" && "border-orange text-orange ring-4 ring-orange-soft",
            s.state === "delayed" && "border-danger text-danger ring-4 ring-danger-soft", s.state === "upcoming" && "border-line text-ink-muted")}>
            {s.state === "completed" ? <Check className="h-4 w-4" /> : s.state === "delayed" ? <AlertTriangle className="h-4 w-4" /> : i + 1}
          </motion.span>
          <span className={cn("text-xs", s.state === "upcoming" ? "text-ink-muted" : "font-medium")}>{s.label}</span>
          <span className="sr-only">{s.state}</span>
        </li>
      ))}
    </ol>
  );
}
