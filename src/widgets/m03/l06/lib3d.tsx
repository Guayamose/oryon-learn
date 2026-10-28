// Utilidades 3D de m03-l06, separadas de lib.ts para que los widgets 2D no carguen three.js.
// PolarSurface: superficie z = f(x, y) sobre un disco, con anillos más densos cerca del centro. El Surface del kit
// usa una malla rectangular uniforme, que no resuelve las crestas finas que una función discontinua en el origen
// tiene a escalas pequeñas (la de x²y/(x⁴ + y²) sigue la parábola y = x² y se estrecha al acercarse).
import { useMemo } from 'react';
import * as THREE from 'three';

export function PolarSurface({
  f,
  radius = 1,
  nr = 70,
  nt = 220,
  power = 1.8,
  scale = [1, 1, 1],
  color,
  opacity = 1,
}: {
  f: (x: number, y: number) => number;
  radius?: number;
  nr?: number;
  nt?: number;
  /** r_i = radius (i/nr)^power: con power > 1 los anillos se apiñan cerca del centro */
  power?: number;
  /** escala de la escena: (x, y, z) → (sx x, sy y, sz z) */
  scale?: [number, number, number];
  color: (z: number) => string;
  opacity?: number;
}) {
  const geom = useMemo(() => {
    const pos: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    const c = new THREE.Color();
    const z0 = f(0, 0);
    pos.push(0, 0, z0 * scale[2]);
    c.set(color(z0));
    col.push(c.r, c.g, c.b);
    for (let i = 1; i <= nr; i++) {
      const r = radius * (i / nr) ** power;
      for (let j = 0; j < nt; j++) {
        const t = (2 * Math.PI * j) / nt;
        const x = r * Math.cos(t);
        const y = r * Math.sin(t);
        const z = f(x, y);
        pos.push(x * scale[0], y * scale[1], z * scale[2]);
        c.set(color(z));
        col.push(c.r, c.g, c.b);
      }
    }
    const vid = (i: number, j: number) => (i === 0 ? 0 : 1 + (i - 1) * nt + (((j % nt) + nt) % nt));
    for (let j = 0; j < nt; j++) idx.push(0, vid(1, j), vid(1, j + 1));
    for (let i = 1; i < nr; i++)
      for (let j = 0; j < nt; j++) {
        const a = vid(i, j);
        const b = vid(i + 1, j);
        const cc = vid(i + 1, j + 1);
        const d = vid(i, j + 1);
        idx.push(a, b, cc, a, cc, d);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }, [f, radius, nr, nt, power, scale[0], scale[1], scale[2], color]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <mesh geometry={geom}>
      <meshStandardMaterial vertexColors side={THREE.DoubleSide} transparent={opacity < 1} opacity={opacity} roughness={0.7} metalness={0} depthWrite={opacity >= 1} />
    </mesh>
  );
}

/** Mezcla divergente de tres colores resueltos: v ∈ [−1, 1]. */
export function diverging(neg: string, mid: string, pos: string, v: number): string {
  const a = new THREE.Color(mid);
  const b = new THREE.Color(v < 0 ? neg : pos);
  return '#' + a.lerp(b, Math.min(1, Math.abs(v))).getHexString();
}

export function mixColor(a: string, b: string, t: number): string {
  return '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
}
