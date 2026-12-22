"use client";

/**
 * The 3D floor plan. This file pulls in Three.js, so it is only ever loaded through
 * floor-view.tsx with a dynamic import, and only on the Reservations screen.
 */
import { OrbitControls, RoundedBox } from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { EffectComposer, N8AO, SMAA } from "@react-three/postprocessing";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { SpotView } from "@/lib/floor";
import type { MapPalette } from "@/lib/tokens";
import type { Decor, FloorPlan } from "@/lib/types";
import { describeSpot, SpotTip } from "./floor-map-2d";

const TILT = 0.74; // radians from straight down
const seatGeometry = new THREE.BoxGeometry(0.34, 0.3, 0.34);

function seatPositions(spot: SpotView["spot"]): [number, number][] {
  if (spot.shape === "round") {
    const r = spot.w / 2 + 0.3;
    return Array.from({ length: spot.seats }, (_, i) => {
      const a = (i / spot.seats) * Math.PI * 2 + Math.PI / 4;
      return [Math.cos(a) * r, Math.sin(a) * r];
    });
  }
  const perSide = Math.ceil(spot.seats / 2);
  const out: [number, number][] = [];
  for (let i = 0; i < spot.seats; i++) {
    const side = i < perSide ? -1 : 1;
    const n = side === -1 ? perSide : spot.seats - perSide;
    const k = side === -1 ? i : i - perSide;
    out.push([-spot.w / 2 + (spot.w / n) * (k + 0.5), side * (spot.d / 2 + 0.3)]);
  }
  return out;
}

/** Text painted onto a small texture and laid flat on top of a block, so it turns and zooms with the scene. */
function Label({ text, color, y, size = 0.42 }: { text: string; color: string; y: number; size?: number }) {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    const font = `600 96px ${getComputedStyle(document.body).fontFamily}`;
    const probe = canvas.getContext("2d")!;
    probe.font = font;
    canvas.width = Math.ceil(probe.measureText(text).width) + 24;
    canvas.height = 128;
    const ctx = canvas.getContext("2d")!;
    ctx.font = font;
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, canvas.width / 2, 68);
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [text]);
  useEffect(() => () => texture.dispose(), [texture]);
  const material = useRef<THREE.MeshBasicMaterial>(null);
  const target = useMemo(() => new THREE.Color(color), [color]);
  const [initial] = useState(color);
  useFrame((_, delta) => material.current?.color.lerp(target, 1 - Math.exp(-delta * 7)));
  const aspect = texture.image.width / texture.image.height;
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={y}>
      <planeGeometry args={[size * aspect, size]} />
      <meshBasicMaterial ref={material} map={texture} color={initial} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

function Ring({ radius, color, pulse, once }: { radius: number; color: string; pulse?: boolean; once?: boolean }) {
  const ref = useRef<THREE.Mesh>(null);
  const started = useRef<number | null>(null);
  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh || (!pulse && !once)) return;
    if (started.current === null) started.current = clock.elapsedTime;
    const elapsed = clock.elapsedTime - started.current;
    const p = once ? Math.min(1, elapsed / 0.7) : (elapsed % 1.6) / 1.6;
    mesh.scale.setScalar(0.85 + p * 0.75);
    (mesh.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - p);
  });
  return (
    <mesh ref={ref} rotation-x={-Math.PI / 2} position-y={0.03}>
      <ringGeometry args={[radius, radius + 0.1, 48]} />
      <meshBasicMaterial color={color} transparent depthWrite={false} />
    </mesh>
  );
}

