import { rng } from '@/widgets/kit';

/* Utilidades de los interactivos de m10-l04 (búsqueda local y metaheurísticas). */

export type Rng = ReturnType<typeof rng>;

/* ------------------------------------------------------------------ */
/* Paisaje unidimensional                                              */
/* ------------------------------------------------------------------ */

export const NS = 200; // número de estados del paisaje discreto
export const STEP = 3; // vecindario: s ± 1, ..., s ± STEP (simétrico)
export const RIPPLE_WAVES = 14;

/** Interpolación suave (Catmull-Rom con extremos repetidos) por alturas equiespaciadas en [0, 1]. */
export function smoothBase(h: number[], x: number): number {
  const m = h.length - 1;
  const u = Math.min(m - 1e-9, Math.max(0, x * m));
  const k = Math.floor(u);
  const t = u - k;
  const p0 = h[Math.max(0, k - 1)];
  const p1 = h[k];
  const p2 = h[k + 1];
  const p3 = h[Math.min(m, k + 2)];
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
}

/** Energía E(s) = base suave + A · sin²(π · 14 · x): muchos mínimos locales sobre una forma global editable. */
export function landscape(handles: number[], ripple: number): number[] {
  const E: number[] = [];
  for (let s = 0; s < NS; s++) {
    const x = s / (NS - 1);
    const r = Math.sin(Math.PI * RIPPLE_WAVES * x);
    E.push(smoothBase(handles, x) + ripple * r * r);
  }
  return E;
}

/** Distribución de Boltzmann exacta π_T(s) ∝ exp(−E(s)/T). */
export function boltzmann(E: number[], T: number): number[] {
  const m = Math.min(...E);
  const w = E.map((e) => Math.exp(-(e - m) / T));
  const z = w.reduce((a, b) => a + b, 0);
  return w.map((x) => x / z);
}

/** Cuenca de atracción de cada estado bajo el descenso de mayor pendiente con el vecindario ±STEP. */
export function descentTarget(E: number[]): number[] {
  const tgt: number[] = new Array(E.length).fill(-1);
  const step = (s: number) => {
    let b = s;
    for (let d = -STEP; d <= STEP; d++) {
      const t = s + d;
      if (t >= 0 && t < E.length && E[t] < E[b]) b = t;
    }
    return b;
  };
  for (let s = 0; s < E.length; s++) {
    let c = s;
    for (let it = 0; it < 4 * E.length; it++) {
      const n = step(c);
      if (n === c) break;
      c = n;
    }
    tgt[s] = c;
  }
  return tgt;
}

/** Un paso de Metropolis con propuesta simétrica: salto uniforme en {±1, ..., ±STEP}; fuera del dominio se rechaza. */
export function metropolisStep(s: number, E: number[], T: number, r: Rng): number {
  const k = 1 + Math.floor(r.uniform() * STEP);
  const t = r.uniform() < 0.5 ? s - k : s + k;
  const u = r.uniform();
  if (t < 0 || t >= E.length) return s;
  const dE = E[t] - E[s];
  if (dE <= 0) return t;
  if (T <= 0) return s;
  return u < Math.exp(-dE / T) ? t : s;
}

/* ------------------------------------------------------------------ */
/* Ocho reinas                                                         */
/* ------------------------------------------------------------------ */

/** Número de pares de reinas que se atacan (una reina por columna; s[c] es su fila). */
export function queenConflicts(s: number[]): number {
  let h = 0;
  for (let i = 0; i < s.length; i++)
    for (let j = i + 1; j < s.length; j++) if (s[i] === s[j] || Math.abs(s[i] - s[j]) === j - i) h++;
  return h;
}

export interface QueensRun {
  final: number[];
  h: number;
  steps: number;
}

/**
 * Hill climbing de mayor pendiente para n reinas: en cada paso, el mejor de los n(n − 1) vecinos (mover una reina
 * dentro de su columna), con desempate aleatorio. Con maxSide > 0 admite hasta maxSide movimientos laterales seguidos.
 */
