// Utilidades 3D de los interactivos de m02-l06 (react-three-fiber). Separadas de lib.ts para que los interactivos
// 2D no carguen three.js. Asas arrastrables, encuadre de la cámara, paralelepípedos, nubes de puntos y arcos.
import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import type { Vec3 } from '@/widgets/kit';
import { add3, scale3, sub3, dot3, norm3, cross3 } from './lib';

/**
 * Asa arrastrable en la punta de un vector: se mueve en el plano perpendicular a la visual que pasa por ella.
 * Mientras se arrastra, la órbita de la cámara se desactiva.
 */
export function TipHandle({ pos, color, selected, onChange, onSelect, ext = 3, snap = 0.05 }: { pos: Vec3; color: string; selected: boolean; onChange: (v: Vec3) => void; onSelect: () => void; ext?: number; snap?: number }) {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const controls = useThree((s) => s.controls) as unknown as { enabled: boolean } | null;
  const [hover, setHover] = useState(false);
  const onDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    onSelect();
    if (controls) controls.enabled = false;
    const normal = new THREE.Vector3();
    camera.getWorldDirection(normal);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, new THREE.Vector3(...pos));
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const hit = new THREE.Vector3();
    const clampC = (x: number) => Math.max(-ext, Math.min(ext, Math.round(x / snap) * snap));
    const move = (ev: PointerEvent) => {
      const r = gl.domElement.getBoundingClientRect();
      ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      if (ray.ray.intersectPlane(plane, hit)) onChange([clampC(hit.x), clampC(hit.y), clampC(hit.z)].map((c) => Number(c.toFixed(4))) as Vec3);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (controls) controls.enabled = true;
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
        <sphereGeometry args={[0.11, 20, 20]} />
        <meshStandardMaterial color={color} roughness={0.4} />
      </mesh>
      {(hover || selected) && (
        <mesh>
          <sphereGeometry args={[0.22, 20, 20]} />
          <meshBasicMaterial color={color} transparent opacity={hover ? 0.3 : 0.18} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

/**
 * La rueda del ratón desplaza la página; solo con Ctrl o Cmd (o pellizcando en un panel táctil, que el navegador
 * envía como rueda con Ctrl) acerca o aleja la escena. En pantallas táctiles el pellizco sigue haciendo zoom.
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
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    if (controls) {
      controls.target.set(target[0], target[1], target[2]);
      controls.update();
    } else camera.lookAt(target[0], target[1], target[2]);
  }, [controls, camera, target[0], target[1], target[2]]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/** Vértices y aristas del paralelepípedo generado por a, b, c desde el origen. */
function boxGeometry(a: Vec3, b: Vec3, c: Vec3) {
  const v = (i: number, j: number, k: number): Vec3 => add3(add3(scale3(a, i), scale3(b, j)), scale3(c, k));
  const faces: Vec3[][] = [
    [v(0, 0, 0), v(1, 0, 0), v(1, 1, 0), v(0, 1, 0)],
    [v(0, 0, 1), v(1, 0, 1), v(1, 1, 1), v(0, 1, 1)],
    [v(0, 0, 0), v(1, 0, 0), v(1, 0, 1), v(0, 0, 1)],
    [v(0, 1, 0), v(1, 1, 0), v(1, 1, 1), v(0, 1, 1)],
    [v(0, 0, 0), v(0, 1, 0), v(0, 1, 1), v(0, 0, 1)],
    [v(1, 0, 0), v(1, 1, 0), v(1, 1, 1), v(1, 0, 1)],
  ];
  const pos: number[] = [];
  for (const f of faces) pos.push(...f[0], ...f[1], ...f[2], ...f[0], ...f[2], ...f[3]);
  const edges: [Vec3, Vec3][] = [];
  for (const [i, j] of [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ])
    edges.push([v(i, j, 0), v(i, j, 1)], [v(i, 0, j), v(i, 1, j)], [v(0, i, j), v(1, i, j)]);
  return { pos, edges };
}

/** Paralelepípedo translúcido con aristas (o solo aristas si faceOpacity = 0). */
export function Parallelepiped({ a, b, c, color, faceOpacity = 0.22, edgeOpacity = 0.9, edgeWidth = 1.5, dashed = false }: { a: Vec3; b: Vec3; c: Vec3; color: string; faceOpacity?: number; edgeOpacity?: number; edgeWidth?: number; dashed?: boolean }) {
  const { geom, edges } = useMemo(() => {
    const { pos, edges } = boxGeometry(a, b, c);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return { geom: g, edges };
  }, [a.join(), b.join(), c.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => geom.dispose(), [geom]);
  return (
    <group>
      {faceOpacity > 0 && (
        <mesh geometry={geom}>
          <meshStandardMaterial color={color} transparent opacity={faceOpacity} side={THREE.DoubleSide} depthWrite={false} roughness={0.85} />
        </mesh>
      )}
      {edges.map(([p, q], i) => (
        <Line key={i} points={[p, q]} color={color} lineWidth={edgeWidth} transparent opacity={edgeOpacity} dashed={dashed} dashSize={0.08} gapSize={0.06} />
      ))}
    </group>
  );
}

/** Paralelogramo generado por a y b (desde el origen), relleno translúcido con borde. */
export function Parallelogram3D({ a, b, color, opacity = 0.2, edgeOpacity = 0.85 }: { a: Vec3; b: Vec3; color: string; opacity?: number; edgeOpacity?: number }) {
  const geom = useMemo(() => {
    const P: Vec3[] = [[0, 0, 0], a, add3(a, b), b];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...P[0], ...P[1], ...P[2], ...P[0], ...P[2], ...P[3]], 3));
    g.computeVertexNormals();
    return g;
  }, [a.join(), b.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => geom.dispose(), [geom]);
  const P: Vec3[] = [[0, 0, 0], a, add3(a, b), b, [0, 0, 0]];
  return (
    <group>
      <mesh geometry={geom}>
        <meshStandardMaterial color={color} transparent opacity={opacity} side={THREE.DoubleSide} depthWrite={false} roughness={0.85} />
      </mesh>
      <Line points={P} color={color} lineWidth={1.4} transparent opacity={edgeOpacity} />
    </group>
  );
}

/** Cuadrilátero plano translúcido dado por sus cuatro vértices (en orden), con borde opcional. */
export function Quad3D({ corners, color, opacity = 0.1, edgeOpacity = 0.45 }: { corners: [Vec3, Vec3, Vec3, Vec3]; color: string; opacity?: number; edgeOpacity?: number }) {
  const geom = useMemo(() => {
    const [p0, p1, p2, p3] = corners;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...p0, ...p1, ...p2, ...p0, ...p2, ...p3], 3));
    g.computeVertexNormals();
    return g;
  }, [corners.flat().join()]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => geom.dispose(), [geom]);
  return (
    <group>
      <mesh geometry={geom}>
        <meshBasicMaterial color={color} transparent opacity={opacity} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {edgeOpacity > 0 && <Line points={[...corners, corners[0]]} color={color} lineWidth={1} transparent opacity={edgeOpacity} />}
    </group>
  );
}