function SpotBlock({ view, plan, palette, selected, popped, hovered, onSelect, onHover }: {
  view: SpotView; plan: FloorPlan; palette: MapPalette; selected: boolean; popped: boolean; hovered: boolean;
  onSelect: (id: string) => void; onHover: (id: string | null) => void;
}) {
  const { spot, status } = view;
  const motel = plan.kind === "motel";
  const height = motel ? 1.05 : 0.56;
  const color = palette[status];
  const [initialColor] = useState(color);
  const target = useMemo(() => new THREE.Color(color), [color]);
  const material = useRef<THREE.MeshStandardMaterial>(null);
  const body = useRef<THREE.Group>(null);
  const popStart = useRef<number | null>(null);
  const wasPopped = useRef(false);
  const live = status === "live";

  useFrame(({ clock }, delta) => {
    const ease = 1 - Math.exp(-delta * 7);
    material.current?.color.lerp(target, ease);
    const group = body.current;
    if (!group) return;
    const now = clock.elapsedTime;
    if (popped && !wasPopped.current) popStart.current = now;
    wasPopped.current = popped;
    let scale = 1;
    if (popStart.current !== null) {
      const p = (now - popStart.current) / 0.6;
      if (p >= 1) popStart.current = null;
      else scale = 1 + 0.26 * Math.sin(Math.PI * p) * (1 - p * 0.5);
    }
    const lift = (hovered ? 0.07 : 0) + (selected ? 0.05 : 0) + (live ? 0.05 + 0.04 * Math.sin(now * 4) : 0);
    group.scale.setScalar(popStart.current !== null ? scale : THREE.MathUtils.lerp(group.scale.x, 1, ease));
    group.position.y = THREE.MathUtils.lerp(group.position.y, lift, ease);
  });

  const x = spot.x - plan.width / 2;
  const z = spot.y - plan.depth / 2;
  const radius = Math.max(spot.w, spot.d) * (spot.shape === "round" ? 0.72 : 0.68);
  const events = {
    onClick: (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); onSelect(spot.id); },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); onHover(spot.id); },
    onPointerOut: () => onHover(null),
  };

  return (
    <group position={[x, 0, z]}>
      {live && <Ring radius={radius} color={palette.live} pulse />}
      {popped && <Ring radius={radius} color={palette.reserved} once />}
      {selected && <Ring radius={radius} color={palette.selected} />}
      {!motel && seatPositions(spot).map(([sx, sz], i) => (
        <mesh key={i} geometry={seatGeometry} position={[sx, 0.15, sz]} castShadow>
          <meshStandardMaterial color={palette.seat} roughness={0.9} />
        </mesh>
      ))}
      <group ref={body}>
        {spot.shape === "round" ? (
          <mesh position-y={height / 2} castShadow receiveShadow {...events}>
            <cylinderGeometry args={[spot.w / 2, spot.w / 2, height, 40]} />
            <meshStandardMaterial ref={material} color={initialColor} roughness={0.65} />
          </mesh>
        ) : (
          <RoundedBox args={[spot.w, height, spot.d]} radius={0.07} smoothness={3} position-y={height / 2} castShadow receiveShadow {...events}>
            <meshStandardMaterial ref={material} color={initialColor} roughness={0.65} />
          </RoundedBox>
        )}
<Label text={spot.label} color={status === "free" ? palette.label : "#ffffff"} y={height + 0.012} size={motel ? 0.95 : 0.64} />
      </group>
    </group>
  );
}

function DecorBlock({ decor, plan, palette }: { decor: Decor; plan: FloorPlan; palette: MapPalette }) {
  const x = decor.x - plan.width / 2;
  const z = decor.y - plan.depth / 2;
  const height = { bar: 0.95, office: 1.3, planter: 0.4, entrance: 0.04, parking: 0.02 }[decor.kind];
  const flat = decor.kind === "entrance" || decor.kind === "parking";
  return (
    <group position={[x, 0, z]}>
      <mesh position-y={height / 2} castShadow={!flat} receiveShadow>
        <boxGeometry args={[decor.w, height, decor.d]} />
        <meshStandardMaterial color={decor.kind === "parking" ? palette.wall : palette.decor} roughness={0.95} />
      </mesh>
      {decor.kind === "parking" &&
        Array.from({ length: Math.floor(decor.w / 2.4) }, (_, i) => (
          <mesh key={i} position={[-decor.w / 2 + 1.2 + i * 2.4, 0.035, 0]}>
            <boxGeometry args={[0.07, 0.01, decor.d * 0.8]} />
            <meshBasicMaterial color={palette.floor} />
          </mesh>
        ))}
{decor.w * decor.d > 1.2 && (
        <group rotation-y={decor.d > decor.w * 1.5 ? Math.PI / 2 : 0}>
          <Label text={decor.label} color={palette.seat} y={height + 0.012} size={0.46} />
        </group>
      )}
    </group>
  );
}

/** Frames the whole plan and keeps the camera inside gentle limits. */
function Rig({ plan }: { plan: FloorPlan }) {
  const size = useThree((s) => s.size);
  const get = useThree((s) => s.get);
  const distance = useMemo(() => {
    const vfov = THREE.MathUtils.degToRad(30);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * (size.width / Math.max(1, size.height)));
    const forWidth = (plan.width / 2 + 1.6) / Math.tan(hfov / 2);
    const forDepth = ((plan.depth * Math.cos(TILT)) / 2 + 1.8) / Math.tan(vfov / 2);
    return Math.max(forWidth, forDepth) * 1.1;
  }, [plan.width, plan.depth, size.width, size.height]);

  useEffect(() => {
    const { camera, controls } = get();
    camera.position.set(0, distance * Math.cos(TILT), distance * Math.sin(TILT));
    camera.lookAt(0, 0, 0);
    (controls as unknown as { update?: () => void } | null)?.update?.();
  }, [distance, get]);

  return (
    <OrbitControls
      makeDefault
      enablePan={false}
      enableDamping
      dampingFactor={0.08}
      rotateSpeed={0.45}
      zoomSpeed={0.5}
      minDistance={distance * 0.6}
      maxDistance={distance * 1.2}
      minPolarAngle={0.3}
      maxPolarAngle={1.08}
      minAzimuthAngle={-0.55}
      maxAzimuthAngle={0.55}
    />
  );
}

