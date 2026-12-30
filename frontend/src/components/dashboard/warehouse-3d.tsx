"use client";
import { ContactShadows, Html, Line, OrbitControls, RoundedBox } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useAdaptiveVisualQualityState, type VisualQuality } from "@/hooks/use-adaptive-visual-quality";
import { MOVING, Pt, ROUTES, walk } from "@/lib/tracking";
import { TrackedShipment } from "@/lib/types";
import { cn } from "@/lib/utils";

// Konversi koordinat tracking (x, y) ke ruang 3D (X, Y=tinggi, Z)
const to3D = (x: number, y: number, elev = 0): [number, number, number] => [x - 5.2, elev, y + 1.0];

function StylizedTree({ pos, scale = 1 }: { pos: [number, number]; scale?: number }) {
  const [tx, , tz] = to3D(pos[0], pos[1], 0);
  return (
    <group position={[tx, 0, tz]} scale={scale}>
      <mesh position={[0, 0.3, 0]} castShadow>
        <cylinderGeometry args={[0.09, 0.13, 0.6, 10]} />
        <meshStandardMaterial color="#78350F" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.85, 0]} castShadow>
        <sphereGeometry args={[0.45, 16, 16]} />
        <meshStandardMaterial color="#22C55E" roughness={0.75} />
      </mesh>
      <mesh position={[0.18, 1.15, -0.1]} castShadow>
        <sphereGeometry args={[0.3, 14, 14]} />
        <meshStandardMaterial color="#4ADE80" roughness={0.75} />
      </mesh>
    </group>
  );
}

function Carton3D({
  pos,
  size = 0.45,
  color = "#F97316",
}: {
  pos: [number, number, number];
  size?: number;
  color?: string;
}) {
  return (
    <group position={pos}>
      <RoundedBox args={[size, size * 0.85, size]} radius={0.05} smoothness={3} castShadow receiveShadow>
        <meshStandardMaterial color={color} roughness={0.55} />
      </RoundedBox>
      <mesh position={[0, size * 0.43, 0]}>
        <boxGeometry args={[size * 0.22, 0.02, size * 0.96]} />
        <meshStandardMaterial color="#FFF7ED" roughness={0.4} />
      </mesh>
    </group>
  );
}

function WarehouseBuilding() {
  const [wx, , wz] = to3D(0.6, 1.6, 0);
  return (
    <group position={[wx, 0, wz]}>
      {/* Lantai dermaga beton */}
      <RoundedBox args={[5.4, 0.22, 5.2]} position={[0, 0.11, 0]} radius={0.08} smoothness={3} receiveShadow>
        <meshStandardMaterial color="#E2E8F0" roughness={0.8} />
      </RoundedBox>

      {/* Badan gudang utama */}
      <RoundedBox args={[4.1, 2.2, 3.6]} position={[-0.4, 1.3, -0.5]} radius={0.14} smoothness={4} castShadow receiveShadow>
        <meshStandardMaterial color="#FFFFFF" roughness={0.45} />
      </RoundedBox>

      {/* Atap biru navy melengkung halus */}
      <RoundedBox args={[4.4, 0.34, 3.9]} position={[-0.4, 2.48, -0.5]} radius={0.12} smoothness={4} castShadow>
        <meshStandardMaterial color="#1E3A8A" roughness={0.35} metalness={0.15} />
      </RoundedBox>
      <RoundedBox args={[3.4, 0.18, 2.8]} position={[-0.4, 2.68, -0.5]} radius={0.08} smoothness={3} castShadow>
        <meshStandardMaterial color="#2563EB" roughness={0.35} />
      </RoundedBox>

      {/* Jendela kaca biru */}
      {[-1.5, -0.4, 0.7].map((x) => (
        <RoundedBox key={x} args={[0.75, 0.55, 0.08]} position={[x, 1.65, 1.31]} radius={0.04} smoothness={2}>
          <meshStandardMaterial color="#38BDF8" roughness={0.15} metalness={0.3} />
        </RoundedBox>
      ))}

      {/* Pintu loading dock + kanopi */}
      <RoundedBox args={[1.6, 1.25, 0.14]} position={[0.45, 0.84, 1.3]} radius={0.05} smoothness={2}>
        <meshStandardMaterial color="#1E293B" roughness={0.6} />
      </RoundedBox>
      <RoundedBox args={[2.1, 0.12, 0.8]} position={[0.45, 1.56, 1.62]} radius={0.04} smoothness={2} castShadow>
        <meshStandardMaterial color="#F97316" roughness={0.4} />
      </RoundedBox>

      {/* Tumpukan palet & kardus di area packing */}
      <RoundedBox args={[1.3, 0.1, 1.0]} position={[1.95, 0.27, 0.9]} radius={0.03} smoothness={2} castShadow>
        <meshStandardMaterial color="#B45309" roughness={0.85} />
      </RoundedBox>
      <Carton3D pos={[1.7, 0.52, 0.75]} color="#F97316" />
      <Carton3D pos={[2.2, 0.52, 0.75]} color="#2563EB" />
      <Carton3D pos={[1.95, 0.9, 0.85]} size={0.4} color="#F97316" />

      <Html position={[-0.4, 3.25, -0.5]} center distanceFactor={16} style={{ pointerEvents: "none" }}>
        <div className="whitespace-nowrap rounded-full border border-white/80 bg-white/95 px-2.5 py-0.5 text-[11px] font-semibold text-navy shadow-sm">
          Gudang Utama
        </div>
      </Html>
    </group>
  );
}

