// Piezas 3D compartidas por los interactivos de m02-l05: asas arrastrables, subespacios (punto, recta, plano,
// espacio), marcas de ángulo recto y control de la rueda. Todas trabajan dentro de <Scene3D> del kit.

import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import type { Vec3 } from '@/widgets/kit';
import { add3, scale3, cross3, norm3, normalize3 } from './lib';

/**
 * Asa arrastrable en un punto 3D: se mueve en el plano perpendicular a la visual que pasa por el punto.
 * `constrain` corrige la posición propuesta (por ejemplo, para moverse solo dentro de un subespacio).
 */
export function TipHandle({
  pos,
  color,
  onChange,
  constrain,
  limit = 3.5,
  radius = 0.13,
}: {
  pos: Vec3;
  color: string;
  onChange: (v: Vec3) => void;
  constrain?: (v: Vec3) => Vec3;
  limit?: number;
  radius?: number;
}) {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const controls = useThree((s) => s.controls) as unknown as { enabled: boolean } | null;
  const [hover, setHover] = useState(false);
  const [drag, setDrag] = useState(false);
  const onDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (controls) controls.enabled = false;
    setDrag(true);
    const normal = new THREE.Vector3();
    camera.getWorldDirection(normal);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, new THREE.Vector3(...pos));
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const hit = new THREE.Vector3();
    const clampC = (x: number) => Math.max(-limit, Math.min(limit, Math.round(x * 100) / 100));
    const move = (ev: PointerEvent) => {
      const r = gl.domElement.getBoundingClientRect();
      ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      if (ray.ray.intersectPlane(plane, hit)) {
        let p: Vec3 = [clampC(hit.x), clampC(hit.y), clampC(hit.z)];
        if (constrain) p = constrain(p);
        onChange(p);
      }
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (controls) controls.enabled = true;
      setDrag(false);
      document.body.style.cursor = '';
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };
  return (
    <group position={pos}>
      <mesh
        onPointerDown={onDown}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHover(true);
          document.body.style.cursor = 'grab';
        }}
        onPointerOut={() => {
          setHover(false);
          document.body.style.cursor = '';
        }}
      >
        <sphereGeometry args={[radius, 20, 20]} />
        <meshStandardMaterial color={color} roughness={0.4} />
      </mesh>
      <mesh>
        <sphereGeometry args={[radius * 2, 20, 20]} />
        <meshBasicMaterial color={color} transparent opacity={hover || drag ? 0.32 : 0.14} depthWrite={false} />
      </mesh>
    </group>
  );
}

/**
 * La rueda del ratón desplaza la página; solo con Ctrl o Cmd (o pellizcando en un panel táctil) acerca la escena.
 * En pantallas táctiles el pellizco sigue haciendo zoom.
 */
export function WheelZoomWithModifier() {
  const controls = useThree((s) => s.controls) as unknown as { enableZoom: boolean } | null;
  useEffect(() => {
    if (!controls) return;
    controls.enableZoom = false;
    const onWheel = (e: WheelEvent) => {
      controls.enableZoom = e.ctrlKey || e.metaKey;
    };
    const onPointer = (e: PointerEvent) => {
      if (e.pointerType === 'touch') controls.enableZoom = true;
    };
    window.addEventListener('wheel', onWheel, { capture: true, passive: true });
    window.addEventListener('pointerdown', onPointer, { capture: true, passive: true });
    return () => {
      window.removeEventListener('wheel', onWheel, { capture: true });
      window.removeEventListener('pointerdown', onPointer, { capture: true });
    };
  }, [controls]);
  return null;
}

