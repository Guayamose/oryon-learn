/*
  Utilidades compartidas por los interactivos de m01-l11 (permutaciones, paridad y conteo bajo simetría).
  Convención: una permutación de {0, …, n−1} es un array p con p[i] = σ(i) (notación de una línea, índices desde 0).
  En pantalla los elementos se muestran desde 1. La composición es de derecha a izquierda: (σ∘τ)(i) = σ(τ(i)).
*/
import { useEffect, useState } from 'react';

export type Perm = number[];

export const identity = (n: number): Perm => Array.from({ length: n }, (_, i) => i);

/** (σ∘τ)(i) = σ(τ(i)) */
export const compose = (s: Perm, t: Perm): Perm => t.map((ti) => s[ti]);

export function inverse(p: Perm): Perm {
  const q = new Array<number>(p.length);
  p.forEach((pi, i) => {
    q[pi] = i;
  });
  return q;
}

/** Ciclos disjuntos, cada uno empezando por su menor elemento y ordenados por ese elemento. Incluye los puntos fijos. */
export function cycles(p: Perm): number[][] {
  const seen = new Array<boolean>(p.length).fill(false);
  const out: number[][] = [];
  for (let i = 0; i < p.length; i++) {
    if (seen[i]) continue;
    const c: number[] = [];
    let j = i;
    while (!seen[j]) {
      seen[j] = true;
      c.push(j);
      j = p[j];
    }
    out.push(c);
  }
  return out;
}

/** Índice del ciclo al que pertenece cada elemento. */
export function cycleIndex(p: Perm): number[] {
  const idx = new Array<number>(p.length).fill(0);
  cycles(p).forEach((c, k) => c.forEach((i) => (idx[i] = k)));
  return idx;
}

export function inversions(p: Perm): number {
  let k = 0;
  for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) if (p[i] > p[j]) k++;
  return k;
}

export const sign = (p: Perm): 1 | -1 => ((p.length - cycles(p).length) % 2 === 0 ? 1 : -1);

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
export const lcm = (a: number, b: number) => (a / gcd(a, b)) * b;

export const order = (p: Perm) => cycles(p).reduce((m, c) => lcm(m, c.length), 1);

/** Tipo de ciclos en orden decreciente, por ejemplo [4, 2, 1]. */
export const cycleType = (p: Perm) => cycles(p).map((c) => c.length).sort((a, b) => b - a);

/** Notación de ciclos en TeX, desde 1; omite los puntos fijos salvo que todos lo sean. */
export function cycleTex(p: Perm, showFixed = false): string {
  const cs = cycles(p).filter((c) => showFixed || c.length > 1);
  if (cs.length === 0) return '\\operatorname{id}';
  return cs.map((c) => `(${c.map((i) => i + 1).join('\\,')})`).join('');
}

export function power(p: Perm, k: number): Perm {
  let r = identity(p.length);
  for (let i = 0; i < k; i++) r = compose(p, r);
  return r;
}

