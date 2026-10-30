/*
  Utilidades compartidas por los interactivos de m08-l03 (divide y vencerás):
  formato numérico, rastro de Karatsuba con BigInt y geometría plana (par más cercano, Delaunay, Voronoi, MST).
*/
import type { Vec2 } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };

/** Cantidad grande en texto plano: 950, 12 345, 1.2·10⁶. Estable entre servidor y navegador. */
export function sci(x: number): string {
  if (!Number.isFinite(x)) return '∞';
  const a = Math.abs(x);
  if (a < 1e5) {
    const r = a < 100 && !Number.isInteger(x) ? Number(x.toFixed(2)) : Math.round(x);
    const s = String(r);
    // separador de millares con espacio fino
    const [ent, dec] = s.split('.');
    const g = ent.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return dec ? `${g}.${dec}` : g;
  }
  const e = Math.floor(Math.log10(a));
  const m = x / Math.pow(10, e);
  const exp = String(e)
    .split('')
    .map((ch) => SUP[ch] ?? ch)
    .join('');
  return `${m.toFixed(2).replace(/\.?0+$/, '')}·10${exp}`;
}

/** Número para LaTeX con a lo sumo `d` decimales y sin ceros finales: 1.585, 2, 0.5. */
export function texPow(x: number, d = 3): string {
  const r = Number(x.toFixed(d));
  return String(Object.is(r, -0) ? 0 : r);
}

/* ------------------------------------------------------------------ */
/* Karatsuba con rastro (variante con resta: los operandos nunca crecen) */
/* ------------------------------------------------------------------ */

export type KKind = 'root' | 'hi' | 'lo' | 'mid';
export interface KNode {
  x: bigint;
  y: bigint;
  n: number;
  kind: KKind;
  sign: number; // signo con el que este producto entra en el nodo padre
  prod: bigint;
  kids: KNode[];
  /** solo si tiene hijos */
  parts?: { x1: bigint; x0: bigint; y1: bigint; y0: bigint; P1: bigint; P2: bigint; P3: bigint; cross: bigint; B: bigint };
}

const babs = (v: bigint) => (v < 0n ? -v : v);
const bsign = (v: bigint) => (v < 0n ? -1 : v > 0n ? 1 : 0);

/** Árbol de llamadas de Karatsuba para dos números de n = 2^m cifras (se admiten ceros a la izquierda). */
export function karaTree(x: bigint, y: bigint, n: number, kind: KKind = 'root', sign = 1): KNode {
  if (n <= 1) return { x, y, n, kind, sign, prod: x * y, kids: [] };
  const h = n / 2;
  const B = 10n ** BigInt(h);
  const x1 = x / B;
  const x0 = x % B;
  const y1 = y / B;
  const y0 = y % B;
  const d1 = x1 - x0;
  const d2 = y0 - y1;
  const s = bsign(d1) * bsign(d2) || 1;
  const k1 = karaTree(x1, y1, h, 'hi', 1);
  const k2 = karaTree(x0, y0, h, 'lo', 1);
  const k3 = karaTree(babs(d1), babs(d2), h, 'mid', s);
  const P1 = k1.prod;
  const P2 = k2.prod;
  const P3 = BigInt(s) * k3.prod;
  const cross = P1 + P2 + P3;
  const prod = P1 * B * B + cross * B + P2;
  return { x, y, n, kind, sign, prod, kids: [k1, k2, k3], parts: { x1, x0, y1, y0, P1, P2, P3, cross, B } };
}

/** Cadena de n cifras con ceros a la izquierda. */
export const pad = (v: bigint, n: number) => v.toString().padStart(n, '0');
/** Agrupa las cifras de cuatro en cuatro con un espacio fino. */
export const grp = (s: string) => s.replace(/\B(?=(\d{4})+(?!\d))/g, ' ');

/* ------------------------------------------------------------------ */
/* Geometría plana                                                     */
/* ------------------------------------------------------------------ */

export const dist = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export interface Closest {
  d: number;
  i: number;
  j: number;
}

/** Par más cercano por fuerza bruta (con índices). */
export function bruteClosest(P: Vec2[], idx: number[]): Closest {
  let best: Closest = { d: Infinity, i: -1, j: -1 };
  for (let a = 0; a < idx.length; a++) {
    for (let b = a + 1; b < idx.length; b++) {
      const d = dist(P[idx[a]], P[idx[b]]);
      if (d < best.d) best = { d, i: idx[a], j: idx[b] };
    }
  }
  return best;
}

export interface StripInfo {
  order: number[]; // índices ordenados por x
  half: number; // cuántos puntos hay a la izquierda
  xm: number;
  left: Closest;
  right: Closest;
  delta: number;
  strip: number[]; // índices en la franja, ordenados por y
  comps: number; // comparaciones totales en la franja
  stripBest: Closest;
  best: Closest;
}

