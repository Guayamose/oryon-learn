// Utilidades compartidas por los interactivos de m01-l13 (funciones generatrices).
import { createElement, Fragment, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { usePlot, type Vec2 } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/** Número con signo menos tipográfico. */
export function num(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'n/d';
  const s = Math.abs(x) >= 1e6 || (Math.abs(x) < 1e-3 && x !== 0) ? x.toExponential(digits).replace('e+', 'e') : x.toFixed(digits);
  return s.startsWith('-') ? `−${s.slice(1)}` : s;
}

/** Entero grande con separador fino de miles. */
export function big(n: bigint | number): string {
  const s = n.toString();
  const neg = s.startsWith('-');
  const d = neg ? s.slice(1) : s;
  const out = d.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return neg ? `−${out}` : out;
}

/** Coordenada de SVG redondeada a centésimas (servidor y navegador coinciden). */
export const px = (x: number) => Math.round(x * 100) / 100;

export function useMounted(): boolean {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

export function ClientOnly({ children, minHeight = 0 }: { children: ReactNode; minHeight?: number }) {
  const mounted = useMounted();
  return mounted ? createElement(Fragment, null, children) : createElement('div', { style: { minHeight } });
}

export const prefersReducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Texto SVG dentro de un Plot, con halo del color de la superficie para que se lea sobre cualquier fondo. */
export function PlotText({ at, children, anchor = 'middle', offset = [0, 0], style }: { at: Vec2; children: string; anchor?: 'start' | 'middle' | 'end'; offset?: Vec2; style?: CSSProperties }) {
  const { sx, sy } = usePlot();
  return createElement(
    'text',
    {
      x: px(sx(at[0]) + offset[0]),
      y: px(sy(at[1]) + offset[1]),
      textAnchor: anchor,
      dominantBaseline: 'middle',
      style: { ...svgText, ...style },
    },
    children,
  );
}

export const svgText: CSSProperties = {
  fill: 'var(--ink-2)',
  fontFamily: 'var(--font-sans)',
  fontSize: 12,
  fontWeight: 600,
  fontVariantNumeric: 'tabular-nums',
  paintOrder: 'stroke',
  stroke: 'var(--viz-surface)',
  strokeWidth: 3,
  strokeLinejoin: 'round',
  pointerEvents: 'none',
};

/* ------------------------------------------------------------------ */
/* Series truncadas con enteros exactos (BigInt)                       */
/* ------------------------------------------------------------------ */

export type Series = bigint[];

export const zeros = (N: number): Series => Array.from({ length: N + 1 }, () => 0n);

/** Producto truncado en grado N: convolución de coeficientes. */
export function mul(a: Series, b: Series, N: number): Series {
  const c = zeros(N);
  for (let i = 0; i <= N && i < a.length; i++) {
    if (a[i] === 0n) continue;
    for (let j = 0; i + j <= N && j < b.length; j++) c[i + j] += a[i] * b[j];
  }
  return c;
}

/** 1/(1 − A) para A con A(0) = 0: c_n = Σ_{k≥1} a_k c_{n−k}. */
export function seqOf(a: Series, N: number): Series {
  const c = zeros(N);
  c[0] = 1n;
  for (let n = 1; n <= N; n++) {
    let s = 0n;
    for (let k = 1; k <= n && k < a.length; k++) s += a[k] * c[n - k];
    c[n] = s;
  }
  return c;
}

/** Π_k (1 − x^k)^(−a_k): multiconjuntos (cada factor geométrico, aplicado a_k veces). */
export function msetOf(a: Series, N: number): Series {
  let c = zeros(N);
  c[0] = 1n;
  for (let k = 1; k <= N && k < a.length; k++) {
    for (let r = 0n; r < a[k]; r++) {
      // multiplicar por 1/(1 − x^k): c_n += c_{n−k}, de menor a mayor
      const d = [...c];
      for (let n = k; n <= N; n++) d[n] += d[n - k];
      c = d;
    }
  }
  return c;
}

/** Π_k (1 + x^k)^(a_k): conjuntos (cada pieza, como mucho una vez). */
export function psetOf(a: Series, N: number): Series {
  let c = zeros(N);
  c[0] = 1n;
  for (let k = 1; k <= N && k < a.length; k++) {
    for (let r = 0n; r < a[k]; r++) {
      const d = [...c];
      for (let n = N; n >= k; n--) d[n] += d[n - k];
      c = d;
    }
  }
  return c;
}

/* ------------------------------------------------------------------ */
/* Enumeración de objetos (para comparar con los coeficientes)         */
/* ------------------------------------------------------------------ */

/** Una pieza: talla y color (índice entre las a_k variantes de esa talla). */
export interface Piece {
  size: number;
  color: number;
}

/**
 * Enumera hasta `limit` objetos de talla n. kinds[k] = número de variantes de la talla k.
 * SEQ: sucesiones ordenadas; MSET: multiconjuntos (orden canónico no creciente); SET: sin repetir pieza.
 */
export function enumerate(cons: 'SEQ' | 'MSET' | 'SET', kinds: number[], n: number, limit = 400): Piece[][] {
  const pieces: Piece[] = [];
  for (let k = kinds.length - 1; k >= 1; k--) for (let c = 0; c < kinds[k]; c++) pieces.push({ size: k, color: c });
  const out: Piece[][] = [];
  const cur: Piece[] = [];
  const rec = (rest: number, start: number) => {
    if (out.length >= limit) return;
    if (rest === 0) {
      out.push([...cur]);
      return;
    }
    if (cons === 'SEQ') {
      // en orden: las piezas grandes primero, para que el listado empiece por las tallas largas como en el texto
      for (let i = pieces.length - 1; i >= 0; i--) {
        const p = pieces[i];
        if (p.size <= rest) {
          cur.push(p);
          rec(rest - p.size, 0);
          cur.pop();
        }
      }
    } else {
      for (let i = start; i < pieces.length; i++) {
        const p = pieces[i];
        if (p.size <= rest) {
          cur.push(p);
          rec(rest - p.size, cons === 'MSET' ? i : i + 1);
          cur.pop();
        }
      }
    }
  };
  rec(n, 0);
  return out;
}

/* ------------------------------------------------------------------ */
/* Catalan: caminos de Dyck, árboles binarios y triangulaciones        */
/* ------------------------------------------------------------------ */

export type Word = string; // 'U' y 'D'

/** Todas las palabras de Dyck de semilongitud n en orden lexicográfico (U < D). */
export function dyckWords(n: number): Word[] {
  const out: Word[] = [];
  const rec = (s: string, up: number, h: number) => {
    if (s.length === 2 * n) {
      out.push(s);
      return;
    }
    if (up < n) rec(s + 'U', up + 1, h + 1);
    if (h > 0) rec(s + 'D', up, h - 1);
  };
  rec('', 0, 0);
  return out;
}

/** match[i] = posición del paso emparejado con i. */
export function matching(w: Word): number[] {
  const m = Array(w.length).fill(-1);
  const st: number[] = [];
  for (let i = 0; i < w.length; i++) {
    if (w[i] === 'U') st.push(i);
    else {
      const j = st.pop()!;
      m[i] = j;
      m[j] = i;
    }
  }
  return m;
}

export interface TNode {
  id: number; // posición de su U en la palabra
  L: TNode | null;
  R: TNode | null;
}

/** Descomposición por primer retorno: w = U w_L D w_R  ↔  nodo(L, R). */
export function wordToTree(w: Word, offset = 0, m = matching(w)): TNode | null {
  return parse(w, offset, offset + w.length, m);
}
function parse(w: Word, a: number, b: number, m: number[]): TNode | null {
  if (a >= b) return null;
  const j = m[a];
  return { id: a, L: parse(w, a + 1, j, m), R: parse(w, j + 1, b, m) };
}

export function treeToWord(t: TNode | null): Word {
  return t ? 'U' + treeToWord(t.L) + 'D' + treeToWord(t.R) : '';
}

export const size = (t: TNode | null): number => (t ? 1 + size(t.L) + size(t.R) : 0);

/**
 * Rota el nodo con id `x` hacia arriba (con su padre). Devuelve la palabra nueva y la nueva posición de x,
 * o null si x es la raíz. En la triangulación es voltear la diagonal que x comparte con su padre.
 */
export function rotateUp(w: Word, x: number): { word: Word; focus: number } | null {
  const root = wordToTree(w);
  const clone = (t: TNode | null): TNode | null => (t ? { id: t.id, L: clone(t.L), R: clone(t.R) } : null);
  const r = clone(root);
  const MARK = -1;
  let done = false;
  const rec = (t: TNode | null): TNode | null => {
    if (!t || done) return t;
    if (t.L && t.L.id === x) {
      done = true;
      const c = t.L; // p(c(A, B), C) -> c(A, p(B, C))
      const p: TNode = { id: t.id, L: c.R, R: t.R };
      return { id: MARK, L: c.L, R: p };
    }
    if (t.R && t.R.id === x) {
      done = true;
      const c = t.R; // p(A, c(B, C)) -> c(p(A, B), C)
      const p: TNode = { id: t.id, L: t.L, R: c.L };
      return { id: MARK, L: p, R: c.R };
    }
    t.L = rec(t.L);
    t.R = rec(t.R);
    return t;
  };
  const nr = rec(r);
  if (!done) return null;
  // reconstruye la palabra y localiza x (marcado)
  let pos = 0;
  let focus = 0;
  const enc = (t: TNode | null): string => {
    if (!t) return '';
    if (t.id === MARK) focus = pos;
    pos += 1;
    const l = enc(t.L);
    pos += 1;
    const rr = enc(t.R);
    return 'U' + l + 'D' + rr;
  };
  const word = enc(nr);
  return { word, focus };
}

/** Triángulo de cada nodo en el polígono de vértices 0..n+1, con la base (0, n+1) como lado raíz. */
export interface Tri {
  id: number;
  i: number;
  k: number;
  j: number;
  parent: number | null;
  depth: number;
}
export function triangles(t: TNode | null, n: number): Tri[] {
  const out: Tri[] = [];
  const rec = (node: TNode | null, i: number, j: number, parent: number | null, depth: number) => {
    if (!node) return;
    const k = i + size(node.L) + 1;
    out.push({ id: node.id, i, k, j, parent, depth });
    rec(node.L, i, k, node.id, depth + 1);
    rec(node.R, k, j, node.id, depth + 1);
  };
  rec(t, 0, n + 1, null, 0);
  return out;
}

/** Ids de los nodos de un subárbol. */
export function subtreeIds(t: TNode | null, acc: Set<number> = new Set()): Set<number> {
  if (!t) return acc;
  acc.add(t.id);
  subtreeIds(t.L, acc);
  subtreeIds(t.R, acc);
  return acc;
}

export function findNode(t: TNode | null, id: number): TNode | null {
  if (!t) return null;
  if (t.id === id) return t;
  return findNode(t.L, id) ?? findNode(t.R, id);
}

export function binom(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
}
export const catalanNum = (n: number) => binom(2 * n, n) / (n + 1);

/* ------------------------------------------------------------------ */
/* Particiones de enteros                                              */
/* ------------------------------------------------------------------ */

/** Particiones de n en orden lexicográfico inverso (de [n] a [1,1,...,1]). */
export function partitions(n: number, maxPart = n): number[][] {
  if (n === 0) return [[]];
  const out: number[][] = [];
  for (let k = Math.min(n, maxPart); k >= 1; k--) for (const p of partitions(n - k, k)) out.push([k, ...p]);
  return out;
}

export function conjugate(l: number[]): number[] {
  const c: number[] = [];
  for (let j = 0; j < (l[0] ?? 0); j++) c.push(l.filter((x) => x > j).length);
  return c;
}

/** Lado del cuadrado de Durfee: el mayor d con λ_d ≥ d. */
export const durfee = (l: number[]) => l.filter((x, i) => x >= i + 1).length;

export const isDistinct = (l: number[]) => l.every((x, i) => i === 0 || l[i - 1] > x);

/** Parte impar m y exponente e de d = 2^e · m. */
export function oddPart(d: number): { m: number; e: number } {
  let e = 0;
  while (d % 2 === 0) {
    d /= 2;
    e++;
  }
  return { m: d, e };
}

/** Un paso de Glaisher: cada parte par se parte en dos mitades. Devuelve la partición ordenada. */
export function halveEvens(l: number[]): number[] {
  const out: number[] = [];
  for (const x of l) {
    if (x % 2 === 0) out.push(x / 2, x / 2);
    else out.push(x);
  }
  return out.sort((a, b) => b - a);
}

/* ------------------------------------------------------------------ */
/* Complejos                                                           */
/* ------------------------------------------------------------------ */

export type C = [number, number];
export const cadd = (a: C, b: C): C => [a[0] + b[0], a[1] + b[1]];
export const csub = (a: C, b: C): C => [a[0] - b[0], a[1] - b[1]];
export const cmul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
export const cdiv = (a: C, b: C): C => {
  const d = b[0] * b[0] + b[1] * b[1];
  return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
};
export const cabs = (a: C) => Math.hypot(a[0], a[1]);
/** Raíz cuadrada principal (corte en el semieje real negativo). */
export function csqrt(z: C): C {
  const r = cabs(z);
  const re = Math.sqrt(Math.max(0, (r + z[0]) / 2));
  let im = Math.sqrt(Math.max(0, (r - z[0]) / 2));
  if (z[1] < 0) im = -im;
  return [re, im];
}
export function cpow(z: C, n: number): C {
  const r = cabs(z) ** n;
  const t = Math.atan2(z[1], z[0]) * n;
  return [r * Math.cos(t), r * Math.sin(t)];
}
