/*
  Utilidades compartidas por los interactivos de m06-l04 (problemas convexos).
  - Geometría de un LP en el plano: recorte de semiplanos, vértices, resolución exacta y recorrido simplex.
  - MAXCUT: solver de la relajación SDP por vectores unitarios (método de mezcla), fuerza bruta, rotaciones 3D y
    muestreo de hiperplanos.
  - Ajuste de rectas en normas ℓ1, ℓ2 y ℓ∞ (soluciones exactas por enumeración de vértices).
*/
import { rng } from '@/widgets/kit';

export type Vec2 = [number, number];
export type Vec3 = [number, number, number];

/* ------------------------------------------------------------------ */
/* LP en el plano                                                      */
/* ------------------------------------------------------------------ */

/** Restricción n·x ≤ b con n unitario; p es un punto de la recta (asa de arrastre). */
export interface HalfPlane {
  n: Vec2;
  p: Vec2;
  on: boolean;
}

export const hpB = (h: HalfPlane) => h.n[0] * h.p[0] + h.n[1] * h.p[1];

/**
 * Semiplano a·x ≤ b a partir de coeficientes cualesquiera: normaliza y toma como punto (asa) la proyección sobre la
 * recta de `anchor` (por defecto, del origen).
 */
export function mkHalfPlane(ax: number, ay: number, b: number, on = true, anchor: Vec2 = [0, 0]): HalfPlane {
  const L = Math.hypot(ax, ay);
  const n: Vec2 = [ax / L, ay / L];
  const s = n[0] * anchor[0] + n[1] * anchor[1] - b / L;
  return { n, p: [anchor[0] - s * n[0], anchor[1] - s * n[1]], on };
}

/** Recorte de Sutherland-Hodgman de un polígono convexo contra n·x ≤ b. */
export function clipPolygon(poly: Vec2[], n: Vec2, b: number): Vec2[] {
  const out: Vec2[] = [];
  const m = poly.length;
  for (let i = 0; i < m; i++) {
    const A = poly[i];
    const B = poly[(i + 1) % m];
    const da = n[0] * A[0] + n[1] * A[1] - b;
    const db = n[0] * B[0] + n[1] * B[1] - b;
    if (da <= 1e-12) out.push(A);
    if ((da < -1e-12 && db > 1e-12) || (da > 1e-12 && db < -1e-12)) {
      const t = da / (da - db);
      out.push([A[0] + t * (B[0] - A[0]), A[1] + t * (B[1] - A[1])]);
    }
  }
  return out;
}

function dedupe(poly: Vec2[], tol = 1e-7): Vec2[] {
  const out: Vec2[] = [];
  for (const q of poly) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(q[0] - last[0], q[1] - last[1]) > tol) out.push(q);
  }
  if (out.length > 1) {
    const a = out[0];
    const z = out[out.length - 1];
    if (Math.hypot(a[0] - z[0], a[1] - z[1]) <= tol) out.pop();
  }
  return out;
}

/** Región factible recortada a la caja [-M, M]². Vacía si el LP es infactible. */
export function feasiblePolygon(hs: HalfPlane[], M: number): Vec2[] {
  let poly: Vec2[] = [[-M, -M], [M, -M], [M, M], [-M, M]];
  for (const h of hs) {
    if (!h.on) continue;
    poly = clipPolygon(poly, h.n, hpB(h));
    if (poly.length === 0) return [];
  }
  return dedupe(poly);
}

export interface LpSolution {
  status: 'optimal' | 'unbounded' | 'infeasible';
  /** valor óptimo de c·x (si es óptimo) */
  value: number;
  /** vértices óptimos (uno, o los dos extremos de una arista de óptimos) */
  opt: Vec2[];
  /** el conjunto óptimo es una semirrecta no acotada */
  optRay: boolean;
  /** vértices verdaderos de la región (sin los de la caja artificial) */
  vertices: Vec2[];
  /** polígono ordenado, recortado a una caja amplia (para dibujar) */
  region: Vec2[];
  bounded: boolean;
}

const BIG = 1e4;
const onBox = (q: Vec2, M: number) => Math.max(Math.abs(q[0]), Math.abs(q[1])) > M - 1e-6;