function CustomerStore({ delivered }: { delivered: boolean }) {
  const [sx, , sz] = to3D(11.4, -7.3, 0);
  return (
    <group position={[sx, 0, sz]}>
      {/* Dasar toko */}
      <RoundedBox args={[3.1, 0.18, 2.8]} position={[0, 0.09, 0]} radius={0.06} smoothness={3} receiveShadow>
        <meshStandardMaterial color="#E2E8F0" roughness={0.8} />
      </RoundedBox>
      {/* Bangunan toko */}
      <RoundedBox args={[2.5, 1.8, 2.2]} position={[0, 1.05, 0]} radius={0.12} smoothness={4} castShadow receiveShadow>
        <meshStandardMaterial color="#FFFBEB" roughness={0.5} />
      </RoundedBox>
      {/* Atap toko */}
      <RoundedBox args={[2.7, 0.26, 2.4]} position={[0, 2.02, 0]} radius={0.1} smoothness={4} castShadow>
        <meshStandardMaterial color="#F97316" roughness={0.4} />
      </RoundedBox>
      {/* Etalase kaca */}
      <RoundedBox args={[1.6, 0.85, 0.08]} position={[0, 0.75, 1.1]} radius={0.04} smoothness={2}>
        <meshStandardMaterial color="#7DD3FC" roughness={0.15} metalness={0.25} />
      </RoundedBox>
      {/* Kanopi depan */}
      <RoundedBox args={[2.0, 0.14, 0.65]} position={[0, 1.32, 1.32]} radius={0.04} smoothness={2} castShadow>
        <meshStandardMaterial color="#EA580C" roughness={0.45} />
      </RoundedBox>

      <Html position={[0, 2.65, 0]} center distanceFactor={16} style={{ pointerEvents: "none" }}>
        <div className="whitespace-nowrap rounded-full border border-white/80 bg-white/95 px-2.5 py-0.5 text-[11px] font-semibold text-navy shadow-sm">
          Toko Pelanggan
        </div>
      </Html>

      {delivered && (
        <Html position={[0, 3.3, 0]} center distanceFactor={16} style={{ pointerEvents: "none" }}>
          <div className="whitespace-nowrap rounded-full border border-white bg-success px-2.5 py-0.5 text-[11px] font-bold text-white shadow-md">
            ✓ Diterima
          </div>
        </Html>
      )}
    </group>
  );
}

