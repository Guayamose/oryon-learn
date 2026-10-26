// Primitivas 3D de la lección m02-l08 (asas arrastrables, planos, círculos, ángulos rectos).
// Va aparte de lib.ts para que los widgets 2D no carguen three.js. Sin JSX (fichero .ts): createElement.

import { createElement as h, useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import type { Vec3 } from '@/widgets/kit';

/**
 * La rueda del ratón desplaza la página; solo con Ctrl o Cmd (o pellizcando en un panel táctil, que llega
 * como rueda con Ctrl) acerca o aleja la escena. En pantallas táctiles el pellizco sigue haciendo zoom.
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

/**
 * Asa esférica arrastrable. Si se da `planeNormal`, se mueve sobre el plano por el origen con esa normal
 * (por ejemplo, el espacio columna); si no, sobre el plano perpendicular a la visual que pasa por el asa.
 */
export function DragHandle({
  pos,
  color,
  onChange,
  planeNormal,
  radius = 0.11,
  onStart,
  onEnd,
}: {
  pos: Vec3;
  color: string;
  onChange: (p: Vec3) => void;
  planeNormal?: Vec3;
  radius?: number;
  onStart?: () => void;
  onEnd?: () => void;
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
    onStart?.();
    const plane = new THREE.Plane();
    if (planeNormal) plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(...planeNormal).normalize(), new THREE.Vector3(0, 0, 0));
    else {
      const nrm = new THREE.Vector3();
      camera.getWorldDirection(nrm);
      plane.setFromNormalAndCoplanarPoint(nrm, new THREE.Vector3(...pos));
    }
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const hit = new THREE.Vector3();
    const move = (ev: PointerEvent) => {
      const r = gl.domElement.getBoundingClientRect();
      ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      if (ray.ray.intersectPlane(plane, hit)) onChange([hit.x, hit.y, hit.z]);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (controls) controls.enabled = true;
      document.body.style.cursor = '';
      setDrag(false);
      onEnd?.();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };
  return h(
    'group',
    { position: pos },
    h(
      'mesh',
      {
        onPointerDown: onDown,
        onPointerOver: (e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          setHover(true);
          document.body.style.cursor = 'grab';
        },
        onPointerOut: () => {
          setHover(false);
          if (!drag) document.body.style.cursor = '';
        },
      },
      h('sphereGeometry', { args: [radius, 24, 24] }),
      h('meshStandardMaterial', { color, roughness: 0.4, emissive: color, emissiveIntensity: 0.25 }),
    ),
    // halo: más grande que el asa, para que sea fácil de coger y se vea qué se puede arrastrar
    h(
      'mesh',
      { raycast: () => null },
      h('sphereGeometry', { args: [radius * 2.1, 24, 24] }),
      h('meshBasicMaterial', { color, transparent: true, opacity: hover || drag ? 0.32 : 0.14, depthWrite: false }),
    ),
  );
}

/** Esfera fija (punto marcado). */
export function Dot3D({ at, color, r = 0.08 }: { at: Vec3; color: string; r?: number }) {
  return h('mesh', { position: at }, h('sphereGeometry', { args: [r, 20, 20] }), h('meshStandardMaterial', { color, roughness: 0.5, emissive: color, emissiveIntensity: 0.3 }));
}

/** Segmento 3D (sólido o discontinuo). */
export function Seg3D({ from, to, color, width = 2, dashed = false, opacity = 1 }: { from: Vec3; to: Vec3; color: string; width?: number; dashed?: boolean; opacity?: number }) {
  return h(Line, {
    points: [from, to],
    color,
    lineWidth: width,
    dashed,
    dashSize: 0.12,
    gapSize: 0.08,
    transparent: opacity < 1,
    opacity,
  });
}

/** Polilínea 3D. */
export function Poly3D({ points, color, width = 1.5, opacity = 1, dashed = false }: { points: Vec3[]; color: string; width?: number; opacity?: number; dashed?: boolean }) {
  if (points.length < 2) return null;
  return h(Line, { points, color, lineWidth: width, transparent: opacity < 1, opacity, dashed, dashSize: 0.12, gapSize: 0.08 });
}

/** Círculo de radio r centrado en `center`, en el plano de la base ortonormal (u, v). */
export function Circle3D({ center, u, v, r, color, width = 2, opacity = 1, segments = 96 }: { center: Vec3; u: Vec3; v: Vec3; r: number; color: string; width?: number; opacity?: number; segments?: number }) {
  const pts = useMemo(() => {
    const out: Vec3[] = [];
    for (let i = 0; i <= segments; i++) {
      const a = (2 * Math.PI * i) / segments;
      const c = Math.cos(a) * r;
      const s = Math.sin(a) * r;
      out.push([center[0] + c * u[0] + s * v[0], center[1] + c * u[1] + s * v[1], center[2] + c * u[2] + s * v[2]]);
    }
    return out;
  }, [center[0], center[1], center[2], u[0], u[1], u[2], v[0], v[1], v[2], r, segments]); // eslint-disable-line react-hooks/exhaustive-deps
  return h(Line, { points: pts, color, lineWidth: width, transparent: opacity < 1, opacity });
}

/** Rectángulo plano translúcido: center + s u + t v con s ∈ [-hu, hu], t ∈ [-hv, hv] (u, v ortonormales). */
export function PlanePatch({ center, u, v, hu, hv, color, opacity = 0.14, edge = true }: { center: Vec3; u: Vec3; v: Vec3; hu: number; hv: number; color: string; opacity?: number; edge?: boolean }) {
  const corners = useMemo(() => {
    const c = (s: number, t: number): Vec3 => [center[0] + s * u[0] + t * v[0], center[1] + s * u[1] + t * v[1], center[2] + s * u[2] + t * v[2]];
    return [c(-hu, -hv), c(hu, -hv), c(hu, hv), c(-hu, hv)];
  }, [center[0], center[1], center[2], u[0], u[1], u[2], v[0], v[1], v[2], hu, hv]); // eslint-disable-line react-hooks/exhaustive-deps
  const geom = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const [a, b, c, d] = corners;
    g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
    g.computeVertexNormals();
    return g;
  }, [corners]);
  useEffect(() => () => geom.dispose(), [geom]);
  return h(
    'group',
    null,
    h('mesh', { geometry: geom, raycast: () => null }, h('meshStandardMaterial', { color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, roughness: 0.9 })),
    edge ? h(Line, { points: [...corners, corners[0]], color, lineWidth: 1.2, transparent: true, opacity: 0.55 }) : null,
  );
}

