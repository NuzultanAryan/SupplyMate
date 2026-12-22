import { ShipmentStatus } from "./types";

export type Pt = [number, number];
// Rute di koordinat dunia scene (x kanan-bawah, y kiri-bawah). Titik awal = loading dock gudang, titik akhir = Toko Pelanggan.
export const ROUTES: Pt[][] = [
  [[3.8, 3.2], [9.2, 3.2], [9.2, -5.8], [10.5, -5.8]],
  [[3.8, 3.2], [3.8, 5.0], [10.2, 5.0], [10.2, -5.8], [10.5, -5.8]],
  [[3.8, 3.2], [8.2, 3.2], [8.2, -5.8], [10.5, -5.8]],
];

export function walk(route: Pt[], t: number) {
  const segs = route.slice(1).map((b, i) => ({ a: route[i], b, len: Math.hypot(b[0] - route[i][0], b[1] - route[i][1]) }));
  const total = segs.reduce((s, g) => s + g.len, 0);
  let remain = Math.min(Math.max(t, 0), 1) * total;
  const done: Pt[] = [route[0]];
  for (let i = 0; i < segs.length; i++) {
    const g = segs[i];
    if (remain <= g.len || i === segs.length - 1) {
      const f = g.len ? Math.min(remain / g.len, 1) : 0;
      const pos: Pt = [g.a[0] + (g.b[0] - g.a[0]) * f, g.a[1] + (g.b[1] - g.a[1]) * f];
      return {
        pos, dir: [Math.sign(g.b[0] - g.a[0]), Math.sign(g.b[1] - g.a[1])] as Pt,
        done: [...done, pos], rest: [pos, ...segs.slice(i).map((s) => s.b)] as Pt[],
      };
    }
    remain -= g.len;
    done.push(g.b);
  }
  return { pos: route[0], dir: [1, 0] as Pt, done, rest: route };
}

export const STEP_LABELS = ["Order Received", "Order Processing", "Ready to Ship", "Picked Up", "In Transit", "Delivered"];
export type StepState = "completed" | "current" | "upcoming" | "delayed";

export function buildSteps(status: ShipmentStatus): { label: string; state: StepState }[] {
  const cur = { Preparing: 1, Ready: 2, "In Transit": 4, Delayed: 4, Delivered: 5 }[status];
  return STEP_LABELS.map((label, i) => {
    let state: StepState = "upcoming";
    if (status === "Delivered" || i < cur) state = "completed";
    else if (i === cur) state = status === "Delayed" ? "delayed" : "current";
    return { label, state };
  });
}

export const MOVING: ShipmentStatus[] = ["In Transit", "Delayed"];
export const STATUS_STYLE: Record<ShipmentStatus, string> = {
  Preparing: "bg-sky-soft text-brand", Ready: "bg-sky-soft text-brand", "In Transit": "bg-orange-soft text-orange",
  Delayed: "bg-danger-soft text-danger", Delivered: "bg-success-soft text-success",
};
export const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "Belum ada estimasi";
