"use client";
import { memo } from "react";
import { MOVING, Pt, ROUTES, walk } from "@/lib/tracking";
import { TrackedShipment } from "@/lib/types";

// Scene isometrik orisinal: gudang, rak, packing, dock, jalan, rute. Semua dibuat dari kubus SVG.
const S = 20, C = Math.cos(Math.PI / 6), SN = 0.5, OX = 531, OY = 60;
const sx = (x: number, y: number) => (x - y) * C * S + OX;
const sy = (x: number, y: number, z: number) => (x + y) * SN * S - z * S + OY;
const P = (x: number, y: number, z = 0) => `${sx(x, y).toFixed(1)},${sy(x, y, z).toFixed(1)}`;

const TONES = {
  base: ["#F1F5FE", "#D5E0F5", "#BFCEEC"], blue: ["#86A8F2", "#4373DD", "#3059B8"],
  orange: ["#FCC98F", "#F59E42", "#D9822B"], navy: ["#5B6B9A", "#34426E", "#273259"], roof: ["#FFFFFF", "#E2EAF9", "#CCD9F1"],
};
type Tone = keyof typeof TONES;
type Box = { x: number; y: number; z?: number; w: number; d: number; h: number; tone?: Tone };

function Cube({ x, y, z = 0, w, d, h, tone = "base" }: Box) {
  const [t, l, r] = TONES[tone];
  const top = [P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h)].join(" ");
  const left = [P(x, y + d, z + h), P(x + w, y + d, z + h), P(x + w, y + d, z), P(x, y + d, z)].join(" ");
  const right = [P(x + w, y, z + h), P(x + w, y + d, z + h), P(x + w, y + d, z), P(x + w, y, z)].join(" ");
  return <g><polygon points={left} fill={l} /><polygon points={right} fill={r} /><polygon points={top} fill={t} /></g>;
}
const Flat = ({ x, y, w, d, fill, z = 0.02 }: { x: number; y: number; w: number; d: number; fill: string; z?: number }) =>
  <polygon points={[P(x, y, z), P(x + w, y, z), P(x + w, y + d, z), P(x, y + d, z)].join(" ")} fill={fill} />;

function Label({ x, y, z, text }: { x: number; y: number; z: number; text: string }) {
  const w = text.length * 6.4 + 16;
  return (
    <g transform={`translate(${sx(x, y)} ${sy(x, y, z)})`} pointerEvents="none">
      <rect x={-w / 2} y={-11} width={w} height={20} rx={10} fill="#fff" opacity={0.92} />
      <text textAnchor="middle" y={3.5} fontSize={10.5} fontWeight={600} fill="#172554">{text}</text>
    </g>
  );
}

const BOXES: Box[] = (() => {
  const b: Box[] = [
    { x: 3, y: 2, w: 8, d: 5.5, h: 3 }, { x: 3.3, y: 2.3, z: 3, w: 7.4, d: 4.9, h: 0.25, tone: "roof" },
    { x: 12.5, y: 6.8, w: 3.6, d: 1.6, h: 0.9, tone: "blue" },
    { x: 0.5, y: 11, w: 3.5, d: 3.5, h: 0.4 },
    { x: 21.4, y: 13.6, w: 1.8, d: 1.8, h: 1.5 }, { x: 21.4, y: 0.6, w: 1.8, d: 1.8, h: 1.5 }, { x: 8.4, y: 14.4, w: 1.8, d: 1.8, h: 1.5 },
    { x: 15.5, y: 11.2, w: 2.2, d: 2.2, h: 1.1 }, { x: 11, y: 11.4, w: 2.4, d: 2, h: 1.3 },
  ];
  for (let k = 0; k < 3; k++) { // rak penyimpanan + peti di atasnya
    b.push({ x: 12.5, y: 1.2 + k * 1.8, w: 5.6, d: 1, h: 1.1 });
    for (let i = 0; i < 4; i++) b.push({ x: 12.9 + i * 1.3, y: 1.35 + k * 1.8, z: 1.1, w: 0.9, d: 0.7, h: 0.6, tone: (i + k) % 3 === 0 ? "orange" : "blue" });
  }
  for (let i = 0; i < 4; i++) b.push({ x: 3.7 + i * 1.8, y: 7.5, w: 1.1, d: 0.25, h: 1.7, tone: "navy" }); // pintu dock
  for (let i = 0; i < 3; i++) b.push({ x: 1 + i * 1.1, y: 11.6 + (i % 2) * 1.2, z: 0.4, w: 0.9, d: 0.9, h: 0.8, tone: "orange" });
  b.push({ x: 12.9, y: 7, z: 0.9, w: 0.9, d: 0.8, h: 0.6, tone: "orange" }, { x: 14.2, y: 7, z: 0.9, w: 0.9, d: 0.8, h: 0.6, tone: "orange" });
  return b.sort((a, c) => (a.x + a.w / 2 + a.y + a.d / 2 + (a.z ?? 0)) - (c.x + c.w / 2 + c.y + c.d / 2 + (c.z ?? 0)));
})();