function RoadNetwork() {
  return (
    <group>
      {/* Jalan penghubung dari loading dock ke jalan utama */}
      <RoundedBox args={[6.6, 0.06, 1.3]} position={[0.8, 0.03, 4.2]} radius={0.02} smoothness={2} receiveShadow>
        <meshStandardMaterial color="#334155" roughness={0.9} />
      </RoundedBox>
      {/* Jalan putar bawah */}
      <RoundedBox args={[7.2, 0.06, 1.25]} position={[1.4, 0.03, 6.0]} radius={0.02} smoothness={2} receiveShadow>
        <meshStandardMaterial color="#334155" roughness={0.9} />
      </RoundedBox>
      <RoundedBox args={[1.3, 0.06, 2.8]} position={[-1.4, 0.03, 5.0]} radius={0.02} smoothness={2} receiveShadow>
        <meshStandardMaterial color="#334155" roughness={0.9} />
      </RoundedBox>
      {/* Jalan raya utama (utara-selatan) */}
      <RoundedBox args={[2.5, 0.06, 12.6]} position={[4.1, 0.03, 0.2]} radius={0.02} smoothness={2} receiveShadow>
        <meshStandardMaterial color="#334155" roughness={0.9} />
      </RoundedBox>
      {/* Akses masuk toko */}
      <RoundedBox args={[2.2, 0.06, 1.3]} position={[4.8, 0.03, -4.8]} radius={0.02} smoothness={2} receiveShadow>
        <meshStandardMaterial color="#334155" roughness={0.9} />
      </RoundedBox>

      {/* Marka jalan putih putus-putus */}
      {[-4.5, -2.5, -0.5, 1.5, 3.5, 5.2].map((z) => (
        <mesh key={z} position={[4.1, 0.065, z]}>
          <boxGeometry args={[0.1, 0.01, 0.9]} />
          <meshStandardMaterial color="#F8FAFC" roughness={0.7} />
        </mesh>
      ))}
    </group>
  );
}

function Truck3D({
  pos,
  dir,
  hot,
  delayed,
  reduceMotion,
  quality,
}: {
  pos: Pt;
  dir: Pt;
  hot: boolean;
  delayed?: boolean;
  reduceMotion: boolean;
  quality: VisualQuality;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const pulseRef = useRef<THREE.Mesh>(null);
  const [tx, , tz] = to3D(pos[0], pos[1], 0);
  const targetRot = Math.atan2(dir[0], dir[1]);

  useFrame((state, delta) => {
    if (groupRef.current) {
      if (reduceMotion) {
        groupRef.current.position.set(tx, 0, tz);
        groupRef.current.rotation.y = targetRot;
      } else {
        // Interpolasi posisi & arah belok mulus
        groupRef.current.position.x = THREE.MathUtils.lerp(groupRef.current.position.x, tx, Math.min(1, delta * 12));
        groupRef.current.position.z = THREE.MathUtils.lerp(groupRef.current.position.z, tz, Math.min(1, delta * 12));
        // Rotasi terpendek
        let diff = targetRot - groupRef.current.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        groupRef.current.rotation.y += diff * Math.min(1, delta * 10);
        groupRef.current.position.y =
          quality === "full" ? Math.sin(state.clock.elapsedTime * 8) * (hot ? 0.015 : 0) : 0;
      }
    }
    if (pulseRef.current && !reduceMotion && quality === "full") {
      const s = 1 + ((state.clock.elapsedTime * 1.4) % 1) * 0.9;
      pulseRef.current.scale.set(s, s, 1);
      const mat = pulseRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.45 * (1 - ((state.clock.elapsedTime * 1.4) % 1));
    }
  });

  const cabColor = delayed ? "#F97316" : hot ? "#2563EB" : "#64748B";
  const boxColor = hot ? "#FFFFFF" : "#E2E8F0";

  return (
    <group ref={groupRef} position={[tx, 0, tz]} rotation={[0, targetRot, 0]} scale={hot ? 1 : 0.85}>
      {hot && quality === "full" && !reduceMotion && (
        <mesh ref={pulseRef} position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.75, 0.95, 28]} />
          <meshBasicMaterial color={delayed ? "#F97316" : "#2563EB"} transparent opacity={0.4} />
        </mesh>
      )}

      {/* Boks kargo belakang */}
      <RoundedBox args={[0.88, 0.72, 1.25]} position={[0, 0.56, -0.3]} radius={0.08} smoothness={3} castShadow>
        <meshStandardMaterial color={boxColor} roughness={0.35} />
      </RoundedBox>
      {/* Garis aksen di sisi boks */}
      <RoundedBox args={[0.9, 0.14, 1.1]} position={[0, 0.52, -0.3]} radius={0.02} smoothness={2}>
        <meshStandardMaterial color={cabColor} roughness={0.4} />
      </RoundedBox>

      {/* Kabin depan */}
      <RoundedBox args={[0.82, 0.62, 0.68]} position={[0, 0.5, 0.65]} radius={0.1} smoothness={3} castShadow>
        <meshStandardMaterial color={cabColor} roughness={0.35} metalness={0.1} />
      </RoundedBox>
      {/* Kaca depan */}
      <RoundedBox args={[0.72, 0.28, 0.1]} position={[0, 0.62, 0.96]} radius={0.03} smoothness={2}>
        <meshStandardMaterial color="#BAE6FD" roughness={0.15} metalness={0.4} />
      </RoundedBox>

      {/* Lampu depan */}
      {[-0.25, 0.25].map((x) => (
        <mesh key={x} position={[x, 0.34, 0.99]}>
          <boxGeometry args={[0.14, 0.1, 0.04]} />
          <meshStandardMaterial color="#FEF08A" emissive="#FACC15" emissiveIntensity={0.8} />
        </mesh>
      ))}

      {/* 4 Roda */}
      {[
        [-0.42, 0.2, -0.55],
        [0.42, 0.2, -0.55],
        [-0.42, 0.2, 0.62],
        [0.42, 0.2, 0.62],
      ].map(([x, y, z], idx) => (
        <mesh key={idx} position={[x, y, z]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.2, 0.2, 0.14, 16]} />
          <meshStandardMaterial color="#0F172A" roughness={0.85} />
        </mesh>
      ))}
    </group>
  );
}

