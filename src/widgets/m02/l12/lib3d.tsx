// Utilidades 3D de m02-l12 (react-three-fiber), separadas de lib.ts para que los widgets 2D no carguen three.js.
// PolarSurface: superficie z = f(x, y) sobre un disco (el Surface del kit solo admite rectángulos, y en un
// rectángulo las esquinas de una forma cuadrática dominan la escala vertical y esconden su simetría).
import { useMemo } from 'react';
import * as THREE from 'three';

export function PolarSurface({
  f,
  radius = 1.5,
  nr = 36,
  nt = 96,
  color,
  opacity = 1,
}: {
  f: (x: number, y: number) => number;
  radius?: number;
  nr?: number;
  nt?: number;
  /** color resuelto para una altura z */
  color: (z: number) => string;
  opacity?: number;
}) {
  const geom = useMemo(() => {
    const pos: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    const c = new THREE.Color();
    // vértice central
    const z0 = f(0, 0);
    pos.push(0, 0, z0);
    c.set(color(z0));
    col.push(c.r, c.g, c.b);
    for (let i = 1; i <= nr; i++) {
      const r = (radius * i) / nr;
      for (let j = 0; j < nt; j++) {
        const t = (2 * Math.PI * j) / nt;
        const x = r * Math.cos(t);
        const y = r * Math.sin(t);
        const z = f(x, y);
        pos.push(x, y, z);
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
  }, [f, radius, nr, nt, color]);
  return (
    <mesh geometry={geom}>
      <meshStandardMaterial vertexColors side={THREE.DoubleSide} transparent={opacity < 1} opacity={opacity} roughness={0.7} metalness={0} />
    </mesh>
  );
}
