"use client";
import { animate, useReducedMotion } from "framer-motion";
import { useEffect, useRef } from "react";

export function AnimatedNumber({ value, format = (n) => String(Math.round(n)) }: { value: number; format?: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prevRef = useRef<number | null>(null);
  const formatRef = useRef(format);
  formatRef.current = format;
  const reduce = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduce) {
      el.textContent = formatRef.current(value);
      prevRef.current = value;
      return;
    }
    const from = prevRef.current ?? 0;
    if (from === value) {
      el.textContent = formatRef.current(value);
      return;
    }
    const c = animate(from, value, {
      duration: prevRef.current === null ? 0.75 : 0.45,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => {
        el.textContent = formatRef.current(v);
      },
      onComplete: () => {
        el.textContent = formatRef.current(value);
      },
    });
    prevRef.current = value;
    return () => c.stop();
  }, [value, reduce]);

  return <span ref={ref} className="tabular-nums">{format(value)}</span>;
}
