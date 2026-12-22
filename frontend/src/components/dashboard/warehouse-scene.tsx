"use client";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import dynamic from "next/dynamic";
import { memo, useRef, useState } from "react";
import { MOVING, Pt, ROUTES, walk } from "@/lib/tracking";
import { ShipmentStatus, TrackedShipment } from "@/lib/types";

const Warehouse3D = dynamic(() => import("./warehouse-3d"), {
  ssr: false,
  loading: () => <div className="grid h-full w-full place-items-center bg-[#EEF4FF] text-xs font-medium text-ink-muted">Memuat scene 3D...</div>,
});

gsap.registerPlugin(ScrollTrigger, useGSAP);

// Supply Chain Journey isometrik 3D: Pemasok (kiri) -> Gudang SUPPLYMATE (tengah) -> Toko Pelanggan (kanan)
const S = 17;
const COS30 = Math.cos(Math.PI / 6);
const SIN30 = 0.5;
const OX = 600;
const OY = 240;

const sx = (x: number, y: number) => (x - y) * COS30 * S + OX;
const sy = (x: number, y: number, z = 0) => (x + y) * SIN30 * S - z * S + OY;
const P = (x: number, y: number, z = 0) => `${sx(x, y).toFixed(1)},${sy(x, y, z).toFixed(1)}`;
const pts = (coords: Array<[number, number, number?]>) => coords.map(([x, y, z = 0]) => P(x, y, z)).join(" ");

type Tone = "base" | "navy" | "blue" | "cyan" | "orange" | "slate" | "dock" | "roof";

const TONES: Record<Tone, [string, string, string]> = {
  base: ["#FFFFFF", "#E6EEFC", "#CFDEF8"],
  navy: ["#27397F", "#1E2F6B", "#172554"],
  blue: ["#60A5FA", "#2563EB", "#1D4ED8"],
  cyan: ["#A5F3FC", "#22D3EE", "#06B6D4"],
  orange: ["#FDBA74", "#F97316", "#EA580C"],
  slate: ["#F1F5F9", "#CBD5E1", "#94A3B8"],
  dock: ["#EAF1FF", "#CBD9F5", "#B0C4EC"],
  roof: ["#FFFFFF", "#DBEAFE", "#BFDBFE"],
};

function IsoBox({
  x,
  y,
  z = 0,
  w,
  d,
  h,
  tone = "base",
  stroke,
  strokeWidth = 0.5,
}: {
  x: number;
  y: number;
  z?: number;
  w: number;
  d: number;
  h: number;
  tone?: Tone;
  stroke?: string;
  strokeWidth?: number;
}) {
  const [t, l, r] = TONES[tone];
  const top = pts([
    [x, y, z + h],
    [x + w, y, z + h],
    [x + w, y + d, z + h],
    [x, y + d, z + h],
  ]);
  const left = pts([
    [x, y + d, z + h],
    [x + w, y + d, z + h],
    [x + w, y + d, z],
    [x, y + d, z],
  ]);
  const right = pts([
    [x + w, y, z + h],
    [x + w, y + d, z + h],
    [x + w, y + d, z],
    [x + w, y, z],
  ]);
  return (
    <g stroke={stroke} strokeWidth={stroke ? strokeWidth : undefined} strokeLinejoin="round">
      <polygon points={left} fill={l} />
      <polygon points={right} fill={r} />
      <polygon points={top} fill={t} />
    </g>
  );
}

function Carton({
  x,
  y,
  z = 0,
  size = 0.65,
  h = 0.5,
  tone = "orange",
}: {
  x: number;
  y: number;
  z?: number;
  size?: number;
  h?: number;
  tone?: "blue" | "orange";
}) {
  const tape = pts([
    [x + size * 0.4, y, z + h],
    [x + size * 0.6, y, z + h],
    [x + size * 0.6, y + size, z + h],
    [x + size * 0.4, y + size, z + h],
  ]);
  return (
    <g>
      <IsoBox x={x} y={y} z={z} w={size} d={size} h={h} tone={tone} stroke="#172554" strokeWidth={0.35} />
      <polygon points={tape} fill={tone === "orange" ? "#FFEDD5" : "#DBEAFE"} opacity={0.85} />
    </g>
  );
}