const StaticLayer = memo(function StaticLayer() {
  const ground = [P(0, 0), P(24, 0), P(24, 16), P(0, 16)].join(" ");
  const sideL = [P(0, 16), P(24, 16), P(24, 16, -0.6), P(0, 16, -0.6)].join(" ");
  const sideR = [P(24, 0), P(24, 16), P(24, 16, -0.6), P(24, 0, -0.6)].join(" ");
  return (
    <g>
      <polygon points={sideL} fill="#C4D2EE" /><polygon points={sideR} fill="#AFC0E4" />
      <polygon points={ground} fill="#E8EFFC" stroke="#D3DFF5" strokeWidth={1} />
      <Flat x={0} y={9} w={24} d={1.4} fill="#CBD6EC" /><Flat x={19.4} y={0} w={1.4} d={16} fill="#CBD6EC" />
      <Flat x={6.4} y={9} w={1.4} d={7} fill="#CBD6EC" />
      {BOXES.map((b, i) => <Cube key={i} {...b} />)}
      <Label x={7} y={4.8} z={3.4} text="Gudang Utama" /><Label x={15.3} y={3.8} z={2} text="Rak Penyimpanan" />
      <Label x={14.3} y={7.6} z={1.7} text="Packing" /><Label x={2.2} y={12.7} z={1.6} text="Penerimaan" />
      <Label x={7.4} y={8.1} z={1.9} text="Loading Dock" />
    </g>
  );
});

function Truck({ pos, dir, hot }: { pos: Pt; dir: Pt; hot: boolean }) {
  const alongX = dir[0] !== 0;
  const f = alongX ? dir[0] : dir[1];
  const at = (along: number, len: number, h: number, tone: Tone): Box => {
    const c = alongX ? [pos[0] + along * f, pos[1]] : [pos[0], pos[1] + along * f];
    return alongX ? { x: c[0] - len / 2, y: c[1] - 0.45, w: len, d: 0.9, h, tone } : { x: c[0] - 0.45, y: c[1] - len / 2, w: 0.9, d: len, h, tone };
  };
  const tone: Tone = hot ? "blue" : "base";
  return <g><Cube {...at(-0.3, 1.5, 0.95, tone)} /><Cube {...at(0.7, 0.55, 0.65, hot ? "orange" : "navy")} /></g>;
}

export function WarehouseScene({ shipments, progress, selectedId }: { shipments: TrackedShipment[]; progress: Record<number, number>; selectedId: number | null }) {
  const sel = shipments.find((s) => s.id === selectedId);
  const route = sel ? ROUTES[sel.route_key] : null;
  const t = sel ? progress[sel.id] ?? sel.progress : 0;
  const w = route ? walk(route, t) : null;
  const line = (pts: Pt[]) => pts.map((p) => P(p[0], p[1], 0.05)).join(" ");
  const trucks = shipments.filter((s) => s.id !== selectedId && MOVING.includes(s.status));
  return (
    <svg viewBox="0 0 1200 520" className="h-full w-full" preserveAspectRatio="xMidYMid slice" role="img"
      aria-label="Ilustrasi isometrik gudang, jalur distribusi, dan posisi pengiriman (simulasi)">
      <StaticLayer />
      {ROUTES.map((r, i) => <polyline key={i} points={line(r)} fill="none" stroke="#9FB4DC" strokeWidth={2} strokeDasharray="3 6" strokeLinecap="round" />)}
      {ROUTES.map((r, i) => { const e = r[r.length - 1]; return <circle key={i} cx={sx(e[0], e[1])} cy={sy(e[0], e[1], 0.05)} r={5} fill="#fff" stroke="#9FB4DC" strokeWidth={2} />; })}
      {w && (
        <g>
          <polyline points={line(w.rest)} fill="none" stroke="#F97316" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" className="route-flow" />
          <polyline points={line(w.done)} fill="none" stroke="#2563EB" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
          {(() => { const e = route![route!.length - 1]; return (
            <g><circle cx={sx(e[0], e[1])} cy={sy(e[0], e[1], 0.05)} r={9} fill="#F97316" opacity={0.25} className="pulse-ring" />
              <circle cx={sx(e[0], e[1])} cy={sy(e[0], e[1], 0.05)} r={6} fill="#F97316" stroke="#fff" strokeWidth={2} /></g>); })()}
        </g>
      )}
      <circle cx={sx(7.1, 9.7)} cy={sy(7.1, 9.7, 0.05)} r={6} fill="#172554" stroke="#fff" strokeWidth={2} />
      {trucks.map((s) => { const k = walk(ROUTES[s.route_key], progress[s.id] ?? s.progress); return <Truck key={s.id} pos={k.pos} dir={k.dir} hot={false} />; })}
      {w && sel && (
        <g>
          <circle cx={sx(w.pos[0], w.pos[1])} cy={sy(w.pos[0], w.pos[1], 0.6)} r={10} fill="#2563EB" opacity={0.35} className="pulse-ring" />
          <Truck pos={w.pos} dir={w.dir} hot />
        </g>
      )}
    </svg>
  );
}