/** Resuelve min c·x sobre el poliedro de `hs` por enumeración de vértices, con detección de no acotación. */
export function solveLP(hs: HalfPlane[], c: Vec2): LpSolution {
  const poly = feasiblePolygon(hs, BIG);
  if (poly.length === 0) return { status: 'infeasible', value: NaN, opt: [], optRay: false, vertices: [], region: [], bounded: false };
  const val = (q: Vec2) => c[0] * q[0] + c[1] * q[1];
  const best = Math.min(...poly.map(val));
  const poly2 = feasiblePolygon(hs, 2 * BIG);
  const best2 = Math.min(...poly2.map(val));
  const vertices = poly.filter((q) => !onBox(q, BIG));
  const bounded = vertices.length === poly.length;
  if (best2 < best - 1e-6 * (1 + Math.abs(best))) {
    return { status: 'unbounded', value: -Infinity, opt: [], optRay: false, vertices, region: poly, bounded };
  }
  const tol = 1e-7 * (1 + Math.abs(best));
  const optAll = poly.filter((q) => val(q) <= best + tol);
  const opt = optAll.filter((q) => !onBox(q, BIG));
  return { status: 'optimal', value: best, opt, optRay: optAll.length > opt.length, vertices, region: poly, bounded };
}

/** Recorrido de tipo simplex en un polígono acotado: del peor vértice al mejor, siempre al vecino de menor coste. */
export function simplexPath(region: Vec2[], c: Vec2): Vec2[] {
  const n = region.length;
  if (n < 2) return region.slice();
  const val = (q: Vec2) => c[0] * q[0] + c[1] * q[1];
  let i = 0;
  for (let k = 1; k < n; k++) if (val(region[k]) > val(region[i]) + 1e-9) i = k;
  const path: Vec2[] = [region[i]];
  for (let guard = 0; guard < n + 2; guard++) {
    const a = region[(i + 1) % n];
    const b = region[(i + n - 1) % n];
    const cur = val(region[i]);
    const va = val(a);
    const vb = val(b);
    if (va >= cur - 1e-9 && vb >= cur - 1e-9) break;
    i = va < vb ? (i + 1) % n : (i + n - 1) % n;
    path.push(region[i]);
  }
  return path;
}

/** Número de restricciones activas en un punto. */
export function activeCount(hs: HalfPlane[], q: Vec2): number {
  return hs.filter((h) => h.on && Math.abs(h.n[0] * q[0] + h.n[1] * q[1] - hpB(h)) < 1e-6).length;
}

/* ------------------------------------------------------------------ */
/* Ajuste de rectas en ℓ1, ℓ2 y ℓ∞                                    */
/* ------------------------------------------------------------------ */

export interface LineFit {
  a: number; // pendiente
  b: number; // ordenada
  cost: number; // norma del residuo
  /** índices de los puntos con residuo activo (los que definen el vértice del LP) */
  active: number[];
}

const resid = (pts: Vec2[], a: number, b: number) => pts.map((p) => p[1] - a * p[0] - b);

export function fitL2(pts: Vec2[]): LineFit {
  const n = pts.length;
  const mx = pts.reduce((s, p) => s + p[0], 0) / n;
  const my = pts.reduce((s, p) => s + p[1], 0) / n;
  let sxx = 0;
  let sxy = 0;
  for (const p of pts) {
    sxx += (p[0] - mx) ** 2;
    sxy += (p[0] - mx) * (p[1] - my);
  }
  const a = sxx < 1e-12 ? 0 : sxy / sxx;
  const b = my - a * mx;
  return { a, b, cost: Math.sqrt(resid(pts, a, b).reduce((s, r) => s + r * r, 0)), active: [] };
}

/** ℓ1: el óptimo pasa por dos puntos (vértice del LP con 2 restricciones activas de las 2m). */
export function fitL1(pts: Vec2[]): LineFit {
  let best: LineFit | null = null;
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const dx = pts[j][0] - pts[i][0];
      if (Math.abs(dx) < 1e-9) continue;
      const a = (pts[j][1] - pts[i][1]) / dx;
      const b = pts[i][1] - a * pts[i][0];
      const cost = resid(pts, a, b).reduce((s, r) => s + Math.abs(r), 0);
      if (!best || cost < best.cost - 1e-12) best = { a, b, cost, active: [i, j] };
    }
  }
  return best ?? { a: 0, b: 0, cost: 0, active: [] };
}

/** ℓ∞: g(a) = (max u − min u)/2 con u_i = y_i − a x_i es convexa y lineal a trozos; el mínimo está en una pendiente de par. */
export function fitLinf(pts: Vec2[]): LineFit {
  let best: LineFit | null = null;
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const dx = pts[j][0] - pts[i][0];
      if (Math.abs(dx) < 1e-9) continue;
      const a = (pts[j][1] - pts[i][1]) / dx;
      const u = pts.map((p) => p[1] - a * p[0]);
      const hi = Math.max(...u);
      const lo = Math.min(...u);
      const cost = (hi - lo) / 2;
      if (!best || cost < best.cost - 1e-12) {
        const b = (hi + lo) / 2;
        const active = u.map((v, k) => (Math.abs(Math.abs(v - b) - cost) < 1e-7 ? k : -1)).filter((k) => k >= 0);
        best = { a, b, cost, active };
      }
    }
  }
  return best ?? { a: 0, b: 0, cost: 0, active: [] };
}