function StationLabel({
  x,
  y,
  z,
  text,
  accent = "#172554",
}: {
  x: number;
  y: number;
  z: number;
  text: string;
  accent?: string;
}) {
  const w = text.length * 6.3 + 18;
  return (
    <g transform={`translate(${sx(x, y)} ${sy(x, y, z)})`} pointerEvents="none">
      <rect x={-w / 2} y={-10} width={w} height={20} rx={10} fill="#FFFFFF" stroke="#E2E8F0" strokeWidth={1} opacity={0.95} />
      <circle cx={-w / 2 + 10} cy={0} r={3} fill={accent} />
      <text x={5} y={3.5} textAnchor="middle" fontSize={9.5} fontWeight={700} letterSpacing="0.04em" fill="#172554">
        {text}
      </text>
    </g>
  );
}

function StorageRack({ x, y }: { x: number; y: number }) {
  const w = 3.1;
  const d = 0.95;
  const levels = [0.22, 1.15, 2.08];
  const posts: Array<[number, number]> = [
    [x, y],
    [x + w, y],
    [x, y + d],
    [x + w, y + d],
  ];
  return (
    <g>
      {[posts[0], posts[1], posts[2]].map(([px, py], idx) => (
        <line key={idx} x1={sx(px, py)} y1={sy(px, py, 0)} x2={sx(px, py)} y2={sy(px, py, 2.85)} stroke="#172554" strokeWidth={2} strokeLinecap="round" />
      ))}
      {levels.map((lz, li) => (
        <g key={li}>
          <IsoBox x={x} y={y} z={lz} w={w} d={d} h={0.1} tone="navy" />
          <Carton x={x + 0.22} y={y + 0.16} z={lz + 0.1} size={0.62} h={0.48} tone={li % 2 === 0 ? "blue" : "orange"} />
          <Carton x={x + 1.2} y={y + 0.16} z={lz + 0.1} size={0.62} h={0.48} tone={li === 1 ? "blue" : "orange"} />
          {li < 2 && <Carton x={x + 2.18} y={y + 0.16} z={lz + 0.1} size={0.62} h={0.48} tone="blue" />}
        </g>
      ))}
      <line x1={sx(posts[3][0], posts[3][1])} y1={sy(posts[3][0], posts[3][1], 0)} x2={sx(posts[3][0], posts[3][1])} y2={sy(posts[3][0], posts[3][1], 2.85)} stroke="#172554" strokeWidth={2} strokeLinecap="round" />
    </g>
  );
}