/** Un nivel del algoritmo: mediana, mejores pares de cada mitad, franja y comparaciones en ella. */
export function stripAnalysis(P: Vec2[]): StripInfo {
  const n = P.length;
  const order = P.map((_, i) => i).sort((a, b) => P[a][0] - P[b][0] || P[a][1] - P[b][1]);
  const half = Math.floor(n / 2);
  const xm = (P[order[half - 1]][0] + P[order[half]][0]) / 2;
  const L = order.slice(0, half);
  const R = order.slice(half);
  const left = bruteClosest(P, L);
  const right = bruteClosest(P, R);
  const delta = Math.min(left.d, right.d);
  const strip = order.filter((i) => Math.abs(P[i][0] - xm) < delta).sort((a, b) => P[a][1] - P[b][1] || P[a][0] - P[b][0]);
  let comps = 0;
  let stripBest: Closest = { d: Infinity, i: -1, j: -1 };
  for (let a = 0; a < strip.length; a++) {
    for (let b = a + 1; b < strip.length && P[strip[b]][1] - P[strip[a]][1] < delta; b++) {
      comps++;
      const d = dist(P[strip[a]], P[strip[b]]);
      if (d < stripBest.d) stripBest = { d, i: strip[a], j: strip[b] };
    }
  }
  const base = left.d <= right.d ? left : right;
  const best = stripBest.d < base.d ? stripBest : base;
  return { order, half, xm, left, right, delta, strip, comps, stripBest, best };
}

/* ---- Delaunay (Bowyer-Watson) ---- */

export type Tri = [number, number, number];

export interface Circle {
  c: Vec2;
  r: number;
}

export function circumcircle(a: Vec2, b: Vec2, c: Vec2): Circle | null {
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(d) < 1e-12) return null;
  const a2 = a[0] * a[0] + a[1] * a[1];
  const b2 = b[0] * b[0] + b[1] * b[1];
  const c2 = c[0] * c[0] + c[1] * c[1];
  const ux = (a2 * (b[1] - c[1]) + b2 * (c[1] - a[1]) + c2 * (a[1] - b[1])) / d;
  const uy = (a2 * (c[0] - b[0]) + b2 * (a[0] - c[0]) + c2 * (b[0] - a[0])) / d;
  return { c: [ux, uy], r: Math.hypot(a[0] - ux, a[1] - uy) };
}

const orient = (a: Vec2, b: Vec2, c: Vec2) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

/** Triangulación de Delaunay por Bowyer-Watson (n pequeño). Devuelve triángulos con orientación antihoraria. */
export function delaunay(P: Vec2[]): Tri[] {
  const n = P.length;
  if (n < 3) return [];
  const M = 1e4;
  const pts: Vec2[] = [...P, [-M, -M], [M * 2, -M], [0, M * 2]];
  let tris: { t: Tri; cc: Circle | null }[] = [{ t: [n, n + 1, n + 2], cc: circumcircle(pts[n], pts[n + 1], pts[n + 2]) }];
  for (let p = 0; p < n; p++) {
    const bad = tris.filter((T) => T.cc && Math.hypot(pts[p][0] - T.cc.c[0], pts[p][1] - T.cc.c[1]) < T.cc.r * (1 - 1e-12));
    const edges = new Map<string, [number, number]>();
    for (const T of bad) {
      for (let e = 0; e < 3; e++) {
        const u = T.t[e];
        const v = T.t[(e + 1) % 3];
        const key = u < v ? `${u}-${v}` : `${v}-${u}`;
        if (edges.has(key)) edges.delete(key);
        else edges.set(key, [u, v]);
      }
    }
    const badSet = new Set(bad);
    tris = tris.filter((T) => !badSet.has(T));
    for (const [u, v] of edges.values()) {
      const t: Tri = orient(pts[u], pts[v], pts[p]) > 0 ? [u, v, p] : [v, u, p];
      tris.push({ t, cc: circumcircle(pts[t[0]], pts[t[1]], pts[t[2]]) });
    }
  }
  return tris.filter((T) => T.t.every((i) => i < n)).map((T) => T.t);
}

export const edgeKey = (u: number, v: number) => (u < v ? `${u}-${v}` : `${v}-${u}`);

export function edgesOf(tris: Tri[]): Set<string> {
  const s = new Set<string>();
  for (const t of tris) for (let e = 0; e < 3; e++) s.add(edgeKey(t[e], t[(e + 1) % 3]));
  return s;
}

/** Tamaño de la envolvente convexa (cadena monótona). */
export function hullSize(P: Vec2[]): number {
  const idx = P.map((_, i) => i).sort((a, b) => P[a][0] - P[b][0] || P[a][1] - P[b][1]);
  const half = (order: number[]) => {
    const h: number[] = [];
    for (const i of order) {
      while (h.length >= 2 && orient(P[h[h.length - 2]], P[h[h.length - 1]], P[i]) <= 0) h.pop();
      h.push(i);
    }
    h.pop();
    return h;
  };
  return half(idx).length + half([...idx].reverse()).length;
}