/* ------------------------------------------------------------------ */
/* MAXCUT: relajación SDP por vectores unitarios                       */
/* ------------------------------------------------------------------ */

export type Edge = [number, number];

export function adjacency(n: number, edges: Edge[]): number[][] {
  const W = Array.from({ length: n }, () => Array(n).fill(0) as number[]);
  for (const [i, j] of edges) {
    if (i === j) continue;
    W[i][j] = 1;
    W[j][i] = 1;
  }
  return W;
}

/** Valor del corte de las caras dadas por `side` (±1). */
export function cutValue(edges: Edge[], side: number[]): number {
  let c = 0;
  for (const [i, j] of edges) if (side[i] !== side[j]) c++;
  return c;
}

/** Óptimo exacto por fuerza bruta (n pequeño). */
export function bruteForceMaxCut(n: number, edges: Edge[]): { value: number; side: number[] } {
  let best = -1;
  let bestSide: number[] = Array(n).fill(1);
  for (let mask = 0; mask < 1 << (n - 1); mask++) {
    const side = Array.from({ length: n }, (_, i) => (i === n - 1 ? 1 : (mask >> i) & 1 ? -1 : 1));
    const v = cutValue(edges, side);
    if (v > best) {
      best = v;
      bestSide = side;
    }
  }
  return { value: best, side: bestSide };
}

/** Valor de la relajación: Σ_{ij ∈ E} (1 − v_i·v_j)/2. */
export function sdpObjective(edges: Edge[], V: number[][]): number {
  let s = 0;
  for (const [i, j] of edges) {
    let d = 0;
    for (let k = 0; k < V[i].length; k++) d += V[i][k] * V[j][k];
    s += (1 - d) / 2;
  }
  return s;
}

/**
 * Método de mezcla (Wang, Chang y Kolter): descenso por coordenadas sobre esferas, v_i ← −normalizado(Σ_j w_ij v_j).
 * Con dimensión ≥ √(2n) converge generalmente al óptimo global de la SDP; con varios reinicios es robusto.
 */
export function mixingSolve(n: number, edges: Edge[], dim: number, seed: number, restarts = 6, sweeps = 500): number[][] {
  const W = adjacency(n, edges);
  let best: number[][] = [];
  let bestVal = -Infinity;
  const r = rng(seed);
  for (let t = 0; t < restarts; t++) {
    const V = Array.from({ length: n }, () => {
      const v = Array.from({ length: dim }, () => r.normal());
      const L = Math.hypot(...v) || 1;
      return v.map((x) => x / L);
    });
    for (let s = 0; s < sweeps; s++) {
      let moved = 0;
      for (let i = 0; i < n; i++) {
        const g = Array(dim).fill(0) as number[];
        for (let j = 0; j < n; j++) {
          if (W[i][j] === 0) continue;
          for (let k = 0; k < dim; k++) g[k] += W[i][j] * V[j][k];
        }
        const L = Math.hypot(...g);
        if (L < 1e-12) continue;
        for (let k = 0; k < dim; k++) {
          const nv = -g[k] / L;
          moved += Math.abs(nv - V[i][k]);
          V[i][k] = nv;
        }
      }
      if (moved < 1e-12) break;
    }
    const val = sdpObjective(edges, V);
    if (val > bestVal + 1e-12) {
      bestVal = val;
      best = V.map((v) => v.slice());
    }
  }
  return best;
}

/** Autovectores de una simétrica 3×3 por Jacobi; devuelve columnas ordenadas por autovalor decreciente. */
export function eigSym3(A: number[][]): { values: number[]; vectors: number[][] } {
  const a = A.map((row) => row.slice());
  const v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 40; sweep++) {
    let off = 0;
    for (let p = 0; p < 3; p++) for (let q = p + 1; q < 3; q++) off += a[p][q] * a[p][q];
    if (off < 1e-22) break;
    for (let p = 0; p < 3; p++) {
      for (let q = p + 1; q < 3; q++) {
        if (Math.abs(a[p][q]) < 1e-30) continue;
        const th = (a[q][q] - a[p][p]) / (2 * a[p][q]);
        const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < 3; k++) {
          const akp = a[k][p];
          const akq = a[k][q];
          a[k][p] = c * akp - s * akq;
          a[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < 3; k++) {
          const apk = a[p][k];
          const aqk = a[q][k];
          a[p][k] = c * apk - s * aqk;
          a[q][k] = s * apk + c * aqk;
        }
        for (let k = 0; k < 3; k++) {
          const vkp = v[k][p];
          const vkq = v[k][q];
          v[k][p] = c * vkp - s * vkq;
          v[k][q] = s * vkp + c * vkq;
        }
      }
    }
  }
  const idx = [0, 1, 2].sort((i, j) => a[j][j] - a[i][i]);
  return { values: idx.map((i) => a[i][i]), vectors: idx.map((i) => [v[0][i], v[1][i], v[2][i]]) };
}

