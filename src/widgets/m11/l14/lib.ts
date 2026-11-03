/*
  Utilidades compartidas por los interactivos de m11-l14 (árboles de decisión: CART desde cero).
  Contiene: impurezas binarias, los modelos explícitos que generan los datos de las figuras (con su probabilidad
  condicional η(x), que permite calcular riesgos exactos), un CART en 2D con barrido ordenado (el mismo algoritmo que
  la celda «El árbol con nodos en arrays» de la lección), crecimiento en profundidad y por el mejor primero, la poda por
  eslabón más débil con R(t) = (n_t/n)·Gini(t) como scikit-learn, la disposición de un árbol para dibujarlo y
  utilidades de color y texto SVG. Todo es determinista: la aleatoriedad sale de rng(seed) del kit.
*/
import { createElement as h, type CSSProperties, type ReactNode } from 'react';
import { rng as kitRng } from '@/widgets/kit';

export { useNarrow, useWidth, num, pct, r2, clamp } from '@/widgets/kit';
export type Rng = ReturnType<typeof kitRng>;
export const makeRng = kitRng;

const p2 = (x: number) => Math.round(x * 100) / 100;

/** Número con signo menos tipográfico. */
export const sn = (x: number, digits = 2) => {
  const s = x.toFixed(digits);
  return s.startsWith('-') && Number(s) !== 0 ? `−${s.slice(1)}` : s.replace(/^-/, '');
};

/* ------------------------------------------------------------------ */
/* Estilos y texto SVG                                                 */
/* ------------------------------------------------------------------ */

export const panelTitle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ink-2)',
  margin: '0.1rem 0 0.25rem 0.25rem',
  lineHeight: 1.35,
};

export const TXT: CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' };

/** Texto SVG con halo del color de fondo. */
export function SvgText({
  x,
  y,
  children,
  anchor = 'start',
  color = 'var(--ink-2)',
  size = 11,
  weight = 600,
  halo = true,
}: {
  x: number;
  y: number;
  children: ReactNode;
  anchor?: 'start' | 'middle' | 'end';
  color?: string;
  size?: number;
  weight?: number;
  halo?: boolean;
}) {
  return h(
    'text',
    {
      x: p2(x),
      y: p2(y),
      textAnchor: anchor,
      style: {
        ...TXT,
        fontSize: size,
        fontWeight: weight,
        fill: color,
        ...(halo ? { paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3, strokeLinejoin: 'round' } : {}),
        pointerEvents: 'none',
      },
    },
    children,
  );
}

/** Colores de las dos clases (los mismos en todas las figuras de la lección). */
export const CLASS_COLOR = ['var(--viz-1)', 'var(--viz-2)'];

/** Convierte '#rrggbb' o 'rgb(r, g, b)' en [r, g, b]. */
export function parseColor(c: string): [number, number, number] {
  const s = c.trim();
  if (s.startsWith('#')) {
    const hex = s.length === 4 ? s.slice(1).split('').map((ch) => ch + ch).join('') : s.slice(1, 7);
    return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
  }
  const m = s.match(/[\d.]+/g);
  if (m && m.length >= 3) return [Number(m[0]), Number(m[1]), Number(m[2])];
  return [128, 128, 128];
}

/** Mezcla a sobre b con peso t ∈ [0, 1]. */
export const mix = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [
  Math.round(b[0] + (a[0] - b[0]) * t),
  Math.round(b[1] + (a[1] - b[1]) * t),
  Math.round(b[2] + (a[2] - b[2]) * t),
];

/* ------------------------------------------------------------------ */
/* Impurezas de un nodo binario con proporción p de la clase 1         */
/* ------------------------------------------------------------------ */

export const errImp = (p: number) => Math.min(p, 1 - p);
export const giniImp = (p: number) => 2 * p * (1 - p);
export const entImp = (p: number) => (p <= 0 || p >= 1 ? 0 : -(p * Math.log2(p) + (1 - p) * Math.log2(1 - p)));
export type Crit = 'gini' | 'entropy' | 'error';
export const impOf = (crit: Crit, p: number) => (crit === 'gini' ? giniImp(p) : crit === 'entropy' ? entImp(p) : errImp(p));

/* ------------------------------------------------------------------ */
/* Modelos explícitos de datos en [0, 1]²                              */
/* ------------------------------------------------------------------ */

export type Pt = { x: number; y: number; c: number };
export type ModelKey = 'L' | 'xor' | 'diag';