/** Truk distribusi 3D isometrik yang menghadap sesuai arah perjalanan (dir). */
function DeliveryTruck({ pos, dir, hot, delayed }: { pos: Pt; dir: Pt; hot: boolean; delayed?: boolean }) {
  const alongX = dir[0] !== 0;
  const f = alongX ? (dir[0] >= 0 ? 1 : -1) : dir[1] >= 0 ? 1 : -1;

  // Bangun kotak sejajar arah gerak
  const spanBox = (a0: number, a1: number, latHalf: number, z: number, h: number, tone: Tone, stroke?: string) => {
    const minA = Math.min(a0 * f, a1 * f);
    const maxA = Math.max(a0 * f, a1 * f);
    return alongX ? (
      <IsoBox x={pos[0] + minA} y={pos[1] - latHalf} z={z} w={maxA - minA} d={latHalf * 2} h={h} tone={tone} stroke={stroke} />
    ) : (
      <IsoBox x={pos[0] - latHalf} y={pos[1] + minA} z={z} w={latHalf * 2} d={maxA - minA} h={h} tone={tone} stroke={stroke} />
    );
  };

  // Koordinat roda di sisi yang menghadap kamera (+y jika alongX, +x jika alongY)
  const wheels = [-0.95, 0.25, 1.0].map((a) =>
    alongX ? [pos[0] + a * f, pos[1] + 0.62] : [pos[0] + 0.62, pos[1] + a * f],
  );

  // Kaca depan kabin & aksen sisi kargo
  const cabFrontA = pos[0] + (alongX ? 1.42 * f : 0);
  const cabFrontY = pos[1] + (alongX ? 0 : 1.42 * f);
  const windshield = alongX
    ? pts([
        [cabFrontA, pos[1] - 0.38, 0.78],
        [cabFrontA, pos[1] + 0.38, 0.78],
        [cabFrontA, pos[1] + 0.38, 1.18],
        [cabFrontA, pos[1] - 0.38, 1.18],
      ])
    : pts([
        [pos[0] - 0.38, cabFrontY, 0.78],
        [pos[0] + 0.38, cabFrontY, 0.78],
        [pos[0] + 0.38, cabFrontY, 1.18],
        [pos[0] - 0.38, cabFrontY, 1.18],
      ]);

  const stripe = alongX
    ? pts([
        [pos[0] + Math.min(-1.35 * f, 0.3 * f), pos[1] + 0.6, 0.68],
        [pos[0] + Math.max(-1.35 * f, 0.3 * f), pos[1] + 0.6, 0.68],
        [pos[0] + Math.max(-1.35 * f, 0.3 * f), pos[1] + 0.6, 0.92],
        [pos[0] + Math.min(-1.35 * f, 0.3 * f), pos[1] + 0.6, 0.92],
      ])
    : pts([
        [pos[0] + 0.6, pos[1] + Math.min(-1.35 * f, 0.3 * f), 0.68],
        [pos[0] + 0.6, pos[1] + Math.max(-1.35 * f, 0.3 * f), 0.68],
        [pos[0] + 0.6, pos[1] + Math.max(-1.35 * f, 0.3 * f), 0.92],
        [pos[0] + 0.6, pos[1] + Math.min(-1.35 * f, 0.3 * f), 0.92],
      ]);

  // Paket terlihat di bagian belakang atas kargo (aksen muatan)
  const cargoTop = alongX
    ? { x: pos[0] - 0.55 * f - 0.25, y: pos[1] - 0.25 }
    : { x: pos[0] - 0.25, y: pos[1] - 0.55 * f - 0.25 };

  return (
    <g opacity={hot ? 1 : 0.78}>
      {/* Bayangan truk */}
      <ellipse cx={sx(pos[0], pos[1])} cy={sy(pos[0], pos[1], -0.05)} rx={26} ry={13} fill="#172554" opacity={hot ? 0.18 : 0.1} />

      {/* Sasis */}
      {spanBox(-1.45, 1.38, 0.52, 0.18, 0.18, "navy")}
      {/* Ruang kargo */}
      {spanBox(-1.5, 0.42, 0.6, 0.36, 1.18, hot ? "base" : "slate", hot ? "#1D4ED8" : "#94A3B8")}
      {/* Garis livery biru & oranye */}
      <polygon points={stripe} fill={hot ? "#2563EB" : "#64748B"} />
      {hot && <Carton x={cargoTop.x} y={cargoTop.y} z={1.54} size={0.5} h={0.34} tone="orange" />}

      {/* Kabin pengemudi */}
      {spanBox(0.48, 1.42, 0.54, 0.36, 0.94, hot ? "blue" : "navy", "#172554")}
      {/* Kaca depan */}
      <polygon points={windshield} fill="#A5F3FC" stroke="#172554" strokeWidth={0.4} />

      {/* Roda */}
      {wheels.map(([wx, wy], i) => (
        <g key={i}>
          <ellipse cx={sx(wx, wy)} cy={sy(wx, wy, 0.22)} rx={4.4} ry={5.5} fill="#172554" />
          <ellipse cx={sx(wx, wy)} cy={sy(wx, wy, 0.22)} rx={1.8} ry={2.3} fill="#CBD5E1" />
        </g>
      ))}

      {/* Penanda keterlambatan jika Delayed */}
      {delayed && (
        <g transform={`translate(${sx(pos[0], pos[1])} ${sy(pos[0], pos[1], 2.55)})`}>
          <circle r={12} fill="#DC2626" opacity={0.22} className="pulse-ring" />
          <circle r={9} fill="#F97316" stroke="#FFFFFF" strokeWidth={1.8} />
          <text y={3.5} textAnchor="middle" fontSize={11} fontWeight={800} fill="#FFFFFF">
            !
          </text>
        </g>
      )}
    </g>
  );
}

