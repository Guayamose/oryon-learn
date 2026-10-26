// Piezas 3D para los interactivos de m02-l18 (asa arrastrable, segmentos, discos, marcas de ángulo recto, zoom con
// modificador). Adaptadas de las de m02-l05 para que esta carpeta no dependa de otra lección.

import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import type { Vec3 } from '@/widgets/kit';
import { add3, scale3, cross3, norm3, normalize3 } from './lib';

/** Asa arrastrable: se mueve en el plano perpendicular a la visual que pasa por el punto. */
export function TipHandle({ pos, color, onChange, limit = 2.6, radius = 0.11 }: { pos: Vec3; color: string; onChange: (v: Vec3) => void; limit?: number; radius?: number }) {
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
      if (ray.ray.intersectPlane(plane, hit)) onChange([clampC(hit.x), clampC(hit.y), clampC(hit.z)]);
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
        <sphereGeometry args={[radius * 2.1, 20, 20]} />
        <meshBasicMaterial color={color} transparent opacity={hover || drag ? 0.32 : 0.14} depthWrite={false} />
      </mesh>
    </group>
  );
}

/** La rueda desplaza la página; solo con Ctrl o Cmd (o pellizcando) acerca la escena. */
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

/** Fija el punto al que mira la cámara. */
export function OrbitTarget({ target }: { target: Vec3 }) {
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update: () => void } | null;
  useEffect(() => {
    if (!controls) return;
    controls.target.set(target[0], target[1], target[2]);
    controls.update();
  }, [controls, target[0], target[1], target[2]]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export function Seg({ from, to, color, width = 1.6, dashed = false, opacity = 1 }: { from: Vec3; to: Vec3; color: string; width?: number; dashed?: boolean; opacity?: number }) {
  return <Line points={[from, to]} color={color} lineWidth={width} dashed={dashed} dashSize={0.1} gapSize={0.07} transparent={opacity < 1} opacity={opacity} />;
}

export function Poly({ points, color, width = 2, opacity = 1 }: { points: Vec3[]; color: string; width?: number; opacity?: number }) {
  if (points.length < 2) return null;
  return <Line points={points} color={color} lineWidth={width} transparent={opacity < 1} opacity={opacity} />;
}

export function RightAngle({ corner, d1, d2, size = 0.2, color }: { corner: Vec3; d1: Vec3; d2: Vec3; size?: number; color: string }) {
  const a = normalize3(d1);
  const b = normalize3(d2);
  if (norm3(a) === 0 || norm3(b) === 0) return null;
  const p1 = add3(corner, scale3(a, size));
  const p2 = add3(p1, scale3(b, size));
  const p3 = add3(corner, scale3(b, size));
  return <Line points={[p1, p2, p3]} color={color} lineWidth={1.4} />;
}

/** Disco translúcido en el plano de b1, b2 (no hace falta que sean ortonormales). */
export function Disk({ b1, b2, radius, color, opacity = 0.14, center = [0, 0, 0] }: { b1: Vec3; b2: Vec3; radius: number; color: string; opacity?: number; center?: Vec3 }) {
  const { quaternion, ring } = useMemo(() => {
    const u = normalize3(b1);
    const nrm = normalize3(cross3(u, b2));
    const v = cross3(nrm, u);
    const mtx = new THREE.Matrix4().makeBasis(new THREE.Vector3(...u), new THREE.Vector3(...v), new THREE.Vector3(...nrm));
    const q = new THREE.Quaternion().setFromRotationMatrix(mtx);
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
      <Line points={ring} color={color} lineWidth={1.2} transparent opacity={0.6} />
    </group>
  );
}

export function Ball({ at, color, r = 0.07 }: { at: Vec3; color: string; r?: number }) {
  return (
    <mesh position={at}>
      <sphereGeometry args={[r, 16, 16]} />
      <meshStandardMaterial color={color} roughness={0.5} />
    </mesh>
  );
}
