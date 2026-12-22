// Ilustrasi kompleks gudang & distribusi bergaya isometrik 3D (SVG orisinal SUPPLYMATE)

type Tone = "base" | "navy" | "blue" | "cyan" | "orange" | "slate" | "dock";

const TONES: Record<Tone, [string, string, string]> = {
  // [top, left (+y face), right (+x face)]
  base: ["#FFFFFF", "#E6EEFC", "#CFDEF8"],
  navy: ["#27397F", "#1E2F6B", "#172554"],
  blue: ["#60A5FA", "#2563EB", "#1D4ED8"],
  cyan: ["#A5F3FC", "#22D3EE", "#06B6D4"],
  orange: ["#FDBA74", "#F97316", "#EA580C"],
  slate: ["#F1F5F9", "#CBD5E1", "#94A3B8"],
  dock: ["#EAF1FF", "#CBD9F5", "#B0C4EC"],
};

const COS30 = Math.cos(Math.PI / 6);
const SIN30 = 0.5;
const SCALE = 15;
const OX = 420;
const OY = 198;

function iso(x: number, y: number, z = 0): [number, number] {
  return [
    +(OX + (x - y) * COS30 * SCALE).toFixed(1),
    +(OY + (x + y) * SIN30 * SCALE - z * SCALE).toFixed(1),
  ];
}

function pts(coords: Array<[number, number, number?]>): string {
  return coords.map(([x, y, z = 0]) => iso(x, y, z).join(",")).join(" ");
}

function IsoBox({
  x,
  y,
  z = 0,
  w,
  d,
  h,
  tone = "base",
  stroke,
  strokeWidth = 0.6,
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
  const [topFill, leftFill, rightFill] = TONES[tone];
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
      <polygon points={left} fill={leftFill} />
      <polygon points={right} fill={rightFill} />
      <polygon points={top} fill={topFill} />
    </g>
  );
}

