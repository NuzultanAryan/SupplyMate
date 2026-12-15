// Ilustrasi gudang isometrik orisinal (SVG), dibuat dari kubus sederhana.
type Box = { x: number; y: number; z?: number; w: number; d: number; h: number; tone?: "base" | "blue" | "orange" };
const TONES = {
  base: ["#EEF3FD", "#D3DEF4", "#BCCBEB"],
  blue: ["#7FA3F0", "#3F6FDB", "#2F58B8"],
  orange: ["#FBC48A", "#F59A3F", "#D9802A"],
};
const S = 24, C = Math.cos(Math.PI / 6), SN = Math.sin(Math.PI / 6);
const P = (x: number, y: number, z: number) => `${(x - y) * C * S + 347},${(x + y) * SN * S - z * S + 50}`;

function Cube({ x, y, z = 0, w, d, h, tone = "base" }: Box) {
  const [t, l, r] = TONES[tone];
  const top = [P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h)].join(" ");
  const left = [P(x, y + d, z + h), P(x + w, y + d, z + h), P(x + w, y + d, z), P(x, y + d, z)].join(" ");
  const right = [P(x + w, y, z + h), P(x + w, y + d, z + h), P(x + w, y + d, z), P(x + w, y, z)].join(" ");
  return <g><polygon points={left} fill={l} /><polygon points={right} fill={r} /><polygon points={top} fill={t} /></g>;
}

const BOXES: Box[] = [
  { x: 0, y: 0, w: 9, d: 5, h: 2.2 }, { x: 10, y: 0, w: 6, d: 5, h: 3 }, { x: 0, y: 6, w: 4, d: 4, h: 1.6 },
  { x: 5, y: 6.5, w: 3, d: 3, h: 1.2, tone: "blue" }, { x: 5.2, y: 6.7, z: 1.2, w: 2.6, d: 2.6, h: 1.2, tone: "blue" },
  { x: 9, y: 6, w: 7, d: 4, h: 1.4 }, { x: 17, y: 1, w: 4, d: 8, h: 2.4 }, { x: 1, y: 11, w: 5, d: 3, h: 1 },
  { x: 11, y: 11, w: 2, d: 2, h: 1.6, tone: "orange" }, { x: 13.4, y: 11.4, w: 1.6, d: 1.6, h: 1.1, tone: "orange" },
  { x: 7, y: 12, w: 3, d: 2, h: 1.8, tone: "blue" }, { x: 17, y: 10.5, w: 4, d: 3, h: 1.3 },
];

export function IsoScene({ className = "" }: { className?: string }) {
  const sorted = [...BOXES].sort((a, b) => a.x + a.y - (b.x + b.y));
  return (
    <svg viewBox="0 0 840 520" className={`h-full w-full ${className}`} preserveAspectRatio="xMidYMid meet" role="img"
      aria-label="Ilustrasi kompleks gudang dan distribusi">
      {sorted.map((b, i) => <Cube key={i} {...b} />)}
    </svg>
  );
}