/** Permutación aleatoria uniforme (Fisher-Yates) con un generador uniforme en [0, 1). */
export function randomPerm(n: number, u: () => number): Perm {
  const a = identity(n);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(u() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Todas las permutaciones de {0, …, n−1} en orden lexicográfico. */
export function allPerms(n: number): Perm[] {
  const out: Perm[] = [];
  const rec = (pre: number[], rest: number[]) => {
    if (!rest.length) {
      out.push(pre);
      return;
    }
    rest.forEach((x, i) => rec([...pre, x], [...rest.slice(0, i), ...rest.slice(i + 1)]));
  };
  rec([], identity(n));
  return out;
}

/** Índice lexicográfico de una permutación (código de Lehmer). */
export function permRank(p: Perm): number {
  const n = p.length;
  let r = 0;
  for (let i = 0; i < n; i++) {
    let smaller = 0;
    for (let j = i + 1; j < n; j++) if (p[j] < p[i]) smaller++;
    r = r * (n - i) + smaller;
  }
  return r;
}

export const factorial = (n: number): number => (n <= 1 ? 1 : n * factorial(n - 1));

/* ------------------------------------------------------------------ */
/* Simetrías de un tablero n × n (grupo diédrico D4)                   */
/* ------------------------------------------------------------------ */

export interface Symmetry {
  key: string;
  /** nombre corto en TeX */
  tex: string;
  /** descripción para el lector */
  label: string;
  /** a dónde va la casilla (r, c) */
  map: (r: number, c: number, n: number) => [number, number];
  rotation: boolean;
}

export const D4: Symmetry[] = [
  { key: 'e', tex: 'e', label: 'identidad', map: (r, c) => [r, c], rotation: true },
  { key: 'r', tex: 'r', label: 'giro de 90° horario', map: (r, c, n) => [c, n - 1 - r], rotation: true },
  { key: 'r2', tex: 'r^2', label: 'giro de 180°', map: (r, c, n) => [n - 1 - r, n - 1 - c], rotation: true },
  { key: 'r3', tex: 'r^3', label: 'giro de 270° horario', map: (r, c, n) => [n - 1 - c, r], rotation: true },
  { key: 'v', tex: 's_{|}', label: 'reflexión vertical', map: (r, c, n) => [r, n - 1 - c], rotation: false },
  { key: 'h', tex: 's_{-}', label: 'reflexión horizontal', map: (r, c, n) => [n - 1 - r, c], rotation: false },
  { key: 'd', tex: 's_{\\diagdown}', label: 'reflexión diagonal', map: (r, c) => [c, r], rotation: false },
  { key: 'a', tex: 's_{\\diagup}', label: 'reflexión antidiagonal', map: (r, c, n) => [n - 1 - c, n - 1 - r], rotation: false },
];

/** La simetría como permutación de las n² casillas (índice r·n + c). */
export function cellPerm(g: Symmetry, n: number): Perm {
  const p: Perm = [];
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) {
      const [r2, c2] = g.map(r, c, n);
      p.push(r2 * n + c2);
    }
  return p;
}

/** Imagen de una coloración: la casilla g(x) recibe el color de x. */
export function applyToColoring(g: Symmetry, n: number, col: number[]): number[] {
  const p = cellPerm(g, n);
  const out = new Array<number>(col.length);
  col.forEach((v, i) => (out[p[i]] = v));
  return out;
}

/* ------------------------------------------------------------------ */
/* Puzle del 15                                                        */
/* ------------------------------------------------------------------ */

/** Tablero en orden de lectura: valores 1..15 y 0 para el hueco. */
export type Board15 = number[];

export const SOLVED15: Board15 = [...Array.from({ length: 15 }, (_, i) => i + 1), 0];
export const LOYD15: Board15 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 14, 0];

/** Inversiones entre las 15 fichas leídas por filas, ignorando el hueco. */
export function tileInversions(b: Board15): number {
  const t = b.filter((v) => v !== 0);
  return inversions(t);
}

/** Fila del hueco contada desde abajo (1 = última fila). */
export const blankRowFromBottom = (b: Board15) => 4 - Math.floor(b.indexOf(0) / 4);

/** Signo de la permutación de las 16 casillas (el hueco hace de ficha 16). */
export function sign16(b: Board15): 1 | -1 {
  const p = b.map((v) => (v === 0 ? 15 : v - 1));
  return sign(p);
}

/** Distancia de Manhattan del hueco a su casilla final (abajo a la derecha). */
export function blankDistance(b: Board15): number {
  const k = b.indexOf(0);
  return 3 - Math.floor(k / 4) + (3 - (k % 4));
}

/** Casillas del hueco adyacentes a k. */
export function neighbors(k: number): number[] {
  const r = Math.floor(k / 4);
  const c = k % 4;
  const out: number[] = [];
  if (r > 0) out.push(k - 4);
  if (r < 3) out.push(k + 4);
  if (c > 0) out.push(k - 1);
  if (c < 3) out.push(k + 1);
  return out;
}

/* ------------------------------------------------------------------ */
/* Varios                                                              */
/* ------------------------------------------------------------------ */

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const f = () => setReduced(mq.matches);
    f();
    mq.addEventListener?.('change', f);
    return () => mq.removeEventListener?.('change', f);
  }, []);
  return reduced;
}

/** Colores de los ciclos (tokens del sistema). Los puntos fijos usan --ink-3. */
export const CYCLE_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-5)', 'var(--viz-8)', 'var(--viz-4)', 'var(--viz-6)'];

/** Colores de las celdas de un tablero coloreado con k colores. */
export const BOARD_COLORS = ['var(--surface-2)', 'var(--viz-1)', 'var(--viz-2)'];