function Scene({ plan, views, palette, selectedId, poppedId, onSelect, hover, setHover }: Props & { hover: string | null; setHover: (id: string | null) => void }) {
  const get = useThree((s) => s.get);
  useEffect(() => {
    get().gl.domElement.style.cursor = hover ? "pointer" : "grab";
  }, [hover, get]);
  const reach = Math.max(plan.width, plan.depth) * 0.75;
  const restaurant = plan.kind === "restaurant";

  return (
    <>
      <color attach="background" args={[palette.surface]} />
      <ambientLight intensity={1.9} />
      <directionalLight
        position={[plan.width * 0.35, 14, plan.depth * 0.5]} intensity={1.5} castShadow
        shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} shadow-normalBias={0.03}
        shadow-camera-left={-reach} shadow-camera-right={reach} shadow-camera-top={reach} shadow-camera-bottom={-reach}
        shadow-camera-near={1} shadow-camera-far={40}
      />
      <RoundedBox args={[plan.width + 1.2, 0.3, plan.depth + 1.2]} radius={0.14} smoothness={3} position-y={-0.15} receiveShadow>
        <meshStandardMaterial color={palette.floor} roughness={1} />
      </RoundedBox>
      {restaurant && (
        <>
          <mesh position={[0, 0.45, -plan.depth / 2 - 0.5]} castShadow receiveShadow>
            <boxGeometry args={[plan.width + 1.2, 0.9, 0.2]} />
            <meshStandardMaterial color={palette.wall} roughness={1} />
          </mesh>
          <mesh position={[-plan.width / 2 - 0.5, 0.45, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.2, 0.9, plan.depth + 1.2]} />
            <meshStandardMaterial color={palette.wall} roughness={1} />
          </mesh>
        </>
      )}
      {plan.decor.map((d) => <DecorBlock key={d.id} decor={d} plan={plan} palette={palette} />)}
      {views.map((v) => (
        <SpotBlock
          key={v.spot.id} view={v} plan={plan} palette={palette}
          selected={selectedId === v.spot.id} popped={poppedId === v.spot.id} hovered={hover === v.spot.id}
          onSelect={(id) => onSelect?.(id)} onHover={setHover}
        />
      ))}
      <Rig plan={plan} />
      <EffectComposer multisampling={0} enableNormalPass={false}>
        <N8AO halfRes aoRadius={1.1} intensity={1.4} distanceFalloff={0.8} />
        <SMAA />
      </EffectComposer>
    </>
  );
}

interface Props {
  plan: FloorPlan;
  views: SpotView[];
  palette: MapPalette;
  selectedId?: string | null;
  poppedId?: string | null;
  onSelect?: (spotId: string) => void;
}

export default function FloorMap3D(props: Props) {
  const [hover, setHover] = useState<string | null>(null);
  const tip = useRef<HTMLDivElement>(null);
  const hovered = props.views.find((v) => v.spot.id === hover);
  const summary = props.views.map((v) => describeSpot(v, props.plan.kind)).join(". ");
  return (
    <div
      className="relative h-full w-full touch-none"
      role="img"
      aria-label={`3D view of ${props.plan.name}. The list beside the map has the same information.`}
      onPointerMove={(e) => {
        // The tooltip follows the pointer without re-rendering the scene.
        const box = e.currentTarget.getBoundingClientRect();
        if (tip.current) tip.current.style.transform = `translate(${e.clientX - box.left}px, ${e.clientY - box.top - 14}px) translate(-50%, -100%)`;
      }}
    >
      <Canvas flat shadows dpr={[1, 1.75]} camera={{ fov: 30, near: 0.5, far: 120, position: [0, 18, 16] }} gl={{ antialias: false, powerPreference: "high-performance" }}>
        <Scene {...props} hover={hover} setHover={setHover} />
      </Canvas>
      <div
        ref={tip} aria-hidden
        className={`pointer-events-none absolute top-0 left-0 z-10 w-max max-w-56 rounded-lg border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-lift transition-opacity ${hovered ? "opacity-100" : "opacity-0"}`}
      >
        {hovered && <SpotTip view={hovered} kind={props.plan.kind} />}
      </div>
      <p className="sr-only">{summary}</p>
    </div>
  );
}
