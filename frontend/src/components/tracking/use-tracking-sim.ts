"use client";
import { useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MOVING } from "@/lib/tracking";
import { TrackedShipment } from "@/lib/types";

const DEMO_SECONDS = 90; // waktu simulasi dari 0% ke 100% pada kecepatan normal

/** Simulasi Demo Tracking. Deterministik: progres awal dari server, maju dengan kecepatan tetap.
 *  Sumber data bisa diganti penyedia tracking nyata cukup dengan mengganti `shipments` + `progress`. */
export function useTrackingSim(shipments: TrackedShipment[]) {
  const reduce = useReducedMotion();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState<Record<number, number>>({});
  const [tabActive, setTabActive] = useState(true);
  const sig = useRef<Record<number, string>>({});
  const list = useRef(shipments);
  list.current = shipments;

  useEffect(() => {
    const update = () => setTabActive(document.visibilityState === "visible");
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  useEffect(() => { // gabungkan data server tanpa mereset simulasi yang sedang berjalan
    setProgress((prev) => {
      const next = { ...prev };
      for (const s of shipments) {
        const key = `${s.status}:${s.progress}`;
        if (sig.current[s.id] !== key) { next[s.id] = s.progress; sig.current[s.id] = key; }
      }
      return next;
    });
    setSelectedId((cur) => cur ?? (shipments.find((s) => s.status === "In Transit") ?? shipments[0])?.id ?? null);
  }, [shipments]);

  const started = useRef(false);
  useEffect(() => { // mulai otomatis sekali, kecuali pengguna meminta animasi dikurangi
    if (!started.current && shipments.length && reduce !== null) { started.current = true; setPlaying(!reduce); }
  }, [shipments.length, reduce]);

  useEffect(() => {
    if (!playing || !tabActive || selectedId == null) return;
    let last = performance.now(), raf = 0;
    const tick = (t: number) => {
      const elapsed = t - last;
      if (elapsed >= 100) {
        const dt = Math.min(elapsed / 1000, 0.25);
        last = t;
        setProgress((p) => {
          const it = list.current.find((s) => s.id === selectedId);
          const cur = p[selectedId] ?? 0;
          if (!it || !MOVING.includes(it.status) || cur >= 1) return p;
          const speed = (it.status === "Delayed" ? 0.4 : 1) / DEMO_SECONDS;
          return { ...p, [selectedId]: Math.min(1, cur + dt * speed) };
        });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, selectedId, tabActive]);

  const selected = shipments.find((s) => s.id === selectedId) ?? null;
  const sel = selected ? progress[selected.id] ?? selected.progress : 0;
  const arrived = !!selected && MOVING.includes(selected.status) && sel >= 1;
  useEffect(() => { if (arrived) setPlaying(false); }, [arrived]);

  const reset = useCallback(() => {
    setProgress(Object.fromEntries(list.current.map((s) => [s.id, s.progress])));
  }, []);
  const canMove = !!selected && MOVING.includes(selected.status);
  return useMemo(() => ({
    selected, selectedId, select: setSelectedId, progress, selectedProgress: sel, playing, canMove, arrived,
    toggle: () => { if (arrived) reset(); setPlaying((p) => !p); }, reset,
  }), [selected, selectedId, progress, sel, playing, canMove, arrived, reset]);
}
export type TrackingSim = ReturnType<typeof useTrackingSim>;