const StaticEnvironment = memo(function StaticEnvironment() {
  // Jalur masuk cyan dari Pemasok -> Receiving Dock gudang
  const inboundPts = pts([
    [-7.1, 7.6, 0.06],
    [-5.3, 7.6, 0.06],
    [-5.3, 2.3, 0.06],
    [-3.7, 2.3, 0.06],
  ]);
  const [ax, ay] = [sx(-3.7, 2.3), sy(-3.7, 2.3, 0.06)];

  return (
    <g>
      <defs>
        <linearGradient id="ws-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#F5F8FF" />
        </linearGradient>
        <linearGradient id="ws-roof" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
      </defs>

      {/* Latar lembut */}
      <rect width="1200" height="520" fill="url(#ws-bg)" />

      {/* Pelat dasar kompleks gudang (tengah) */}
      <polygon
        points={pts([
          [-4.8, -5.2, 0],
          [7.8, -5.2, 0],
          [7.8, 5.6, 0],
          [-4.8, 5.6, 0],
        ])}
        fill="#DCE8FF"
        stroke="#BFDBFE"
        strokeWidth={1.2}
      />

      {/* Lajur jalan distribusi keluar gudang (oranye muda/abu jalan) */}
      <polygon
        points={pts([
          [3.2, 2.2, 0.02],
          [11.2, 2.2, 0.02],
          [11.2, 5.6, 0.02],
          [3.2, 5.6, 0.02],
        ])}
        fill="#E2E8F0"
      />
      <polygon
        points={pts([
          [7.8, -6.5, 0.02],
          [11.2, -6.5, 0.02],
          [11.2, 5.6, 0.02],
          [7.8, 5.6, 0.02],
        ])}
        fill="#E2E8F0"
      />

      {/* Jalur Pemasok -> Gudang (cyan dengan panah arah masuk) */}
      <g data-journey-route="inbound">
        <polyline points={inboundPts} fill="none" stroke="#06B6D4" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className="route-flow" />
        <polygon points={`${ax},${ay} ${ax - 10},${ay - 6} ${ax - 8},${ay + 5}`} fill="#06B6D4" />
      </g>

      {/* A. PEMASOK (sebelah kiri) */}
      <g data-journey-stage="supplier">
        <IsoBox x={-10.6} y={6.6} z={0} w={3.4} d={3.4} h={0.18} tone="dock" stroke="#93C5FD" />
        <IsoBox x={-10.2} y={7.0} z={0.18} w={2.4} d={2.2} h={1.35} tone="base" stroke="#CBD5E1" />
        <IsoBox x={-10.3} y={6.9} z={1.53} w={2.6} d={2.4} h={0.28} tone="cyan" />
        <Carton x={-9.9} y={7.4} z={1.81} size={0.75} h={0.55} tone="blue" />
        <Carton x={-8.95} y={7.4} z={1.81} size={0.75} h={0.55} tone="orange" />
        <Carton x={-8.2} y={8.7} z={0.18} size={0.65} h={0.5} tone="orange" />
        <StationLabel x={-9.0} y={8.2} z={3.05} text="PEMASOK" accent="#06B6D4" />
      </g>

      {/* B. GUDANG SUPPLYMATE (tengah) */}
      <g data-journey-stage="warehouse">
        {/* Bayangan & bangunan utama */}
        <IsoBox x={-3.6} y={-4.4} z={0} w={5.8} d={5.0} h={3.3} tone="base" stroke="#CBD5E1" strokeWidth={0.7} />
        <IsoBox x={-3.75} y={-4.55} z={3.3} w={6.1} d={5.3} h={0.34} tone="navy" />
        <polygon
          points={pts([
            [-3.4, -4.2, 3.65],
            [2.0, -4.2, 3.65],
            [2.0, 0.4, 3.65],
            [-3.4, 0.4, 3.65],
          ])}
          fill="url(#ws-roof)"
        />
        <IsoBox x={-2.5} y={-3.3} z={3.65} w={3.6} d={2.6} h={0.38} tone="roof" stroke="#2563EB" />
        {/* Pintu dok penerimaan */}
        <polygon
          points={pts([
            [-2.9, 0.6, 0.55],
            [-1.3, 0.6, 0.55],
            [-1.3, 0.6, 2.35],
            [-2.9, 0.6, 2.35],
          ])}
          fill="#172554"
        />
        <polygon
          points={pts([
            [-0.8, 0.6, 0.55],
            [0.8, 0.6, 0.55],
            [0.8, 0.6, 2.35],
            [-0.8, 0.6, 2.35],
          ])}
          fill="#1E2F6B"
        />
        <IsoBox x={-3.1} y={0.6} z={2.5} w={4.1} d={0.45} h={0.14} tone="blue" />
        <StationLabel x={-0.7} y={-2.0} z={4.55} text="GUDANG" accent="#2563EB" />
      </g>

      {/* Rak Penyimpanan (terpisah di kanan gudang) */}
      <g>
        <IsoBox x={3.2} y={-4.4} z={0} w={4.0} d={4.2} h={0.16} tone="dock" stroke="#93C5FD" />
        <StorageRack x={3.6} y={-3.9} />
        <StorageRack x={3.6} y={-1.9} />
      </g>

      {/* Area Penerimaan (kiri depan) */}
      <g>
        <IsoBox x={-3.7} y={1.15} z={0} w={3.4} d={2.25} h={0.45} tone="dock" stroke="#93C5FD" />
        <IsoBox x={-3.2} y={1.65} z={0.45} w={1.55} d={1.15} h={0.12} tone="slate" />
        <Carton x={-3.05} y={1.8} z={0.57} size={0.6} h={0.48} tone="blue" />
        <Carton x={-2.3} y={1.8} z={0.57} size={0.58} h={0.45} tone="orange" />
      </g>

      {/* Area Packing & Loading Dock (depan tengah) */}
      <g>
        <IsoBox x={0.4} y={1.35} z={0} w={3.1} d={2.25} h={0.18} tone="dock" stroke="#93C5FD" />
        <IsoBox x={0.75} y={1.65} z={0.18} w={1.45} d={0.85} h={0.58} tone="navy" />
        <IsoBox x={0.7} y={1.6} z={0.76} w={1.55} d={0.95} h={0.1} tone="cyan" />
        <Carton x={1.0} y={1.76} z={0.86} size={0.55} h={0.42} tone="orange" />
        <Carton x={2.6} y={1.75} z={0.18} size={0.62} h={0.48} tone="blue" />
      </g>

      {/* C. TOKO PELANGGAN (sebelah kanan) */}
      <g data-journey-stage="customer">
        <IsoBox x={9.9} y={-8.8} z={0} w={3.0} d={3.0} h={0.18} tone="dock" stroke="#93C5FD" />
        <IsoBox x={10.3} y={-8.4} z={0.18} w={2.2} d={2.2} h={1.8} tone="base" stroke="#CBD5E1" />
        {/* Kanopi toko & atap */}
        <IsoBox x={10.2} y={-8.5} z={1.98} w={2.4} d={2.4} h={0.28} tone="navy" />
        <IsoBox x={10.3} y={-6.2} z={1.28} w={2.2} d={0.45} h={0.14} tone="orange" />
        {/* Etalase kaca & pintu toko */}
        <polygon
          points={pts([
            [10.5, -6.2, 0.25],
            [11.4, -6.2, 0.25],
            [11.4, -6.2, 1.15],
            [10.5, -6.2, 1.15],
          ])}
          fill="#A5F3FC"
          stroke="#172554"
          strokeWidth={0.4}
        />
        <polygon
          points={pts([
            [11.65, -6.2, 0.18],
            [12.25, -6.2, 0.18],
            [12.25, -6.2, 1.15],
            [11.65, -6.2, 1.15],
          ])}
          fill="#2563EB"
        />
        <StationLabel x={11.4} y={-7.3} z={2.9} text="TOKO PELANGGAN" accent="#F97316" />
      </g>
    </g>
  );
});