/** η(x) = P(Y = 1 | X = x) de cada modelo. */
export const ETA: Record<ModelKey, (x: number, y: number) => number> = {
  // una «L» invertida: clase 1 arriba a la derecha y en una esquina de arriba a la izquierda
  L: (x, y) => ((x > 0.45 && y > 0.35) || (x < 0.25 && y > 0.75) ? 0.9 : 0.1),
  // o exclusivo: ningún corte aislado ayuda, dos niveles lo resuelven
  xor: (x, y) => ((x > 0.5) !== (y > 0.5) ? 0.9 : 0.1),
  // frontera diagonal x1 + x2 = 1: los árboles la aproximan con escaleras
  diag: (x, y) => (x + y > 1 ? 0.9 : 0.1),
};

/** n puntos uniformes en [0, 1]² con etiqueta Y ~ Bernoulli(η(x)). */
export function sampleModel(model: ModelKey, n: number, seed: number): Pt[] {
  const g = makeRng(seed);
  const eta = ETA[model];
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const x = g.uniform();
    const y = g.uniform();
    out.push({ x, y, c: g.uniform() < eta(x, y) ? 1 : 0 });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* CART en 2D                                                          */
/* ------------------------------------------------------------------ */

export type Box = [number, number, number, number]; // x0, x1, y0, y1

export interface TNode {
  idx: number[]; // índices de los puntos del nodo
  n: number;
  n1: number; // puntos de la clase 1
  imp: number; // Gini del nodo
  f: -1 | 0 | 1; // variable del corte (−1 si es hoja)
  t: number; // umbral: a la izquierda si x_f ≤ t
  l: number;
  r: number;
  depth: number;
  box: Box;
}

export const coord = (p: Pt, f: 0 | 1) => (f === 0 ? p.x : p.y);

export interface SweepResult {
  t: number; // umbral del mejor corte (punto medio)
  gain: number; // reducción de impureza i(t) − (n_L i_L + n_R i_R)/n, en el nodo
  curve: { t: number; g: number }[]; // ganancia en cada umbral candidato válido
}

/**
 * Barrido ordenado de la variable f en el nodo con puntos idx: ordena una vez y actualiza los recuentos de la
 * izquierda y la derecha en O(1) por paso. Umbrales en el punto medio entre valores consecutivos distintos.
 */
export function sweepNode(pts: Pt[], idx: number[], f: 0 | 1, crit: Crit = 'gini', minLeaf = 1): SweepResult {
  const m = idx.length;
  const ord = [...idx].sort((a, b) => coord(pts[a], f) - coord(pts[b], f) || a - b);
  let n1tot = 0;
  for (const i of ord) n1tot += pts[i].c;
  const parent = impOf(crit, m ? n1tot / m : 0);
  let nl = 0;
  let n1l = 0;
  let best: SweepResult = { t: NaN, gain: -Infinity, curve: [] };
  for (let k = 0; k < m - 1; k++) {
    nl++;
    n1l += pts[ord[k]].c;
    const a = coord(pts[ord[k]], f);
    const b = coord(pts[ord[k + 1]], f);
    if (!(b > a) || nl < minLeaf || m - nl < minLeaf) continue;
    const nr = m - nl;
    const child = (nl * impOf(crit, n1l / nl) + nr * impOf(crit, (n1tot - n1l) / nr)) / m;
    const g = parent - child;
    const t = a / 2 + b / 2;
    best.curve.push({ t, g });
    if (g > best.gain + 1e-12) best = { ...best, t, gain: g };
  }
  return best;
}

export function makeNode(pts: Pt[], idx: number[], depth: number, box: Box): TNode {
  let n1 = 0;
  for (const i of idx) n1 += pts[i].c;
  const n = idx.length;
  return { idx, n, n1, imp: n ? giniImp(n1 / n) : 0, f: -1, t: NaN, l: -1, r: -1, depth, box };
}

/** Divide el nodo k del árbol (in situ) por x_f ≤ t y devuelve los índices de los dos hijos. */
export function splitNode(nodes: TNode[], pts: Pt[], k: number, f: 0 | 1, t: number): [number, number] {
  const nd = nodes[k];
  const L = nd.idx.filter((i) => coord(pts[i], f) <= t);
  const R = nd.idx.filter((i) => coord(pts[i], f) > t);
  const [x0, x1, y0, y1] = nd.box;
  const bl: Box = f === 0 ? [x0, t, y0, y1] : [x0, x1, y0, t];
  const br: Box = f === 0 ? [t, x1, y0, y1] : [x0, x1, t, y1];
  nodes.push(makeNode(pts, L, nd.depth + 1, bl));
  nodes.push(makeNode(pts, R, nd.depth + 1, br));
  nd.f = f;
  nd.t = t;
  nd.l = nodes.length - 2;
  nd.r = nodes.length - 1;
  return [nd.l, nd.r];
}

/** Mejor corte del nodo entre las dos variables (empate: x₁). */
export function bestSplit(pts: Pt[], idx: number[], minLeaf = 1, crit: Crit = 'gini'): { f: 0 | 1; t: number; gain: number } | null {
  const a = sweepNode(pts, idx, 0, crit, minLeaf);
  const b = sweepNode(pts, idx, 1, crit, minLeaf);
  if (!isFinite(a.gain) && !isFinite(b.gain)) return null;
  return b.gain > a.gain + 1e-12 ? { f: 1, t: b.t, gain: b.gain } : { f: 0, t: a.t, gain: a.gain };
}

/** CART en profundidad, como scikit-learn: corta mientras haya un corte válido y el nodo no sea puro. */
export function growCART(pts: Pt[], idx: number[], { maxDepth = 99, minLeaf = 1 } = {}): TNode[] {
  const nodes: TNode[] = [makeNode(pts, idx, 0, [0, 1, 0, 1])];
  const stack = [0];
  while (stack.length) {
    const k = stack.pop()!;
    const nd = nodes[k];
    if (nd.depth >= maxDepth || nd.n < 2 * minLeaf || nd.n1 === 0 || nd.n1 === nd.n) continue;
    const s = bestSplit(pts, nd.idx, minLeaf);
    if (!s) continue;
    const [l, r] = splitNode(nodes, pts, k, s.f, s.t);
    stack.push(r, l);
  }
  return nodes;
}

/** CART por el mejor primero (como max_leaf_nodes): parte siempre la hoja con mayor ganancia ponderada. */
export function growBestFirst(pts: Pt[], idx: number[], nLeaves: number): TNode[] {
  const nodes: TNode[] = [makeNode(pts, idx, 0, [0, 1, 0, 1])];
  const N = idx.length;
  let leaves = 1;
  while (leaves < nLeaves) {
    let bestK = -1;
    let best: { f: 0 | 1; t: number; gain: number } | null = null;
    let bestW = -Infinity;
    nodes.forEach((nd, k) => {
      if (nd.f !== -1 || nd.n < 2 || nd.n1 === 0 || nd.n1 === nd.n) return;
      const s = bestSplit(pts, nd.idx);
      if (!s) return;
      const w = (nd.n / N) * s.gain;
      if (w > bestW + 1e-12) {
        bestW = w;
        bestK = k;
        best = s;
      }
    });
    if (bestK < 0 || !best) break;
    const s = best as { f: 0 | 1; t: number; gain: number };
    splitNode(nodes, pts, bestK, s.f, s.t);
    leaves++;
  }
  return nodes;
}

export const isLeaf = (nd: TNode) => nd.f === -1;

/** Hoja que contiene (x, y). `cut[k]` = true trata el nodo k como hoja (subárbol podado). */
export function leafAt(nodes: TNode[], x: number, y: number, cut?: ArrayLike<number | boolean>): number {
  let k = 0;
  while (nodes[k].f !== -1 && !(cut && cut[k])) {
    const nd = nodes[k];
    k = (nd.f === 0 ? x : y) <= nd.t ? nd.l : nd.r;
  }
  return k;
}

/** Clase mayoritaria de un nodo (empate: clase 0, como argmax). */
export const majority = (nd: TNode) => (nd.n1 * 2 > nd.n ? 1 : 0);

/** Hojas (índices) del árbol, opcionalmente podado. */
export function leavesOf(nodes: TNode[], cut?: ArrayLike<number | boolean>): number[] {
  const out: number[] = [];
  const st = [0];
  while (st.length) {
    const k = st.pop()!;
    if (nodes[k].f === -1 || (cut && cut[k])) out.push(k);
    else st.push(nodes[k].r, nodes[k].l);
  }
  return out;
}

/** Gini ponderada total Σ (n_m / n) G_m y error de entrenamiento del árbol (podado o no). */
export function treeStats(nodes: TNode[], cut?: ArrayLike<number | boolean>) {
  const N = nodes[0].n;
  let gini = 0;
  let err = 0;
  for (const k of leavesOf(nodes, cut)) {
    const nd = nodes[k];
    gini += (nd.n / N) * nd.imp;
    err += Math.min(nd.n1, nd.n - nd.n1);
  }
  return { gini, err: err / N, leaves: leavesOf(nodes, cut).length };
}

/** Riesgo exacto (error de clasificación esperado) del árbol bajo el modelo η, integrando en una rejilla G×G. */
export function exactRisk(nodes: TNode[], eta: (x: number, y: number) => number, G = 120, cut?: ArrayLike<number | boolean>): number {
  let s = 0;
  for (let i = 0; i < G; i++)
    for (let j = 0; j < G; j++) {
      const x = (i + 0.5) / G;
      const y = (j + 0.5) / G;
      const e = eta(x, y);
      s += majority(nodes[leafAt(nodes, x, y, cut)]) === 1 ? 1 - e : e;
    }
  return s / (G * G);
}

/* ------------------------------------------------------------------ */
/* Poda por coste-complejidad                                          */
/* ------------------------------------------------------------------ */

export interface PruneStep {
  alpha: number; // α a partir del cual este subárbol es el óptimo
  cut: Uint8Array; // cut[k] = 1 si el nodo interno k se ha convertido en hoja
  R: number; // R(T) = Σ_hojas (n_t/n) Gini(t)
  leaves: number;
  next: number; // nodo que se poda en el paso siguiente (eslabón más débil), −1 al final
}

/** Secuencia de subárboles anidados por eslabón más débil, con R(t) = (n_t/n)·Gini(t) como scikit-learn. */
export function pruneSequence(nodes: TNode[]): PruneStep[] {
  const N = nodes[0].n;
  const Rn = nodes.map((nd) => (nd.n / N) * nd.imp);
  const parent = new Int32Array(nodes.length).fill(-1);
  nodes.forEach((nd, k) => {
    if (nd.f !== -1) {
      parent[nd.l] = k;
      parent[nd.r] = k;
    }
  });
  const cut = new Uint8Array(nodes.length);
  const steps: PruneStep[] = [];
  let alpha = 0;
  for (;;) {
    const leaves = leavesOf(nodes, cut);
    const nLeaf = new Float64Array(nodes.length);
    const Rb = new Float64Array(nodes.length);
    for (const l of leaves) {
      let a = parent[l];
      while (a >= 0) {
        nLeaf[a] += 1;
        Rb[a] += Rn[l];
        a = parent[a];
      }
    }
    let best = -1;
    let gBest = Infinity;
    nodes.forEach((nd, k) => {
      if (nd.f === -1 || nLeaf[k] < 2) return;
      // solo nodos internos del subárbol actual: los que tienen hojas vivas por debajo y no están cortados
      if (cut[k]) return;
      let a = parent[k];
      while (a >= 0) {
        if (cut[a]) return;
        a = parent[a];
      }
      const g = (Rn[k] - Rb[k]) / (nLeaf[k] - 1);
      if (g < gBest - 1e-15) {
        gBest = g;
        best = k;
      }
    });
    const R = leaves.reduce((s, l) => s + Rn[l], 0);
    steps.push({ alpha, cut: cut.slice(), R, leaves: leaves.length, next: best });
    if (best < 0) break;
    alpha = Math.max(alpha, gBest);
    cut[best] = 1;
  }
  return steps;
}

/* ------------------------------------------------------------------ */
/* Disposición de un árbol para dibujarlo                              */
/* ------------------------------------------------------------------ */

export interface LayoutNode {
  k: number;
  x: number; // en unidades de hoja (0 … nLeaves)
  depth: number;
  leaf: boolean;
  parent: number;
}

/** Posiciones: hojas en orden de izquierda a derecha, cada nodo interno centrado sobre sus hijos. */
export function layoutTree(nodes: TNode[], cut?: ArrayLike<number | boolean>): { items: LayoutNode[]; nLeaves: number; depth: number } {
  const items: LayoutNode[] = [];
  let next = 0;
  let maxD = 0;
  const visit = (k: number, d: number, parent: number): number => {
    const nd = nodes[k];
    maxD = Math.max(maxD, d);
    if (nd.f === -1 || (cut && cut[k])) {
      const x = next + 0.5;
      next++;
      items.push({ k, x, depth: d, leaf: true, parent });
      return x;
    }
    const xl = visit(nd.l, d + 1, k);
    const xr = visit(nd.r, d + 1, k);
    const x = (xl + xr) / 2;
    items.push({ k, x, depth: d, leaf: false, parent });
    return x;
  };
  visit(0, 0, -1);
  return { items, nLeaves: next, depth: maxD };
}