export default function Warehouse3D({
  shipments,
  progress,
  selectedId,
}: {
  shipments: TrackedShipment[];
  progress: Record<number, number>;
  selectedId: number | null;
}) {
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduceMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const { quality, resolved: qualityResolved } = useAdaptiveVisualQualityState();
  const containerRef = useRef<HTMLDivElement>(null);
  const [inViewport, setInViewport] = useState(true);
  const [tabActive, setTabActive] = useState(true);
  const sel = shipments.find((s) => s.id === selectedId) ?? shipments[0] ?? null;
  const route = sel ? ROUTES[sel.route_key] ?? ROUTES[0] : null;
  const pct = sel ? progress[sel.id] ?? sel.progress : 0;
  const w = sel && route ? walk(route, pct) : null;
  const isDelivered = sel?.status === "Delivered" || (sel && MOVING.includes(sel.status) && pct >= 1);
  const isDelayed = sel?.status === "Delayed" && !isDelivered;
  const isPreparing = sel?.status === "Preparing";
  const isReady = sel?.status === "Ready";
  const otherMoving = shipments.filter((s) => s.id !== sel?.id && MOVING.includes(s.status));

  const donePts = useMemo(() => (w ? w.done.map(([x, y]) => to3D(x, y, 0.12)) : []), [w]);
  const restPts = useMemo(() => (w ? w.rest.map(([x, y]) => to3D(x, y, 0.12)) : []), [w]);
  const readyPos = route ? to3D(route[0][0], route[0][1], 1.6) : null;
  const prepPos = to3D(1.6, 2.2, 1.8);

  useEffect(() => {
    const updateVisibility = () => setTabActive(document.visibilityState === "visible");
    updateVisibility();
    document.addEventListener("visibilitychange", updateVisibility);

    const observer =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(([entry]) => setInViewport(entry.isIntersecting), {
            rootMargin: "80px",
          });
    if (observer && containerRef.current) observer.observe(containerRef.current);

    return () => {
      document.removeEventListener("visibilitychange", updateVisibility);
      observer?.disconnect();
    };
  }, []);

  return (
    <div ref={containerRef} className="relative h-full w-full">
      {qualityResolved && (
        <Canvas
          key={quality}
          shadows={quality === "full"}
          dpr={quality === "full" ? [1, 1.75] : quality === "balanced" ? [1, 1.25] : [1, 1]}
          frameloop={inViewport && tabActive ? "always" : "never"}
          camera={{ position: [12.5, 11.5, 13.5], fov: 33, near: 0.1, far: 100 }}
          gl={{
            antialias: quality === "full",
            powerPreference: quality === "full" ? "high-performance" : "default",
          }}
        >
        <color attach="background" args={["#EEF4FF"]} />
        <fog attach="fog" args={["#EEF4FF", 24, 42]} />

        {/* Pencahayaan studio hangat + fill biru */}
        <ambientLight intensity={0.75} />
        <hemisphereLight args={["#FFFFFF", "#CBD5E1", 0.65]} />
        <directionalLight
          position={[12, 18, 10]}
          intensity={1.35}
          castShadow={quality === "full"}
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          shadow-camera-near={1}
          shadow-camera-far={45}
          shadow-camera-left={-12}
          shadow-camera-right={12}
          shadow-camera-top={12}
          shadow-camera-bottom={-12}
          shadow-bias={-0.0005}
        />

        {/* Lantai diorama */}
        <mesh position={[0, -0.05, 0]} receiveShadow>
          <boxGeometry args={[28, 0.1, 28]} />
          <meshStandardMaterial color="#E6EEFC" roughness={0.95} />
        </mesh>

        {quality === "full" && (
          <ContactShadows position={[0, 0.01, 0]} opacity={0.28} scale={24} blur={2.2} far={6} />
        )}

        <RoadNetwork />
        <WarehouseBuilding />
        <CustomerStore delivered={!!isDelivered} />

        {/* Pohon-pohon dekoratif */}
        <StylizedTree pos={[-2.4, 4.8]} scale={1.05} />
        <StylizedTree pos={[-2.6, -2.5]} scale={0.9} />
        <StylizedTree pos={[6.2, 6.2]} scale={1.1} />
        {quality !== "lightweight" && <StylizedTree pos={[12.8, -3.2]} scale={0.95} />}
        {quality === "full" && <StylizedTree pos={[7.2, -7.8]} scale={0.85} />}

        {/* Jalur rute 3D */}
        {donePts.length >= 2 && (
          <Line points={donePts} color={isDelayed ? "#F97316" : "#2563EB"} lineWidth={4} />
        )}
        {restPts.length >= 2 && (
          <Line points={restPts} color="#94A3B8" lineWidth={2.5} dashed dashSize={0.45} gapSize={0.3} />
        )}

        {/* Label status Preparing / Ready */}
        {isPreparing && (
          <Html position={prepPos} center distanceFactor={16} style={{ pointerEvents: "none" }}>
            <div className="whitespace-nowrap rounded-full border border-white bg-accent px-2.5 py-0.5 text-[11px] font-bold text-white shadow-md">
              Menyiapkan
            </div>
          </Html>
        )}
        {isReady && readyPos && (
          <Html position={readyPos} center distanceFactor={16} style={{ pointerEvents: "none" }}>
            <div className="whitespace-nowrap rounded-full border border-white bg-brand px-2.5 py-0.5 text-[11px] font-bold text-white shadow-md">
              Siap Kirim
            </div>
          </Html>
        )}

        {/* Truk pengiriman lain */}
        {otherMoving.map((s) => {
          const r = ROUTES[s.route_key] ?? ROUTES[0];
          const k = walk(r, progress[s.id] ?? s.progress);
          return (
            <Truck3D
              key={s.id}
              pos={k.pos}
              dir={k.dir}
              hot={false}
              reduceMotion={reduceMotion}
              quality={quality}
            />
          );
        })}

        {/* Truk utama yang dipilih */}
        {w && sel && !isPreparing && (
          <Truck3D
            pos={w.pos}
            dir={w.dir}
            hot
            delayed={isDelayed}
            reduceMotion={reduceMotion}
            quality={quality}
          />
        )}

        <OrbitControls
          enablePan={false}
          minDistance={10}
          maxDistance={25}
          minPolarAngle={0.35}
          maxPolarAngle={Math.PI / 2.35}
          enableDamping={!reduceMotion}
          dampingFactor={0.07}
        />
        </Canvas>
      )}

      <div
        className={cn(
          "pointer-events-none absolute bottom-2.5 left-3 rounded-full border border-white/80 bg-white/85 px-2.5 py-1 text-[10.5px] font-medium text-ink-muted shadow-sm",
          quality === "full" && "backdrop-blur-sm",
        )}
      >
        3D Interaktif · Geser untuk putar · Scroll untuk zoom
      </div>
    </div>
  );
}