/** Esfera translúcida (sin escribir profundidad, para que se vea lo de dentro). */
export function GlassSphere({ center, r, color, opacity = 0.1 }: { center: Vec3; r: number; color: string; opacity?: number }) {
  return h(
    'mesh',
    { position: center, raycast: () => null, renderOrder: 2 },
    h('sphereGeometry', { args: [Math.max(1e-3, r), 64, 48] }),
    h('meshStandardMaterial', { color, transparent: true, opacity, depthWrite: false, roughness: 0.7, metalness: 0, side: THREE.FrontSide }),
  );
}

/** Marca de ángulo recto en `at` con lados a lo largo de u y v (vectores no necesariamente unitarios). */
export function RightAngle3D({ at, u, v, size = 0.22, color, width = 1.5 }: { at: Vec3; u: Vec3; v: Vec3; size?: number; color: string; width?: number }) {
  const nu = Math.hypot(...u);
  const nv = Math.hypot(...v);
  if (nu < 1e-9 || nv < 1e-9) return null;
  const a: Vec3 = [at[0] + (u[0] / nu) * size, at[1] + (u[1] / nu) * size, at[2] + (u[2] / nu) * size];
  const c: Vec3 = [at[0] + (v[0] / nv) * size, at[1] + (v[1] / nv) * size, at[2] + (v[2] / nv) * size];
  const b: Vec3 = [a[0] + c[0] - at[0], a[1] + c[1] - at[1], a[2] + c[2] - at[2]];
  return h(Line, { points: [a, b, c], color, lineWidth: width });
}

/**
 * Recorta la recta P0 + s d (coordenadas 2D del plano) al cuadrado [-L, L]² (Liang-Barsky).
 * Devuelve los parámetros [s0, s1] del tramo visible o null.
 */
export function clipToSquare(p0: [number, number], d: [number, number], L: number, LV = L): [number, number] | null {
  let s0 = -1e9;
  let s1 = 1e9;
  const lims: [number, number, number][] = [
    [p0[0], d[0], L],
    [p0[1], d[1], LV],
  ];
  for (const [p, dd, lim] of lims) {
    if (Math.abs(dd) < 1e-12) {
      if (p < -lim || p > lim) return null;
      continue;
    }
    let a = (-lim - p) / dd;
    let b = (lim - p) / dd;
    if (a > b) [a, b] = [b, a];
    s0 = Math.max(s0, a);
    s1 = Math.min(s1, b);
  }
  return s1 > s0 ? [s0, s1] : null;
}