/**
 * Gira un conjunto de vectores de R³ a ejes principales: la mayor varianza en X (derecha), la segunda en Z (arriba)
 * y la menor en Y (profundidad). Así una solución plana, como la del pentágono, se ve de frente.
 */
export function alignPrincipal(V: number[][]): Vec3[] {
  const G = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const v of V) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) G[a][b] += v[a] * v[b];
  const { vectors } = eigSym3(G);
  const [e1, e2, e3] = vectors;
  const dot = (u: number[], w: number[]) => u[0] * w[0] + u[1] * w[1] + u[2] * w[2];
  return V.map((v) => [dot(v, e1), dot(v, e3), dot(v, e2)] as Vec3);
}

/** Proyección ortográfica: acimut `az` alrededor de Z y elevación `el`. depth > 0 significa hacia el observador. */
export function project(p: Vec3, az: number, el: number): { x: number; y: number; depth: number } {
  const x1 = p[0] * Math.cos(az) - p[1] * Math.sin(az);
  const y1 = p[0] * Math.sin(az) + p[1] * Math.cos(az);
  const y2 = y1 * Math.cos(el) - p[2] * Math.sin(el);
  const z2 = y1 * Math.sin(el) + p[2] * Math.cos(el);
  return { x: x1, y: z2, depth: -y2 };
}

/** Inversa de `project` para un punto del hemisferio visible, dado en el disco unidad de pantalla. */
export function unproject(sx: number, sy: number, az: number, el: number): Vec3 {
  const L = Math.hypot(sx, sy);
  if (L > 1) {
    sx /= L;
    sy /= L;
  }
  const d = Math.sqrt(Math.max(0, 1 - sx * sx - sy * sy));
  const y2 = -d;
  const z2 = sy;
  const x1 = sx;
  const y1 = y2 * Math.cos(el) + z2 * Math.sin(el);
  const z1 = -y2 * Math.sin(el) + z2 * Math.cos(el);
  return [x1 * Math.cos(az) + y1 * Math.sin(az), -x1 * Math.sin(az) + y1 * Math.cos(az), z1];
}

export const dot3 = (a: Vec3 | number[], b: Vec3 | number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross3 = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit3 = (a: Vec3): Vec3 => {
  const L = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / L, a[1] / L, a[2] / L];
};

/** Base ortonormal del plano perpendicular a r. */
export function planeBasis(r: Vec3): [Vec3, Vec3] {
  const h: Vec3 = Math.abs(r[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0];
  const e1 = unit3(cross3(r, h));
  const e2 = cross3(r, e1);
  return [e1, e2];
}

/** Probabilidad exacta de que el hiperplano aleatorio separe i y j: θ_ij/π. */
export function cutProb(a: number[], b: number[]): number {
  const d = Math.max(-1, Math.min(1, dot3(a, b)));
  return Math.acos(d) / Math.PI;
}

/** Plantillas de grafos pequeños (n ≤ 6). */
export const GRAPHS: Record<string, { label: string; n: number; edges: Edge[] }> = {
  c5: { label: 'Pentágono C5', n: 5, edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0]] },
  k4: { label: 'Completo K4', n: 4, edges: [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]] },
  k33: {
    label: 'Bipartito K3,3',
    n: 6,
    edges: [[0, 1], [0, 3], [0, 5], [2, 1], [2, 3], [2, 5], [4, 1], [4, 3], [4, 5]],
  },
  prism: {
    label: 'Prisma triangular',
    n: 6,
    edges: [[0, 1], [1, 2], [2, 0], [3, 4], [4, 5], [5, 3], [0, 3], [1, 4], [2, 5]],
  },
  wheel: {
    label: 'Rueda con 5 radios',
    n: 6,
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [5, 0], [5, 1], [5, 2], [5, 3], [5, 4]],
  },
  triangle: { label: 'Triángulo', n: 3, edges: [[0, 1], [1, 2], [2, 0]] },
};