/** Textura circular (para que los puntos se dibujen redondos y no cuadrados). */
function useDotTexture() {
  return useMemo(() => {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    g.beginPath();
    g.arc(32, 32, 28, 0, 2 * Math.PI);
    g.fillStyle = '#ffffff';
    g.fill();
    const t = new THREE.CanvasTexture(c);
    t.needsUpdate = true;
    return t;
  }, []);
}

/** Nube de puntos de tamaño fijo en píxeles. */
export function PointCloud({ points, color, size = 4, opacity = 0.9 }: { points: Vec3[]; color: string; size?: number; opacity?: number }) {
  const tex = useDotTexture();
  const geom = useMemo(() => new THREE.BufferGeometry(), []);
  useEffect(() => {
    const arr = new Float32Array(points.length * 3);
    points.forEach((p, i) => arr.set(p, i * 3));
    geom.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    geom.computeBoundingSphere();
  }, [geom, points]);
  useEffect(() => () => geom.dispose(), [geom]);
  return (
    <points geometry={geom}>
      <pointsMaterial color={color} size={size} sizeAttenuation={false} transparent opacity={opacity} depthWrite={false} map={tex ?? undefined} alphaTest={0.4} />
    </points>
  );
}

/**
 * Arco con punta de flecha que gira de la dirección de u a la de v por el camino corto, en el plano que generan
 * (la regla de la mano derecha: visto desde la punta de u × v, el giro es antihorario).
 */
export function TurnArc3D({ u, v, radius = 0.7, color, width = 2 }: { u: Vec3; v: Vec3; radius?: number; color: string; width?: number }) {
  const data = useMemo(() => {
    const nu = norm3(u);
    if (nu < 1e-9 || norm3(v) < 1e-9) return null;
    const e1 = scale3(u, 1 / nu);
    const vp = sub3(v, scale3(e1, dot3(v, e1)));
    const nvp = norm3(vp);
    if (nvp < 1e-6 * norm3(v)) return null;
    const e2 = scale3(vp, 1 / nvp);
    const theta = Math.atan2(nvp, dot3(v, e1)); // ángulo entre u y v, en (0, π)
    if (theta < 0.12) return null;
    const head = Math.min(0.22, radius * theta * 0.4);
    const stop = theta - head / radius;
    const pts: Vec3[] = [];
    const N = 40;
    for (let i = 0; i <= N; i++) {
      const t = (stop * i) / N;
      pts.push(add3(scale3(e1, radius * Math.cos(t)), scale3(e2, radius * Math.sin(t))));
    }
    const end = add3(scale3(e1, radius * Math.cos(theta)), scale3(e2, radius * Math.sin(theta)));
    const tang = add3(scale3(e1, -Math.sin(theta)), scale3(e2, Math.cos(theta)));
    // el cono de three.js está centrado en su punto medio y apunta hacia +y: se coloca a media altura de la punta
    const mid = sub3(end, scale3(tang, head / 2));
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...tang));
    return { pts, mid, head, q, normal: cross3(e1, e2) };
  }, [u.join(), v.join(), radius]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!data) return null;
  return (
    <group>
      <Line points={data.pts} color={color} lineWidth={width} />
      <mesh position={data.mid} quaternion={data.q}>
        <coneGeometry args={[data.head * 0.42, data.head, 18]} />
        <meshBasicMaterial color={color} />
      </mesh>
    </group>
  );
}