function Carton({
  x,
  y,
  z = 0,
  size = 0.72,
  h = 0.56,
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
  const tapeColor = tone === "orange" ? "#FFEDD5" : "#DBEAFE";
  return (
    <g>
      <IsoBox x={x} y={y} z={z} w={size} d={size} h={h} tone={tone} stroke="#172554" strokeWidth={0.35} />
      <polygon points={tape} fill={tapeColor} opacity={0.85} />
    </g>
  );
}

function StorageRack({ x, y }: { x: number; y: number }) {
  const w = 3.8;
  const d = 1.15;
  const levels = [0.25, 1.3, 2.35];
  const posts: Array<[number, number]> = [
    [x, y],
    [x + w, y],
    [x, y + d],
    [x + w, y + d],
  ];

  return (
    <g>
      {/* Tiang belakang */}
      {[posts[0], posts[1], posts[2]].map(([px, py], idx) => {
        const [bx, by] = iso(px, py, 0);
        const [tx, ty] = iso(px, py, 3.25);
        return <line key={idx} x1={bx} y1={by} x2={tx} y2={ty} stroke="#172554" strokeWidth={2.1} strokeLinecap="round" />;
      })}

      {/* Rak bertingkat + kardus tersusun terpisah */}
      {levels.map((lz, li) => (
        <g key={li}>
          <IsoBox x={x} y={y} z={lz} w={w} d={d} h={0.12} tone="navy" />
          <Carton x={x + 0.25} y={y + 0.18} z={lz + 0.12} size={0.78} h={0.56} tone={li % 2 === 0 ? "blue" : "orange"} />
          <Carton x={x + 1.45} y={y + 0.18} z={lz + 0.12} size={0.78} h={0.56} tone={li === 1 ? "blue" : "orange"} />
          {li < 2 && <Carton x={x + 2.65} y={y + 0.18} z={lz + 0.12} size={0.78} h={0.56} tone="blue" />}
        </g>
      ))}

      {/* Tiang depan */}
      {(() => {
        const [bx, by] = iso(posts[3][0], posts[3][1], 0);
        const [tx, ty] = iso(posts[3][0], posts[3][1], 3.25);
        return <line x1={bx} y1={by} x2={tx} y2={ty} stroke="#172554" strokeWidth={2.1} strokeLinecap="round" />;
      })()}
    </g>
  );
}

function DeliveryTruck({ x, y }: { x: number; y: number }) {
  const wheelCoords: Array<[number, number]> = [
    [x + 0.6, y + 1.42],
    [x + 2.25, y + 1.42],
    [x + 3.25, y + 1.42],
  ];

  return (
    <g>
      {/* Bayangan truk */}
      <polygon
        points={pts([
          [x - 0.15, y - 0.1, 0.01],
          [x + 3.9, y - 0.1, 0.01],
          [x + 3.9, y + 1.65, 0.01],
          [x - 0.15, y + 1.65, 0.01],
        ])}
        fill="#172554"
        opacity={0.14}
      />

      {/* Sasis */}
      <IsoBox x={x + 0.1} y={y + 0.12} z={0.22} w={3.55} d={1.25} h={0.22} tone="navy" />

      {/* Boks kargo */}
      <IsoBox x={x} y={y} z={0.44} w={2.45} d={1.45} h={1.52} tone="base" stroke="#1E40AF" strokeWidth={0.5} />
      <polygon
        points={pts([
          [x + 0.15, y + 1.45, 0.85],
          [x + 2.3, y + 1.45, 0.85],
          [x + 2.3, y + 1.45, 1.14],
          [x + 0.15, y + 1.45, 1.14],
        ])}
        fill="#2563EB"
      />
      <polygon
        points={pts([
          [x + 0.15, y + 1.45, 0.7],
          [x + 1.75, y + 1.45, 0.7],
          [x + 1.75, y + 1.45, 0.82],
          [x + 0.15, y + 1.45, 0.82],
        ])}
        fill="#F97316"
      />

      {/* Kabin depan */}
      <IsoBox x={x + 2.5} y={y + 0.08} z={0.44} w={1.15} d={1.3} h={1.16} tone="blue" stroke="#172554" strokeWidth={0.45} />
      <polygon
        points={pts([
          [x + 3.65, y + 0.18, 0.94],
          [x + 3.65, y + 1.28, 0.94],
          [x + 3.65, y + 1.28, 1.46],
          [x + 3.65, y + 0.18, 1.46],
        ])}
        fill="#A5F3FC"
        stroke="#172554"
        strokeWidth={0.4}
      />
      <polygon
        points={pts([
          [x + 2.75, y + 1.38, 1.0],
          [x + 3.45, y + 1.38, 1.0],
          [x + 3.45, y + 1.38, 1.44],
          [x + 2.75, y + 1.38, 1.44],
        ])}
        fill="#BAE6FD"
      />
      <polygon
        points={pts([
          [x + 3.65, y + 0.2, 0.54],
          [x + 3.65, y + 0.42, 0.54],
          [x + 3.65, y + 0.42, 0.7],
          [x + 3.65, y + 0.2, 0.7],
        ])}
        fill="#FDBA74"
      />
      <polygon
        points={pts([
          [x + 3.65, y + 1.05, 0.54],
          [x + 3.65, y + 1.27, 0.54],
          [x + 3.65, y + 1.27, 0.7],
          [x + 3.65, y + 1.05, 0.7],
        ])}
        fill="#FDBA74"
      />

      {/* Roda */}
      {wheelCoords.map(([wx, wy], i) => {
        const [cx, cy] = iso(wx, wy, 0.24);
        return (
          <g key={i}>
            <ellipse cx={cx} cy={cy} rx={4.8} ry={6} fill="#172554" />
            <ellipse cx={cx} cy={cy} rx={2.1} ry={2.6} fill="#CBD5E1" />
          </g>
        );
      })}
    </g>
  );
}

function OuterNode({
  x,
  y,
  accent,
  label,
}: {
  x: number;
  y: number;
  accent: "cyan" | "orange";
  label: string;
}) {
  const [cx, cy] = iso(x + 1.05, y + 1.05, 0.02);
  const [lx, ly] = iso(x + 1.05, y + 1.05, -1.25);
  const ringColor = accent === "cyan" ? "#06B6D4" : "#F97316";

  return (
    <g>
      <circle cx={cx} cy={cy} r={21} fill="none" stroke={ringColor} strokeWidth={1.5} opacity={0.45} className="pulse-ring" />
      <IsoBox x={x - 0.25} y={y - 0.25} z={0} w={2.6} d={2.6} h={0.18} tone="dock" />
      <IsoBox x={x + 0.15} y={y + 0.15} z={0.18} w={1.8} d={1.8} h={1.45} tone="base" stroke="#CBD5E1" strokeWidth={0.5} />
      <IsoBox x={x + 0.05} y={y + 0.05} z={1.63} w={2.0} d={2.0} h={0.3} tone={accent === "cyan" ? "blue" : "navy"} />
      <Carton x={x + 0.58} y={y + 0.58} z={1.93} size={0.9} h={0.62} tone={accent === "cyan" ? "blue" : "orange"} />

      <rect x={lx - 34} y={ly - 10} width={68} height={20} rx={10} fill="#172554" opacity={0.92} />
      <text
        x={lx}
        y={ly + 3.5}
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize={9.5}
        fontWeight={600}
        fontFamily="Inter, ui-sans-serif, system-ui, sans-serif"
      >
        {label}
      </text>
    </g>
  );
}

export function IsoScene({ className = "" }: { className?: string }) {
  // Titik simpul jalur distribusi di luar bangunan utama
  const supplierOut = iso(-11.0, 7.2, 0.08);
  const dockIn = iso(-5.7, 2.5, 0.08);
  const dispatchOut = iso(4.2, 3.3, 0.08);
  const truckTail = iso(5.4, 3.5, 0.08);
  const truckFront = iso(9.3, 3.5, 0.08);
  const routeCorner = iso(11.4, 0.2, 0.08);
  const customerIn = iso(11.8, -5.0, 0.08);

  const inboundPath = `M ${supplierOut[0]} ${supplierOut[1]} Q ${(supplierOut[0] + dockIn[0]) / 2 - 12} ${
    supplierOut[1] + 20
  } ${dockIn[0]} ${dockIn[1]}`;
  const outboundPath = `M ${dispatchOut[0]} ${dispatchOut[1]} L ${truckTail[0]} ${truckTail[1]} M ${truckFront[0]} ${truckFront[1]} Q ${
    routeCorner[0] + 18
  } ${routeCorner[1] + 22} ${customerIn[0]} ${customerIn[1]}`;

  return (
    <svg
      viewBox="0 0 840 400"
      className={`h-full w-full ${className}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="Ilustrasi kompleks gudang dan distribusi"
    >
      <defs>
        <linearGradient id="sm-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F8FBFF" />
          <stop offset="100%" stopColor="#EAF1FF" />
        </linearGradient>
        <linearGradient id="sm-roof" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
      </defs>

      {/* LAYER 1: Background, grid isometrik, & lantai dasar */}
      <g>
        <rect width="840" height="400" fill="url(#sm-bg)" rx="12" />
        <g stroke="#CBD5E1" strokeWidth={0.55} opacity={0.4}>
          {[-6, -3, 0, 3, 6].map((g) => {
            const [x1, y1] = iso(-11, g, 0);
            const [x2, y2] = iso(12, g, 0);
            return <line key={`gx-${g}`} x1={x1} y1={y1} x2={x2} y2={y2} />;
          })}
          {[-8, -4, 0, 4, 8].map((g) => {
            const [x1, y1] = iso(g, -9, 0);
            const [x2, y2] = iso(g, 9, 0);
            return <line key={`gy-${g}`} x1={x1} y1={y1} x2={x2} y2={y2} />;
          })}
        </g>

        {/* Pelat dasar kompleks gudang */}
        <polygon
          points={pts([
            [-7.2, -6.8, 0],
            [10.2, -6.8, 0],
            [10.2, 6.8, 0],
            [-7.2, 6.8, 0],
          ])}
          fill="#DCE8FF"
          stroke="#BFDBFE"
          strokeWidth={1.2}
        />

        {/* Lajur kendaraan distribusi (di depan kanan, terpisah dari gudang & rak) */}
        <polygon
          points={pts([
            [4.5, 2.2, 0.02],
            [10.2, 2.2, 0.02],
            [10.2, 5.2, 0.02],
            [4.5, 5.2, 0.02],
          ])}
          fill="#E2E8F0"
        />
      </g>

      {/* LAYER 2: Jalur distribusi putus-putus */}
      <g>
        <path d={inboundPath} fill="none" stroke="#06B6D4" strokeWidth={2.4} strokeLinecap="round" className="route-flow" />
        <path d={outboundPath} fill="none" stroke="#F97316" strokeWidth={2.4} strokeLinecap="round" className="route-flow" />
      </g>

      {/* LAYER 3: Bangunan gudang utama (pusat perhatian di tengah-belakang) */}
      <g>
        <polygon
          points={pts([
            [-5.7, -5.6, 0.02],
            [1.6, -5.6, 0.02],
            [1.6, 0.6, 0.02],
            [-5.7, 0.6, 0.02],
          ])}
          fill="#172554"
          opacity={0.09}
        />

        <IsoBox x={-5.6} y={-5.6} z={0} w={7.0} d={6.0} h={4.0} tone="base" stroke="#CBD5E1" strokeWidth={0.7} />
        <IsoBox x={-5.75} y={-5.75} z={4.0} w={7.3} d={6.3} h={0.4} tone="navy" />
        <polygon
          points={pts([
            [-5.4, -5.4, 4.41],
            [1.2, -5.4, 4.41],
            [1.2, 0.2, 4.41],
            [-5.4, 0.2, 4.41],
          ])}
          fill="url(#sm-roof)"
        />
        <IsoBox x={-4.3} y={-4.2} z={4.41} w={4.4} d={3.2} h={0.46} tone="base" stroke="#2563EB" strokeWidth={0.6} />
        {[-3.7, -1.9].map((sx, idx) => (
          <polygon
            key={idx}
            points={pts([
              [sx, -3.6, 4.88],
              [sx + 1.25, -3.6, 4.88],
              [sx + 1.25, -1.5, 4.88],
              [sx, -1.5, 4.88],
            ])}
            fill="#A5F3FC"
            stroke="#06B6D4"
            strokeWidth={0.5}
          />
        ))}

        {/* Fasad depan-kiri: 2 pintu dok */}
        <polygon
          points={pts([
            [-4.8, 0.4, 0.65],
            [-2.8, 0.4, 0.65],
            [-2.8, 0.4, 2.85],
            [-4.8, 0.4, 2.85],
          ])}
          fill="#172554"
        />
        <polygon
          points={pts([
            [-4.65, 0.4, 1.65],
            [-2.95, 0.4, 1.65],
            [-2.95, 0.4, 2.7],
            [-4.65, 0.4, 2.7],
          ])}
          fill="#93C5FD"
        />
        <polygon
          points={pts([
            [-2.1, 0.4, 0.65],
            [-0.1, 0.4, 0.65],
            [-0.1, 0.4, 2.85],
            [-2.1, 0.4, 2.85],
          ])}
          fill="#1E2F6B"
        />
        <IsoBox x={-5.0} y={0.4} z={3.0} w={5.1} d={0.55} h={0.16} tone="blue" />

        {/* Fasad kanan: jendela kantor & pintu dispatch */}
        <polygon
          points={pts([
            [1.4, -4.6, 2.25],
            [1.4, -2.0, 2.25],
            [1.4, -2.0, 3.25],
            [1.4, -4.6, 3.25],
          ])}
          fill="#A5F3FC"
          stroke="#172554"
          strokeWidth={0.5}
        />
        <polygon
          points={pts([
            [1.4, -1.2, 0.2],
            [1.4, 0.1, 0.2],
            [1.4, 0.1, 2.45],
            [1.4, -1.2, 2.45],
          ])}
          fill="#172554"
        />
        <polygon
          points={pts([
            [1.4, -1.05, 1.4],
            [1.4, -0.05, 1.4],
            [1.4, -0.05, 2.32],
            [1.4, -1.05, 2.32],
          ])}
          fill="#60A5FA"
        />
      </g>

      {/* LAYER 4: Area penyimpanan & rak (terpisah di sisi kanan gudang) */}
      <g>
        <IsoBox x={3.0} y={-5.2} z={0} w={5.4} d={5.2} h={0.18} tone="dock" stroke="#93C5FD" strokeWidth={0.45} />
        <StorageRack x={3.6} y={-4.6} />
        <StorageRack x={3.6} y={-2.1} />
      </g>

      {/* LAYER 5: Area penerimaan barang, area packing, palet & kardus */}
      <g>
        {/* Area Penerimaan (kiri depan, terpisah jelas dari dinding y=0.4) */}
        <IsoBox x={-5.6} y={0.85} z={0} w={5.2} d={2.75} h={0.65} tone="dock" stroke="#93C5FD" strokeWidth={0.5} />
        <polygon
          points={pts([
            [-5.6, 3.6, 0.52],
            [-0.4, 3.6, 0.52],
            [-0.4, 3.6, 0.65],
            [-5.6, 3.6, 0.65],
          ])}
          fill="#F97316"
        />

        {/* Palet 1 + kardus teratur */}
        <IsoBox x={-4.9} y={1.55} z={0.65} w={1.95} d={1.45} h={0.14} tone="slate" />
        <Carton x={-4.75} y={1.75} z={0.79} size={0.72} h={0.58} tone="blue" />
        <Carton x={-3.85} y={1.75} z={0.79} size={0.68} h={0.52} tone="orange" />
        <Carton x={-4.68} y={1.82} z={1.37} size={0.58} h={0.48} tone="orange" />

        {/* Palet 2 + kardus teratur */}
        <IsoBox x={-2.45} y={1.6} z={0.65} w={1.75} d={1.35} h={0.14} tone="slate" />
        <Carton x={-2.3} y={1.8} z={0.79} size={0.68} h={0.54} tone="blue" />
        <Carton x={-1.48} y={1.8} z={0.79} size={0.62} h={0.48} tone="orange" />

        {/* Area Packing & Pengiriman (depan tengah, terpisah dari dok & jalur truk) */}
        <IsoBox x={0.6} y={1.5} z={0} w={3.5} d={2.7} h={0.18} tone="dock" stroke="#93C5FD" strokeWidth={0.45} />
        <IsoBox x={0.9} y={1.8} z={0.18} w={1.75} d={0.95} h={0.68} tone="navy" />
        <IsoBox x={0.85} y={1.75} z={0.86} w={1.85} d={1.05} h={0.12} tone="cyan" />
        <Carton x={1.2} y={1.92} z={0.98} size={0.64} h={0.5} tone="orange" />

        <Carton x={3.05} y={1.85} z={0.18} size={0.72} h={0.58} tone="orange" />
        <Carton x={3.05} y={2.9} z={0.18} size={0.72} h={0.58} tone="blue" />
      </g>

      {/* LAYER 6: Kendaraan distribusi (di luar kompleks, lajur depan kanan) */}
      <DeliveryTruck x={5.5} y={2.85} />

      {/* LAYER 7: Simpul Pemasok (kiri) & Pelanggan (kanan) */}
      <OuterNode x={-13.5} y={6.2} accent="cyan" label="Pemasok" />
      <OuterNode x={11.4} y={-7.5} accent="orange" label="Pelanggan" />
    </svg>
  );
}