export function queensHC(n: number, r: Rng, maxSide = 0): QueensRun {
  const s = Array.from({ length: n }, () => Math.floor(r.uniform() * n));
  let cur = queenConflicts(s);
  let steps = 0;
  let side = 0;
  for (;;) {
    if (cur === 0) return { final: s, h: 0, steps };
    let bv = Infinity;
    let cands: [number, number][] = [];
    for (let c = 0; c < n; c++) {
      const old = s[c];
      for (let row = 0; row < n; row++) {
        if (row === old) continue;
        s[c] = row;
        const v = queenConflicts(s);
        if (v < bv) {
          bv = v;
          cands = [[c, row]];
        } else if (v === bv) cands.push([c, row]);
      }
      s[c] = old;
    }
    if (bv < cur || (bv === cur && side < maxSide)) {
      side = bv === cur ? side + 1 : 0;
      const [c, row] = cands[Math.floor(r.uniform() * cands.length)];
      s[c] = row;
      cur = bv;
      steps++;
    } else return { final: s, h: cur, steps };
  }
}

/* ------------------------------------------------------------------ */
/* Viajante con 2-opt                                                  */
/* ------------------------------------------------------------------ */

export type Pt = [number, number];

export const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function tourLength(t: number[], P: Pt[]): number {
  let L = 0;
  for (let k = 0; k < t.length; k++) L += dist(P[t[k]], P[t[(k + 1) % t.length]]);
  return L;
}

/** Cambio de longitud del movimiento 2-opt (i, j), i < j: quita (t_i, t_{i+1}) y (t_j, t_{j+1}), en O(1). */
export function delta2opt(t: number[], P: Pt[], i: number, j: number): number {
  const n = t.length;
  const a = P[t[i]];
  const b = P[t[i + 1]];
  const c = P[t[j]];
  const d = P[t[(j + 1) % n]];
  return dist(a, c) + dist(b, d) - dist(a, b) - dist(c, d);
}

/** Aplica el movimiento: invierte el tramo t_{i+1..j} (O(j − i)). */
export function apply2opt(t: number[], i: number, j: number): number[] {
  const out = t.slice();
  for (let a = i + 1, b = j; a < b; a++, b--) {
    const x = out[a];
    out[a] = out[b];
    out[b] = x;
  }
  return out;
}

export const validMove = (n: number, i: number, j: number) => j - i >= 2 && !(i === 0 && j === n - 1);

/** Número de pares de aristas del recorrido que se cruzan (en un óptimo local de 2-opt euclídeo no queda ninguno). */
export function crossings(t: number[], P: Pt[]): { count: number; edges: Set<number> } {
  const n = t.length;
  const edges = new Set<number>();
  let count = 0;
  const ccw = (a: Pt, b: Pt, c: Pt) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let i = 0; i < n; i++)
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const a = P[t[i]];
      const b = P[t[(i + 1) % n]];
      const c = P[t[j]];
      const d = P[t[(j + 1) % n]];
      const d1 = ccw(a, b, c);
      const d2 = ccw(a, b, d);
      const d3 = ccw(c, d, a);
      const d4 = ccw(c, d, b);
      if (d1 * d2 < 0 && d3 * d4 < 0) {
        count++;
        edges.add(i);
        edges.add(j);
      }
    }
  return { count, edges };
}

/** Clave canónica de un recorrido (independiente del punto de partida y del sentido), para detectar ciclos. */
export function tourKey(t: number[]): string {
  const n = t.length;
  const k = t.indexOf(0);
  const fwd: number[] = [];
  const bwd: number[] = [];
  for (let s = 0; s < n; s++) {
    fwd.push(t[(k + s) % n]);
    bwd.push(t[(k - s + n) % n]);
  }
  return (fwd[1] < bwd[1] ? fwd : bwd).join(',');
}

export const edgeKey = (u: number, v: number) => (u < v ? `${u}-${v}` : `${v}-${u}`);

export function randomCities(n: number, seed: number): Pt[] {
  const r = rng(seed);
  return Array.from({ length: n }, () => [0.04 + 0.92 * r.uniform(), 0.04 + 0.92 * r.uniform()] as Pt);
}

export function shuffled(n: number, r: Rng): number[] {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(r.uniform() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