/** Fija el punto al que mira (y alrededor del cual gira) la cámara. */
export function OrbitTarget({ target }: { target: Vec3 }) {
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update: () => void } | null;
  useEffect(() => {
    if (!controls) return;
    controls.target.set(target[0], target[1], target[2]);
    controls.update();
  }, [controls, target[0], target[1], target[2]]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/** Segmento 3D (continuo o discontinuo). */
export function Seg({ from, to, color, width = 1.6, dashed = false, opacity = 1 }: { from: Vec3; to: Vec3; color: string; width?: number; dashed?: boolean; opacity?: number }) {
  return <Line points={[from, to]} color={color} lineWidth={width} dashed={dashed} dashSize={0.12} gapSize={0.08} transparent={opacity < 1} opacity={opacity} />;
}

/** Marca de ángulo recto en `corner` entre las direcciones d1 y d2. */
export function RightAngle({ corner, d1, d2, size = 0.22, color }: { corner: Vec3; d1: Vec3; d2: Vec3; size?: number; color: string }) {
  const a = normalize3(d1);
  const b = normalize3(d2);
  if (norm3(a) === 0 || norm3(b) === 0) return null;
  const p1 = add3(corner, scale3(a, size));
  const p2 = add3(p1, scale3(b, size));
  const p3 = add3(corner, scale3(b, size));
  return <Line points={[p1, p2, p3]} color={color} lineWidth={1.4} />;
}

/** Disco translúcido centrado en `center` en el plano de las direcciones ortonormales b1, b2, con borde. */
export function Disk({ b1, b2, radius, color, opacity = 0.16, center = [0, 0, 0], edge = true, edgeDashed = false }: { b1: Vec3; b2: Vec3; radius: number; color: string; opacity?: number; center?: Vec3; edge?: boolean; edgeDashed?: boolean }) {
  const { quaternion, ring } = useMemo(() => {
    const u = normalize3(b1);
    // b2 se reortogonaliza por si llega con error de redondeo
    const n = normalize3(cross3(u, b2));
    const v = cross3(n, u);
    const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(...u), new THREE.Vector3(...v), new THREE.Vector3(...n));
    const q = new THREE.Quaternion().setFromRotationMatrix(m);
    const pts: Vec3[] = [];
    for (let k = 0; k <= 96; k++) {
      const t = (2 * Math.PI * k) / 96;
      pts.push(add3(center, add3(scale3(u, radius * Math.cos(t)), scale3(v, radius * Math.sin(t)))));
    }
    return { quaternion: q, ring: pts };
  }, [b1.join(), b2.join(), radius, center.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <group>
      <mesh position={center} quaternion={quaternion}>
        <circleGeometry args={[radius, 96]} />
        <meshStandardMaterial color={color} transparent opacity={opacity} side={THREE.DoubleSide} depthWrite={false} roughness={0.9} />
      </mesh>
      {edge && <Line points={ring} color={color} lineWidth={1.3} transparent opacity={0.75} dashed={edgeDashed} dashSize={0.14} gapSize={0.1} />}
    </group>
  );
}

/**
 * Subespacio de R³ a partir de una base ortonormal: {0} (punto), recta, plano (disco) o todo R³ (caja discontinua).
 * `offset` lo traslada (para dibujar subespacios afines paralelos).
 */
export function SubspaceShape({
  basis,
  color,
  size = 3,
  opacity = 0.16,
  lineWidth = 3.2,
  dashed = false,
  offset = [0, 0, 0],
  showOrigin = true,
}: {
  basis: Vec3[];
  color: string;
  size?: number;
  opacity?: number;
  lineWidth?: number;
  dashed?: boolean;
  offset?: Vec3;
  showOrigin?: boolean;
}) {
  if (basis.length === 0)
    return showOrigin ? (
      <mesh position={offset}>
        <sphereGeometry args={[0.1, 20, 20]} />
        <meshStandardMaterial color={color} roughness={0.5} />
      </mesh>
    ) : null;
  if (basis.length === 1) {
    const d = basis[0];
    return (
      <Line
        points={[add3(offset, scale3(d, -size)), add3(offset, scale3(d, size))]}
        color={color}
        lineWidth={lineWidth}
        dashed={dashed}
        dashSize={0.16}
        gapSize={0.11}
        transparent
        opacity={0.9}
      />
    );
  }
  if (basis.length === 2) return <Disk b1={basis[0]} b2={basis[1]} radius={size} color={color} opacity={opacity} center={offset} edgeDashed={dashed} />;
  const e = size * 0.82;
  const corners: Vec3[] = [];
  for (const x of [-e, e]) for (const y of [-e, e]) for (const z of [-e, e]) corners.push(add3(offset, [x, y, z]));
  const edges: [Vec3, Vec3][] = [];
  for (let i = 0; i < 8; i++)
    for (let j = i + 1; j < 8; j++) {
      const diff = corners[i].filter((v, k) => Math.abs(v - corners[j][k]) > 1e-9).length;
      if (diff === 1) edges.push([corners[i], corners[j]]);
    }
  return (
    <group>
      <mesh position={offset}>
        <boxGeometry args={[2 * e, 2 * e, 2 * e]} />
        <meshBasicMaterial color={color} transparent opacity={0.035} depthWrite={false} side={THREE.BackSide} />
      </mesh>
      {edges.map(([p, q], i) => (
        <Line key={i} points={[p, q]} color={color} lineWidth={1} transparent opacity={0.45} dashed dashSize={0.18} gapSize={0.12} />
      ))}
    </group>
  );
}

/** Punto (esfera pequeña). */
export function Dot({ at, color, r = 0.07 }: { at: Vec3; color: string; r?: number }) {
  return (
    <mesh position={at}>
      <sphereGeometry args={[r, 16, 16]} />
      <meshStandardMaterial color={color} roughness={0.5} />
    </mesh>
  );
}