/** Triángulos cuyo círculo circunscrito contiene algún otro punto en su interior. */
export function nonEmptyCircles(P: Vec2[], tris: Tri[]): number {
  let bad = 0;
  for (const t of tris) {
    const cc = circumcircle(P[t[0]], P[t[1]], P[t[2]]);
    if (!cc) continue;
    if (P.some((q, i) => !t.includes(i) && Math.hypot(q[0] - cc.c[0], q[1] - cc.c[1]) < cc.r * (1 - 1e-9))) bad++;
  }
  return bad;
}

const segCross = (a: Vec2, b: Vec2, c: Vec2, d: Vec2) => {
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  return o1 * o2 < -1e-12 && o3 * o4 < -1e-12;
};

export function inTri(p: Vec2, a: Vec2, b: Vec2, c: Vec2) {
  const o1 = orient(a, b, p);
  const o2 = orient(b, c, p);
  const o3 = orient(c, a, p);
  return (o1 > 1e-12 && o2 > 1e-12 && o3 > 1e-12) || (o1 < -1e-12 && o2 < -1e-12 && o3 < -1e-12);
}

/** Triangulación voraz: aristas por longitud creciente si no cruzan ninguna ya elegida. */
export function greedyTriangulation(P: Vec2[]): { tris: Tri[]; edges: Set<string> } {
  const n = P.length;
  const all: [number, number, number][] = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) all.push([i, j, dist(P[i], P[j])]);
  all.sort((a, b) => a[2] - b[2]);
  const chosen: [number, number][] = [];
  for (const [i, j] of all) {
    if (chosen.every(([u, v]) => u === i || u === j || v === i || v === j || !segCross(P[i], P[j], P[u], P[v]))) chosen.push([i, j]);
  }
  const edges = new Set(chosen.map(([u, v]) => edgeKey(u, v)));
  const tris: Tri[] = [];
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      if (!edges.has(edgeKey(i, j))) continue;
      for (let k = j + 1; k < n; k++) {
        if (!edges.has(edgeKey(i, k)) || !edges.has(edgeKey(j, k))) continue;
        if (P.some((q, m) => m !== i && m !== j && m !== k && inTri(q, P[i], P[j], P[k]))) continue;
        tris.push(orient(P[i], P[j], P[k]) > 0 ? [i, j, k] : [i, k, j]);
      }
    }
  return { tris, edges };
}

/** Celda de Voronoi del punto i recortada al rectángulo [x0,x1]×[y0,y1] (Sutherland-Hodgman con las mediatrices). */
export function voronoiCell(P: Vec2[], i: number, box: [number, number, number, number]): Vec2[] {
  const [x0, x1, y0, y1] = box;
  let poly: Vec2[] = [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];
  const p = P[i];
  for (let j = 0; j < P.length; j++) {
    if (j === i) continue;
    const q = P[j];
    // semiplano más cercano a p que a q: (x - m)·(q - p) <= 0
    const mx = (p[0] + q[0]) / 2;
    const my = (p[1] + q[1]) / 2;
    const nx = q[0] - p[0];
    const ny = q[1] - p[1];
    const f = (v: Vec2) => (v[0] - mx) * nx + (v[1] - my) * ny;
    const out: Vec2[] = [];
    for (let k = 0; k < poly.length; k++) {
      const a = poly[k];
      const b = poly[(k + 1) % poly.length];
      const fa = f(a);
      const fb = f(b);
      if (fa <= 0) out.push(a);
      if ((fa < 0 && fb > 0) || (fa > 0 && fb < 0)) {
        const t = fa / (fa - fb);
        out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
      }
    }
    poly = out;
    if (poly.length === 0) break;
  }
  return poly;
}

/** Árbol generador mínimo euclídeo (Kruskal sobre todas las aristas). */
export function emst(P: Vec2[]): { edges: [number, number][]; weight: number } {
  const n = P.length;
  const all: [number, number, number][] = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) all.push([i, j, dist(P[i], P[j])]);
  all.sort((a, b) => a[2] - b[2]);
  const parent = P.map((_, i) => i);
  const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  const edges: [number, number][] = [];
  let weight = 0;
  for (const [i, j, w] of all) {
    const a = find(i);
    const b = find(j);
    if (a !== b) {
      parent[a] = b;
      edges.push([i, j]);
      weight += w;
    }
  }
  return { edges, weight };
}

/** Arista al vecino más próximo de cada punto. */
export function nearestNeighbors(P: Vec2[]): [number, number][] {
  return P.map((p, i) => {
    let best = -1;
    let bd = Infinity;
    P.forEach((q, j) => {
      if (j !== i) {
        const d = dist(p, q);
        if (d < bd) {
          bd = d;
          best = j;
        }
      }
    });
    return [i, best] as [number, number];
  });
}