export function WarehouseScene({
  shipments,
  progress,
  selectedId,
}: {
  shipments: TrackedShipment[];
  progress: Record<number, number>;
  selectedId: number | null;
}) {
  const [use3D, setUse3D] = useState(true);
  return (
    <div className="relative h-full w-full">
      {use3D ? (
        <Warehouse3D shipments={shipments} progress={progress} selectedId={selectedId} />
      ) : (
        <WarehouseScene2D shipments={shipments} progress={progress} selectedId={selectedId} />
      )}
      <button
        type="button"
        onClick={() => setUse3D((v) => !v)}
        className="absolute right-3 top-3 z-10 rounded-full border border-white/80 bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-navy shadow-sm backdrop-blur-sm transition hover:bg-white"
        title={use3D ? "Beralih ke tampilan isometrik 2D" : "Beralih ke tampilan 3D interaktif"}
      >
        {use3D ? "Mode 3D" : "Mode 2D"}
      </button>
    </div>
  );
}

function WarehouseScene2D({
  shipments,
  progress,
  selectedId,
}: {
  shipments: TrackedShipment[];
  progress: Record<number, number>;
  selectedId: number | null;
}) {
  const svgRef = useRef<SVGSVGElement>(null);

  useGSAP(
    () => {
      if (typeof window === "undefined") return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: svgRef.current,
          start: "top 88%",
          once: true,
        },
      });
      tl.from("[data-journey-stage]", {
        opacity: 0,
        y: 12,
        duration: 0.5,
        stagger: 0.12,
        ease: "power2.out",
        clearProps: "transform,opacity",
      }).from(
        "[data-journey-route]",
        {
          opacity: 0,
          duration: 0.45,
          stagger: 0.15,
          ease: "power1.out",
          clearProps: "opacity",
        },
        "-=0.25",
      );
    },
    { scope: svgRef },
  );

  const sel = shipments.find((s) => s.id === selectedId);
  const route = sel ? ROUTES[sel.route_key] ?? ROUTES[0] : null;
  const rawT = sel ? progress[sel.id] ?? sel.progress : 0;
  const effectiveStatus: ShipmentStatus | null = sel
    ? rawT >= 1 && MOVING.includes(sel.status)
      ? "Delivered"
      : sel.status
    : null;

  const isPreparing = effectiveStatus === "Preparing";
  const isReady = effectiveStatus === "Ready";
  const isDelayed = effectiveStatus === "Delayed";
  const isDelivered = effectiveStatus === "Delivered";

  // Posisi truk mengikuti status & progres
  const truckT = isDelivered ? 1 : isPreparing || isReady ? 0 : rawT;
  const w = route ? walk(route, truckT) : null;
  const line = (ptsArr: Pt[]) => ptsArr.map((p) => P(p[0], p[1], 0.05)).join(" ");
  const otherMoving = shipments.filter((s) => s.id !== selectedId && MOVING.includes(s.status));

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 1200 520"
      className="h-full w-full"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="Visualisasi perjalanan rantai pasok dari pemasok, gudang SUPPLYMATE, hingga toko pelanggan"
    >
      <StaticEnvironment />

      {/* Jalur distribusi latar (semua rute keluar) */}
      <g data-journey-route="outbound-bg">
        {ROUTES.map((r, i) => (
          <polyline key={i} points={line(r)} fill="none" stroke="#CBD5E1" strokeWidth={2} strokeDasharray="4 6" strokeLinecap="round" />
        ))}
      </g>

      {/* Jalur aktif untuk pengiriman yang dipilih (oranye ke Toko Pelanggan) */}
      {w && route && (
        <g data-journey-route="outbound-active">
          <polyline points={line(w.rest)} fill="none" stroke="#F97316" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" className="route-flow" />
          {w.done.length > 1 && (
            <polyline points={line(w.done)} fill="none" stroke="#2563EB" strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round" />
          )}

          {/* Titik loading dock */}
          <circle cx={sx(route[0][0], route[0][1])} cy={sy(route[0][0], route[0][1], 0.05)} r={5.5} fill="#172554" stroke="#FFFFFF" strokeWidth={2} />

          {/* Titik tujuan Toko Pelanggan + indikator barang diterima saat Delivered */}
          {(() => {
            const end = route[route.length - 1];
            const ex = sx(end[0], end[1]);
            const ey = sy(end[0], end[1], 0.05);
            return (
              <g>
                <circle cx={ex} cy={ey} r={10} fill={isDelivered ? "#16A34A" : "#F97316"} opacity={0.25} className="pulse-ring" />
                <circle cx={ex} cy={ey} r={6} fill={isDelivered ? "#16A34A" : "#F97316"} stroke="#FFFFFF" strokeWidth={2} />
              </g>
            );
          })()}
        </g>
      )}

      {/* Indikator Preparing di area packing gudang */}
      {isPreparing && (
        <g transform={`translate(${sx(1.6, 2.2)} ${sy(1.6, 2.2, 1.55)})`}>
          <circle r={16} fill="#06B6D4" opacity={0.25} className="pulse-ring" />
          <rect x={-46} y={-11} width={92} height={22} rx={11} fill="#06B6D4" stroke="#FFFFFF" strokeWidth={1.5} />
          <text y={3.5} textAnchor="middle" fontSize={9.5} fontWeight={700} fill="#FFFFFF">
            Menyiapkan
          </text>
        </g>
      )}

      {/* Indikator Ready di loading dock */}
      {isReady && route && (
        <g transform={`translate(${sx(route[0][0], route[0][1])} ${sy(route[0][0], route[0][1], 2.25)})`}>
          <rect x={-36} y={-11} width={72} height={22} rx={11} fill="#2563EB" stroke="#FFFFFF" strokeWidth={1.5} />
          <text y={3.5} textAnchor="middle" fontSize={9.5} fontWeight={700} fill="#FFFFFF">
            Siap Kirim
          </text>
        </g>
      )}

      {/* Truk pengiriman lain yang sedang bergerak (latar) */}
      {otherMoving.map((s) => {
        const r = ROUTES[s.route_key] ?? ROUTES[0];
        const k = walk(r, progress[s.id] ?? s.progress);
        return <DeliveryTruck key={s.id} pos={k.pos} dir={k.dir} hot={false} />;
      })}

      {/* Truk utama (fokus animasi) */}
      {w && sel && !isPreparing && (
        <g>
          {!isDelivered && (
            <circle
              cx={sx(w.pos[0], w.pos[1])}
              cy={sy(w.pos[0], w.pos[1], 0.4)}
              r={14}
              fill={isDelayed ? "#F97316" : "#2563EB"}
              opacity={0.28}
              className="pulse-ring"
            />
          )}
          <DeliveryTruck pos={w.pos} dir={w.dir} hot delayed={isDelayed} />
        </g>
      )}

      {/* Indikator barang diterima pada Toko Pelanggan saat Delivered */}
      {isDelivered && (
        <g transform={`translate(${sx(11.4, -7.3)} ${sy(11.4, -7.3, 3.85)})`}>
          <rect x={-46} y={-11} width={92} height={22} rx={11} fill="#16A34A" stroke="#FFFFFF" strokeWidth={1.5} />
          <text y={3.5} textAnchor="middle" fontSize={9.5} fontWeight={700} fill="#FFFFFF">
            ✓ Diterima
          </text>
        </g>
      )}
    </svg>
  );
}
