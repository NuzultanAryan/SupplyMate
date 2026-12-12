"use client";
import { animate, useReducedMotion } from "framer-motion";
import { useEffect, useRef } from "react";

export function AnimatedNumber({ value, format = (n) => String(Math.round(n)) }: { value: number; format?: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduce = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduce) { el.textContent = format(value); return; }
    const c = animate(0, value, { duration: 0.9, ease: "easeOut", onUpdate: (v) => { el.textContent = format(v); } });
    return () => c.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, reduce]);
  return <span ref={ref} className="tabular-nums">{format(value)}</span>;
}
