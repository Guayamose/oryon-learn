/*
  Utilidades compartidas por los interactivos de m08-l28 (el arte de las reducciones).
  Todo es puro (sin React) y determinista, para que servidor y navegador calculen lo mismo y para poder contrastarlo
  con las celdas de Python de la lección. Convenciones:
  - Un literal es un entero distinto de cero: +i es x_i y −i es ¬x_i (variables desde 1).
  - Una fórmula es una lista de cláusulas; una cláusula, una lista de literales.
  - Vértice del grafo de conjunto independiente: v = 3j + p (cláusula j, posición p), como en las celdas de Python.
*/

import { rng } from '@/widgets/kit/math';

/** Coordenada de SVG redondeada a centésimas: servidor y navegador coinciden. */
export const px = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Fórmulas                                                            */
/* ------------------------------------------------------------------ */

export type Clause = number[];
export interface Formula {
  n: number;
  clauses: Clause[];
}

const SUB = '₀₁₂₃₄₅₆₇₈₉';
export const sub = (i: number) =>
  String(i)
    .split('')
    .map((d) => SUB[Number(d)])
    .join('');
export const litLabel = (l: number) => `${l < 0 ? '¬' : ''}x${sub(Math.abs(l))}`;
export const litTex = (l: number) => `${l < 0 ? '\\neg ' : ''}x_{${Math.abs(l)}}`;
export const clauseTex = (c: Clause) => `(${c.map(litTex).join(' \\lor ')})`;
export const formulaTex = (f: Formula) => f.clauses.map(clauseTex).join(' \\land ');

export const litTrue = (l: number, a: boolean[]) => (l > 0) === a[Math.abs(l) - 1];
export const clauseTrue = (c: Clause, a: boolean[]) => c.some((l) => litTrue(l, a));
export const satisfies = (f: Formula, a: boolean[]) => f.clauses.every((c) => clauseTrue(c, a));

export function allAssignments(n: number): boolean[][] {
  const out: boolean[][] = [];
  for (let mask = 0; mask < 1 << n; mask++) out.push(Array.from({ length: n }, (_, i) => ((mask >> i) & 1) === 1));
  return out;
}
export const satAssignments = (f: Formula) => allAssignments(f.n).filter((a) => satisfies(f, a));

/** Literales posibles de una fórmula con n variables, en el orden en que los recorre el botón de cada hueco. */
export const literalsOf = (n: number) => Array.from({ length: 2 * n }, (_, i) => (i % 2 === 0 ? 1 : -1) * (Math.floor(i / 2) + 1));

export interface Preset {
  label: string;
  f: Formula;
}
export const SAT_PRESETS: Record<string, Preset> = {
  sat: {
    label: 'Satisfacible (4 soluciones)',
    f: {
      n: 3,
      clauses: [
        [1, -2, 3],
        [-1, 2, 3],
        [1, 2, -3],
        [-1, -2, -3],
      ],
    },
  },
  unique: {
    label: 'Una sola solución',
    f: {
      n: 2,
      clauses: [
        [1, 2, 2],
        [1, -2, -2],
        [-1, 2, 2],
      ],
    },
  },
  unsat: {
    label: 'Insatisfacible',
    f: {
      n: 2,
      clauses: [
        [1, 2, 2],
        [1, -2, -2],
        [-1, 2, 2],
        [-1, -2, -2],
      ],
    },
  },
};

/** Fórmula 3-CNF aleatoria (los literales pueden repetirse dentro de una cláusula). */
export function randomFormula(n: number, m: number, seed: number): Formula {
  const r = rng(seed * 7919 + 13);
  return {
    n,
    clauses: Array.from({ length: m }, () =>
      Array.from({ length: 3 }, () => (r.uniform() < 0.5 ? 1 : -1) * (1 + Math.floor(r.uniform() * n))),
    ),
  };
}

/* ------------------------------------------------------------------ */
/* 3-SAT → conjunto independiente                                      */
/* ------------------------------------------------------------------ */

export interface ISGraph {
  m: number;
  /** literal de cada vértice v = 3j + p */
  lit: number[];
  tri: [number, number][];
  conf: [number, number][];
  edges: [number, number][];
}

export function isGraph(f: Formula): ISGraph {
  const m = f.clauses.length;
  const lit = f.clauses.flatMap((c) => c.slice(0, 3));
  const tri: [number, number][] = [];
  for (let j = 0; j < m; j++)
    for (const [p, q] of [
      [0, 1],
      [0, 2],
      [1, 2],
    ])
      tri.push([3 * j + p, 3 * j + q]);
  const conf: [number, number][] = [];
  for (let u = 0; u < 3 * m; u++)
    for (let v = u + 1; v < 3 * m; v++) if (Math.floor(u / 3) !== Math.floor(v / 3) && lit[u] === -lit[v]) conf.push([u, v]);
  return { m, lit, tri, conf, edges: [...tri, ...conf] };
}

/** Mayor número de cláusulas a las que se puede dar un literal sin contradicción: es α(G). */
export function maxConsistent(f: Formula): { size: number; pick: number[] } {
  const m = f.clauses.length;
  let best = { size: -1, pick: [] as number[] };
  const cur: number[] = Array(m).fill(-1);
  const used = new Map<number, number>();
  const rec = (j: number, size: number) => {
    if (j === m) {
      if (size > best.size) best = { size, pick: [...cur] };
      return;
    }
    if (size + (m - j) <= best.size) return;
    for (let p = 0; p < f.clauses[j].length && p < 3; p++) {
      const l = f.clauses[j][p];
      if ((used.get(-l) ?? 0) > 0) continue;
      used.set(l, (used.get(l) ?? 0) + 1);
      cur[j] = p;
      rec(j + 1, size + 1);
      cur[j] = -1;
      used.set(l, (used.get(l) ?? 0) - 1);
    }
    rec(j + 1, size);
  };
  rec(0, 0);
  return best;
}

/** Conjunto independiente que induce una asignación: el primer literal verdadero de cada cláusula. */
export function pickFromAssignment(f: Formula, a: boolean[]): number[] {
  return f.clauses.map((c) => c.findIndex((l) => litTrue(l, a)));
}

/* ------------------------------------------------------------------ */
/* El gadget de cláusula de la 3-coloración                            */
/* ------------------------------------------------------------------ */

/** colores: 0 = T, 1 = F, 2 = B (base). Nodos: paleta, entradas, internos. */
export const G_NAMES = ['T', 'F', 'B', 'a', 'b', 'c', 'x₁', 'y₁', 'o₁', 'x₂', 'y₂', 'o₂'];
export const G_T = 0,
  G_F = 1,
  G_B = 2;
/** posiciones normalizadas en [0,1]² (y hacia abajo) */
export const G_POS: [number, number][] = [
  [0.07, 0.1],
  [0.07, 0.9],
  [0.07, 0.5],
  [0.27, 0.14],
  [0.27, 0.5],
  [0.52, 0.9],
  [0.43, 0.14],
  [0.43, 0.5],
  [0.57, 0.32],
  [0.72, 0.32],
  [0.72, 0.7],
  [0.9, 0.5],
];
export type GKind = 'pal' | 'gad' | 'bus' | 'out';
export interface GEdge {
  u: number;
  v: number;
  kind: GKind;
}
export const G_EDGES: GEdge[] = [
  { u: 0, v: 1, kind: 'pal' },
  { u: 0, v: 2, kind: 'pal' },
  { u: 1, v: 2, kind: 'pal' },
  { u: 3, v: 6, kind: 'gad' },
  { u: 4, v: 7, kind: 'gad' },
  { u: 6, v: 7, kind: 'gad' },
  { u: 6, v: 8, kind: 'gad' },
  { u: 7, v: 8, kind: 'gad' },
  { u: 8, v: 9, kind: 'gad' },
  { u: 5, v: 10, kind: 'gad' },
  { u: 9, v: 10, kind: 'gad' },
  { u: 9, v: 11, kind: 'gad' },
  { u: 10, v: 11, kind: 'gad' },
  { u: 3, v: 2, kind: 'bus' },
  { u: 4, v: 2, kind: 'bus' },
  { u: 5, v: 2, kind: 'bus' },
  { u: 8, v: 2, kind: 'bus' },
  { u: 11, v: 1, kind: 'out' },
  { u: 11, v: 2, kind: 'out' },
];

export interface GadgetResult {
  /** número de coloraciones propias de los seis nodos internos */
  count: number;
  /** mejor intento: colores de los 12 nodos y aristas violadas */
  col: number[];
  viol: number[];
}

/** inp[k] = 0 si la entrada k es verdadera (color T) y 1 si es falsa (color F). */
export function gadgetSearch(inp: [number, number, number], forceOut: boolean): GadgetResult {
  const edges = G_EDGES.map((e, i) => ({ ...e, i })).filter((e) => forceOut || e.kind !== 'out');
  const col = [0, 1, 2, inp[0], inp[1], inp[2], 0, 0, 0, 0, 0, 0];
  let count = 0;
  let best = { col: [...col], viol: [] as number[], n: Infinity };
  for (let code = 0; code < 729; code++) {
    let c = code;
    for (let k = 6; k < 12; k++) {
      col[k] = c % 3;
      c = Math.floor(c / 3);
    }
    const viol: number[] = [];
    for (const e of edges) if (col[e.u] === col[e.v]) viol.push(e.i);
    if (viol.length === 0) count++;
    if (viol.length < best.n) best = { col: [...col], viol, n: viol.length };
  }
  return { count, col: best.col, viol: best.viol };
}

/** Colores que puede tomar la salida o₂ en las coloraciones propias del gadget sin forzar la salida. */
export function gadgetOutColors(inp: [number, number, number]): number[] {
  const edges = G_EDGES.filter((e) => e.kind !== 'out');
  const col = [0, 1, 2, inp[0], inp[1], inp[2], 0, 0, 0, 0, 0, 0];
  const seen = new Set<number>();
  for (let code = 0; code < 729; code++) {
    let c = code;
    for (let k = 6; k < 12; k++) {
      col[k] = c % 3;
      c = Math.floor(c / 3);
    }
    if (edges.every((e) => col[e.u] !== col[e.v])) seen.add(col[11]);
  }
  return [...seen].sort();
}

/* ------------------------------------------------------------------ */
/* 3-SAT → ciclo hamiltoniano dirigido                                  */
/* ------------------------------------------------------------------ */

export interface HamGraph {
  n: number;
  m: number;
  /** nodos por fila: 3m + 3 */
  L: number;
  /** índice de vértice: s = 0, t = 1, v(i, k) = 2 + (i − 1)·L + k, c(j) = 2 + nL + j */
  V: number;
  arcs: number; // número de arcos
}
export const hamS = 0;
export const hamT = 1;
export const hamV = (g: { L: number }, i: number, k: number) => 2 + (i - 1) * g.L + k;
export const hamC = (g: { L: number; n: number }, j: number) => 2 + g.n * g.L + j;

export function hamGraph(f: Formula): HamGraph {
  const n = f.n;
  const m = f.clauses.length;
  const L = 3 * m + 3;
  const occ = f.clauses.reduce((s, c) => s + c.length, 0);
  return { n, m, L, V: 2 + n * L + m, arcs: n * 2 * (L - 1) + 2 * occ + 2 + 4 * (n - 1) + 2 + 1 };
}

export interface HamCycleResult {
  /** orden de los vértices del ciclo (sin repetir el primero); null si falta alguna cláusula */
  order: number[] | null;
  /** cláusulas (desde 0) que ningún literal verdadero visita */
  missed: number[];
  /** fila por la que se visita cada cláusula (−1 si ninguna) */
  via: number[];
}

/** Ciclo que induce una asignación: cada fila se recorre de izquierda a derecha si su variable es verdadera. */
export function hamCycle(f: Formula, a: boolean[]): HamCycleResult {
  const g = hamGraph(f);
  const via: number[] = f.clauses.map((c) => {
    const l = c.find((x) => litTrue(x, a));
    return l === undefined ? -1 : Math.abs(l);
  });
  const missed = via.map((v, j) => (v < 0 ? j : -1)).filter((j) => j >= 0);
  const order: number[] = [hamS];
  for (let i = 1; i <= g.n; i++) {
    const ks: number[] = [];
    const ltr = a[i - 1];
    const seq = ltr ? Array.from({ length: g.L }, (_, k) => k) : Array.from({ length: g.L }, (_, k) => g.L - 1 - k);
    for (const k of seq) {
      ks.push(k);
    }
    // intercalar los nodos de cláusula entre las posiciones 3j − 1 y 3j
    for (let idx = 0; idx < ks.length; idx++) {
      const k = ks[idx];
      order.push(hamV(g, i, k));
      // posición del par (3j − 1, 3j): se inserta c_j tras el primero que se visita del par
      for (let j = 1; j <= g.m; j++) {
        if (via[j - 1] !== i) continue;
        const first = ltr ? 3 * j - 1 : 3 * j;
        if (k === first) order.push(hamC(g, j - 1));
      }
    }
  }
  order.push(hamT);
  return { order: missed.length ? null : order, missed, via };
}

/** Número de ciclos hamiltonianos: para cada asignación, el producto de literales verdaderos de cada cláusula. */
export function hamCycleCount(f: Formula): number {
  let total = 0;
  for (const a of allAssignments(f.n)) total += f.clauses.reduce((p, c) => p * c.filter((l) => litTrue(l, a)).length, 1);
  return total;
}

export const HAM_PRESETS: Record<string, Preset> = {
  tres: {
    label: 'Tres variables, tres cláusulas',
    f: {
      n: 3,
      clauses: [[1, -2, 3], [-1, 2], [-2, -3]],
    },
  },
  dos: {
    label: 'Dos variables, dos cláusulas',
    f: {
      n: 2,
      clauses: [[1, 2], [-1, 2]],
    },
  },
  unsat: {
    label: 'Insatisfacible (dos variables)',
    f: {
      n: 2,
      clauses: [[1, 2], [1, -2], [-1, 2], [-1, -2]],
    },
  },
};

/* ------------------------------------------------------------------ */
/* Instancias pequeñas para los ejemplos vivos del árbol               */
/* ------------------------------------------------------------------ */

/** Grafo G0: triángulo {0,1,2} y camino 2-3-4. */
export const G0 = { n: 5, edges: [[0, 1], [0, 2], [1, 2], [2, 3], [3, 4]] as [number, number][] };
const adj0 = (u: number, v: number) => G0.edges.some(([a, b]) => (a === u && b === v) || (a === v && b === u));

function subsetsOf(n: number): number[][] {
  return Array.from({ length: 1 << n }, (_, mask) => Array.from({ length: n }, (_, i) => i).filter((i) => (mask >> i) & 1));
}
export const g0Alpha = () => Math.max(...subsetsOf(G0.n).filter((s) => s.every((u) => s.every((v) => u === v || !adj0(u, v)))).map((s) => s.length));
export const g0Omega = () => Math.max(...subsetsOf(G0.n).filter((s) => s.every((u) => s.every((v) => u === v || adj0(u, v)))).map((s) => s.length));
export const g0Tau = () => Math.min(...subsetsOf(G0.n).filter((s) => G0.edges.every(([u, v]) => s.includes(u) || s.includes(v))).map((s) => s.length));
export function g0Chi(): number {
  for (let k = 1; k <= G0.n; k++) {
    const col = Array(G0.n).fill(0);
    const rec = (v: number): boolean => {
      if (v === G0.n) return true;
      for (let c = 0; c < k; c++) {
        if (G0.edges.every(([a, b]) => !((a === v && b < v && col[b] === c) || (b === v && a < v && col[a] === c)))) {
          col[v] = c;
          if (rec(v + 1)) return true;
        }
      }
      return false;
    };
    if (rec(0)) return k;
  }
  return G0.n;
}

/** Recubrimiento exacto: universo {1..4}, cuatro conjuntos. */
export const EC0 = { U: 4, sets: [[1, 2], [3, 4], [2, 3], [1, 4]] };
/** Suma de subconjuntos. */
export const SS0 = { a: [3, 5, 8, 13, 21], T: 16 };
/** Partición para el corte máximo. */
export const MC0 = [3, 1, 1, 2, 2, 1];

export function subsetWithSum(a: number[], T: number): number[] | null {
  for (let mask = 0; mask < 1 << a.length; mask++) {
    let s = 0;
    for (let i = 0; i < a.length; i++) if ((mask >> i) & 1) s += a[i];
    if (s === T) return a.filter((_, i) => (mask >> i) & 1);
  }
  return null;
}
export function maxCutWeight(w: number[]): number {
  let best = 0;
  for (let mask = 0; mask < 1 << w.length; mask++) {
    let cut = 0;
    for (let i = 0; i < w.length; i++) for (let j = i + 1; j < w.length; j++) if (((mask >> i) & 1) !== ((mask >> j) & 1)) cut += w[i] * w[j];
    best = Math.max(best, cut);
  }
  return best;
}

/* ------------------------------------------------------------------ */
/* El árbol de reducciones                                             */
/* ------------------------------------------------------------------ */

export interface TNode {
  id: string;
  label: string;
  name: string;
  parent: string | null;
  /** no figura entre los 21 problemas de Karp */
  extra?: boolean;
  /** definición breve del problema */
  def: string;
}

export const NODES: TNode[] = [
  { id: 'sat', label: 'SAT', name: 'Satisfacibilidad (CNF)', parent: null, def: 'Dada una fórmula en forma normal conjuntiva, ¿existe una asignación que la satisface? Es NP-completo por el teorema de Cook-Levin: la raíz de todo el árbol.' },
  { id: 'ip01', label: 'PL entera 0-1', name: 'Programación lineal entera 0-1', parent: 'sat', def: 'Dadas $\\mat{A}$ y $\\vb{b}$ enteras, ¿existe $\\vb{x} \\in \\{0,1\\}^n$ con $\\mat{A}\\vb{x} \\ge \\vb{b}$?' },
  { id: 'sat3', label: '3-SAT', name: '3-SAT', parent: 'sat', def: 'Satisfacibilidad con a lo sumo tres literales por cláusula.' },
  { id: 'indep', label: 'Conj. independiente', name: 'Conjunto independiente', parent: 'sat3', extra: true, def: 'Dado un grafo y $k$, ¿hay $k$ vértices sin ninguna arista entre ellos?' },
  { id: 'clique', label: 'Clique', name: 'Clique', parent: 'indep', def: 'Dado un grafo y $k$, ¿hay $k$ vértices todos adyacentes entre sí?' },
  { id: 'pack', label: 'Packing de conjuntos', name: 'Empaquetado de conjuntos (set packing)', parent: 'clique', def: 'Dada una familia de conjuntos y $k$, ¿hay $k$ conjuntos disjuntos dos a dos?' },
  { id: 'vc', label: 'Rec. por vértices', name: 'Recubrimiento por vértices (node cover)', parent: 'indep', def: 'Dado un grafo y $k$, ¿hay $k$ vértices que toquen todas las aristas?' },
  { id: 'setcov', label: 'Rec. por conjuntos', name: 'Recubrimiento por conjuntos (set cover)', parent: 'vc', def: 'Dado un universo, una familia de subconjuntos y $k$, ¿hay $k$ subconjuntos cuya unión es el universo?' },
  { id: 'steiner', label: 'Árbol de Steiner', name: 'Árbol de Steiner', parent: 'setcov', def: 'Dado un grafo, un conjunto de vértices terminales y $k$, ¿hay un árbol con a lo sumo $k$ aristas que contiene a todos los terminales?' },
  { id: 'fns', label: 'Feedback de vértices', name: 'Conjunto de vértices de retroalimentación (feedback node set)', parent: 'vc', def: 'Dado un digrafo y $k$, ¿hay $k$ vértices cuya eliminación deja un grafo sin ciclos dirigidos?' },
  { id: 'fas', label: 'Feedback de arcos', name: 'Conjunto de arcos de retroalimentación (feedback arc set)', parent: 'vc', def: 'Dado un digrafo y $k$, ¿hay $k$ arcos cuya eliminación deja un grafo sin ciclos dirigidos?' },
  { id: 'col3', label: '3-coloración', name: '3-coloración', parent: 'sat3', extra: true, def: 'Dado un grafo, ¿se pueden colorear los vértices con tres colores sin que dos adyacentes compartan color?' },
  { id: 'chrom', label: 'Número cromático', name: 'Número cromático', parent: 'col3', def: 'Dado un grafo y $k$, ¿se puede colorear con $k$ colores?' },
  { id: 'cliquecov', label: 'Rec. por cliques', name: 'Recubrimiento por cliques (clique cover)', parent: 'chrom', def: 'Dado un grafo y $k$, ¿se pueden repartir los vértices en $k$ cliques?' },
  { id: 'exc', label: 'Rec. exacto', name: 'Recubrimiento exacto (exact cover)', parent: 'chrom', def: 'Dado un universo y una familia de subconjuntos, ¿hay subconjuntos disjuntos cuya unión es el universo?' },
  { id: 'hs', label: 'Hitting set', name: 'Conjunto de impacto exacto (hitting set)', parent: 'exc', def: 'Dada una familia de conjuntos, ¿hay un conjunto $W$ que corta a cada uno en exactamente un elemento? (Es la formulación de Karp; la versión «al menos uno, con $\\abs{W} \\le k$» equivale a recubrir por conjuntos.)' },
  { id: 'dm3', label: 'Emparejamiento 3D', name: 'Emparejamiento tridimensional (3-dimensional matching)', parent: 'exc', def: 'Dados tres conjuntos $X, Y, Z$ de igual tamaño y ternas en $X \\times Y \\times Z$, ¿hay un subconjunto de ternas que usa cada elemento exactamente una vez?' },
  { id: 'part3', label: '3-partición', name: '3-partición', parent: 'dm3', extra: true, def: 'Dados $3m$ enteros con suma $mB$ y $B/4 < a_i < B/2$, ¿se pueden repartir en $m$ ternas de suma $B$ cada una? Es NP-completo en sentido fuerte.' },
  { id: 'dhc', label: 'Ciclo ham. dirigido', name: 'Ciclo hamiltoniano dirigido', parent: 'sat3', def: 'Dado un digrafo, ¿hay un ciclo dirigido que pasa por cada vértice exactamente una vez?' },
  { id: 'hc', label: 'Ciclo hamiltoniano', name: 'Ciclo hamiltoniano (no dirigido)', parent: 'dhc', def: 'Dado un grafo, ¿hay un ciclo que pasa por cada vértice exactamente una vez?' },
  { id: 'tsp', label: 'Viajante', name: 'Problema del viajante (versión de decisión)', parent: 'hc', extra: true, def: 'Dadas distancias entre $n$ ciudades y una cota $D$, ¿hay un circuito que las visita todas con longitud total a lo sumo $D$?' },
  { id: 'ss', label: 'Suma de subconj.', name: 'Suma de subconjuntos (Karp: knapsack)', parent: 'sat3', def: 'Dados enteros $a_1, \\dots, a_n$ y un objetivo $T$, ¿hay un subconjunto que suma exactamente $T$?' },
  { id: 'seq', label: 'Secuenciación', name: 'Secuenciación con plazos y penalizaciones (job sequencing)', parent: 'ss', def: 'Dadas tareas con duración, plazo y penalización, ¿hay un orden en una máquina cuyas penalizaciones por retraso suman a lo sumo $P$?' },
  { id: 'part', label: 'Partición', name: 'Partición', parent: 'ss', def: 'Dados enteros, ¿se pueden repartir en dos grupos de la misma suma?' },
  { id: 'maxcut', label: 'Corte máximo', name: 'Corte máximo (max cut)', parent: 'part', def: 'Dado un grafo con pesos y una cota $W$, ¿hay una bipartición de los vértices cuyo corte pesa al menos $W$?' },
];

export const P_PROBLEMS = [
  { id: 'p2sat', label: '2-SAT' },
  { id: 'pmatch', label: 'Emparejamiento bipartito' },
  { id: 'psp', label: 'Caminos mínimos' },
  { id: 'pmst', label: 'Árbol generador mínimo' },
  { id: 'pflow', label: 'Flujo máximo' },
];

export interface TEdge {
  /** el hijo; la arista es padre → hijo (se reduce el padre al hijo) */
  id: string;
  idea: string;
  map: string;
  size: string;
  /** dónde se desarrolla */
  where: string;
  demo?: () => string;
}

const F0 = SAT_PRESETS.sat.f;
const F0_IS = isGraph(F0);

export const EDGES: Record<string, TEdge> = {
  ip01: {
    id: 'ip01',
    idea: 'Cada cláusula se convierte en una desigualdad lineal: el literal $x_i$ aporta $x_i$ y el literal $\\neg x_i$ aporta $1 - x_i$. La cláusula es verdadera si y solo si la suma es al menos 1.',
    map: 'Asignación $\\leftrightarrow$ vector 0-1 con $x_i = 1$ si la variable es verdadera. Se conserva palabra por palabra.',
    size: '$m$ desigualdades en $n$ variables; coeficientes en $\\{-1, 0, 1\\}$.',
    where: 'Karp (1972). Es el caso en que el destino contiene al origen casi sin cambios.',
    demo: () => `Primera cláusula de la fórmula de ejemplo: $x_1 + (1 - x_2) + x_3 \\ge 1$, es decir, $x_1 - x_2 + x_3 \\ge 0$.`,
  },
  sat3: {
    id: 'sat3',
    idea: 'Una cláusula larga $(l_1 \\lor \\dots \\lor l_k)$ se trocea con variables nuevas $y_1, \\dots, y_{k-3}$: $(l_1 \\lor l_2 \\lor y_1)(\\neg y_1 \\lor l_3 \\lor y_2)\\cdots(\\neg y_{k-3} \\lor l_{k-1} \\lor l_k)$. Las cortas se rellenan repitiéndolas con variables nuevas en todas las combinaciones de signo.',
    map: 'Asignación original $\\to$ se extiende eligiendo las $y_i$ según dónde esté el primer literal verdadero. La inversa es restringir a las variables originales.',
    size: 'Una cláusula de $k$ literales produce $k - 2$ cláusulas: tamaño lineal.',
    where: 'Sección «De SAT a 3-SAT». Equisatisfacibilidad, no equivalencia lógica.',
    demo: () => 'Cláusula de 5 literales: $(l_1 \\lor l_2 \\lor y_1)(\\neg y_1 \\lor l_3 \\lor y_2)(\\neg y_2 \\lor l_4 \\lor l_5)$. Si $l_3$ es el primer literal verdadero, $y_1 = 1$ y $y_2 = 0$ sirven.',
  },
  indep: {
    id: 'indep',
    idea: 'Un triángulo por cláusula (una sola elección por cláusula) y una arista entre cada literal y su negación (consistencia). Se pide un conjunto independiente de tamaño $k = m$.',
    map: 'Asignación satisfactoria $\\to$ un literal verdadero por cláusula. Conjunto independiente de tamaño $m$ $\\to$ literales elegidos verdaderos; el resto de variables, libres.',
    size: '$3m$ vértices y $3m$ aristas de triángulo más una por cada par de literales opuestos de cláusulas distintas.',
    where: 'Sección «Conjunto independiente». Interactivo 1.',
    demo: () => `Fórmula de ejemplo ($n = 3$, $m = 4$): ${F0_IS.lit.length} vértices, ${F0_IS.edges.length} aristas (${F0_IS.tri.length} de triángulo y ${F0_IS.conf.length} de conflicto) y $k = 4$.`,
  },
  clique: {
    id: 'clique',
    idea: 'Se toma el grafo complementario: los pares que eran aristas dejan de serlo y al revés. Una familia de vértices sin aristas entre sí pasa a tener todas.',
    map: 'El mismo conjunto de vértices, sin cambiar $k$: independiente en $G$ $\\iff$ clique en $\\bar G$.',
    size: 'Los mismos $n$ vértices y $\\binom{n}{2} - \\abs{E}$ aristas: cuadrático en el peor caso.',
    where: 'Sección «Conjunto independiente». Karp lo obtiene de SAT directamente con el grafo complementario del nuestro.',
    demo: () => `Grafo de ejemplo (triángulo $\\{0,1,2\\}$ y camino $2$-$3$-$4$): $\\alpha(G) = ${g0Alpha()}$ y el mayor clique del complementario también tiene ${g0Alpha()} vértices; $\\omega(G) = ${g0Omega()}$ es el mayor independiente del complementario.`,
  },
  pack: {
    id: 'pack',
    idea: 'Para cada vértice $v$ el conjunto $S_v$ de las no aristas que lo tocan. Dos conjuntos $S_u, S_v$ se cortan si y solo si $\\{u, v\\}$ no es una arista.',
    map: 'Un clique de $G$ es una familia $\\{S_v\\}$ de conjuntos disjuntos dos a dos, y al revés. Mismo $k$.',
    size: '$n$ conjuntos sobre el universo de las no aristas: tamaño cuadrático.',
    where: 'Karp (1972). La prueba del texto es una línea: $S_u \\cap S_v \\ne \\emptyset \\iff uv \\notin E$.',
    demo: () => `En el grafo de ejemplo el universo tiene 5 no aristas y el mayor empaquetado tiene ${g0Omega()} conjuntos, como el mayor clique.`,
  },
  vc: {
    id: 'vc',
    idea: 'Un conjunto $S$ es independiente si y solo si su complemento $V \\setminus S$ toca todas las aristas: si una arista no tuviera extremos fuera de $S$, tendría los dos dentro y $S$ no sería independiente.',
    map: '$S$ independiente $\\leftrightarrow$ $V \\setminus S$ recubrimiento. El tamaño pasa de $k$ a $n - k$.',
    size: 'El mismo grafo; solo cambia el número $k$.',
    where: 'Sección «Conjunto independiente». Ejercicio de demostración.',
    demo: () => `Grafo de ejemplo: $\\alpha = ${g0Alpha()}$ y el menor recubrimiento tiene $\\tau = ${g0Tau()} = 5 - ${g0Alpha()}$ vértices.`,
  },
  setcov: {
    id: 'setcov',
    idea: 'El universo son las aristas y a cada vértice $v$ le corresponde el conjunto $S_v$ de las aristas que lo tocan. Un recubrimiento por vértices es una elección de conjuntos que cubre todas las aristas.',
    map: 'Los mismos $k$ vértices elegidos como conjuntos. Es la instancia en que cada elemento está en exactamente dos conjuntos.',
    size: '$n$ conjuntos sobre un universo de $\\abs{E}$ elementos.',
    where: 'Karp (1972). Es una restricción: recubrimiento por vértices es recubrimiento por conjuntos con frecuencia 2.',
    demo: () => `Grafo de ejemplo: 5 conjuntos sobre 5 aristas; el menor recubrimiento usa ${g0Tau()} conjuntos.`,
  },
  steiner: {
    id: 'steiner',
    idea: 'Una raíz $r$ unida a un vértice por cada conjunto y cada conjunto unido a sus elementos. Terminales: $r$ y los elementos. Un árbol que los conecta tiene (vértices $-$ 1) aristas, así que su coste es $\\abs{U}$ más el número de conjuntos que usa.',
    map: 'Un recubrimiento de $k$ conjuntos da un árbol con $\\abs{U} + k$ aristas, y los conjuntos de cualquier árbol de ese coste recubren $U$.',
    size: '$1 + \\abs{\\mathcal{F}} + \\abs{U}$ vértices; aristas unidades.',
    where: 'Karp lo reduce desde el recubrimiento exacto; esta construcción desde recubrimiento por conjuntos es más corta y equivalente.',
  },
  fns: {
    id: 'fns',
    idea: 'Se sustituye cada arista $\\{u, v\\}$ por los dos arcos $u \\to v$ y $v \\to u$. Cada arista pasa a ser un ciclo de longitud 2, que hay que romper quitando uno de sus extremos.',
    map: 'Un conjunto de vértices que deja el digrafo sin ciclos debe tocar todos los ciclos de longitud 2, luego es un recubrimiento; y quitar un recubrimiento no deja ni un arco. Mismo $k$.',
    size: '$n$ vértices y $2\\abs{E}$ arcos.',
    where: 'Karp (1972).',
    demo: () => `Grafo de ejemplo: digrafo de 5 vértices y ${2 * G0.edges.length} arcos; el menor conjunto de retroalimentación tiene ${g0Tau()} vértices.`,
  },
  fas: {
    id: 'fas',
    idea: 'Cada vértice $v$ se parte en $v^-$ y $v^+$ con el arco $v^- \\to v^+$; cada arista $\\{u, v\\}$ pasa a los arcos $u^+ \\to v^-$ y $v^+ \\to u^-$. Cada arista origina un ciclo de longitud 4 que usa los arcos internos de ambos extremos.',
    map: 'Un recubrimiento $C$ da el conjunto de arcos internos $\\{v^- \\to v^+ : v \\in C\\}$. Al revés, un arco quitado de cualquiera de los cuatro de un ciclo se sustituye por el arco interno de uno de sus extremos.',
    size: '$2n$ vértices y $n + 2\\abs{E}$ arcos.',
    where: 'Karp (1972). Es un gadget de elección: quitar el arco interno equivale a «elegir el vértice».',
    demo: () => `Grafo de ejemplo: ${2 * G0.n} vértices, ${G0.n + 2 * G0.edges.length} arcos y mínimo ${g0Tau()}.`,
  },
  col3: {
    id: 'col3',
    idea: 'Triángulo de paleta (T, F, B), un gadget de variable (un triángulo con $x_i$, $\\neg x_i$ y B) y un gadget de cláusula formado por dos puertas OR encadenadas cuya salida se obliga a ser T.',
    map: 'Asignación $\\to$ colorear $x_i$ con T o F según su valor y extender el gadget. Coloración $\\to$ leer el color de cada literal, que solo puede ser T o F.',
    size: '$3 + 2n + 6m$ vértices y $3 + 3n + 13m$ aristas.',
    where: 'Sección «3-coloración». Interactivo 2.',
    demo: () => `Fórmula de ejemplo ($n = 3$, $m = 4$): ${3 + 2 * 3 + 6 * 4} vértices y ${3 + 3 * 3 + 13 * 4} aristas.`,
  },
  chrom: {
    id: 'chrom',
    idea: 'La 3-coloración es el caso $k = 3$ del número cromático: no hay nada que construir, la reducción es la identidad con $k = 3$.',
    map: 'Idéntica: la instancia $(G)$ se envía a $(G, 3)$.',
    size: 'Sin cambio.',
    where: 'Patrón de restricción: el destino contiene al origen como caso particular.',
    demo: () => `Grafo de ejemplo: $\\chi(G) = ${g0Chi()}$, así que $(G, 3)$ es una instancia positiva y $(G, 2)$, negativa.`,
  },
  cliquecov: {
    id: 'cliquecov',
    idea: 'Complementar el grafo: una clase de color es un conjunto independiente de $G$, que es un clique de $\\bar G$.',
    map: 'Una coloración con $k$ colores es una partición de los vértices en $k$ cliques de $\\bar G$, y al revés.',
    size: 'Los mismos vértices y el complementario de las aristas.',
    where: 'Karp (1972).',
    demo: () => `Grafo de ejemplo: $\\chi(G) = ${g0Chi()}$, así que el complementario se parte en ${g0Chi()} cliques y no en menos.`,
  },
  exc: {
    id: 'exc',
    idea: 'Elementos: cada vértice $v$ y cada par (arista $e$, color $c$). Conjuntos: $S_{v,c} = \\{v\\} \\cup \\{(e, c) : v \\in e\\}$, más un conjunto unitario $\\{(e, c)\\}$ de relleno por cada par.',
    map: 'Una coloración elige $S_{v, c(v)}$ para cada $v$ y rellena con unitarios los $(e, c)$ sin cubrir. Si dos extremos de una arista tuvieran el mismo color $c$, $(e, c)$ quedaría cubierto dos veces.',
    size: '$n + k\\abs{E}$ elementos y $kn + k\\abs{E}$ conjuntos.',
    where: 'Karp (1972) usa otra construcción; esta es una versión compacta. El truco es la exactitud: el doble recubrimiento prohíbe el color repetido.',
    demo: () => `Grafo de ejemplo con $k = 3$: ${G0.n + 3 * G0.edges.length} elementos y ${3 * G0.n + 3 * G0.edges.length} conjuntos.`,
  },
  hs: {
    id: 'hs',
    idea: 'Se invierte el papel de elementos y conjuntos: el universo nuevo son los índices de los conjuntos y, para cada elemento $u$, se crea el conjunto $T_u$ de los índices de los conjuntos que lo contienen.',
    map: 'Un subconjunto $I$ de índices es un recubrimiento exacto si y solo si $\\abs{I \\cap T_u} = 1$ para todo $u$, que es la condición de Karp para el conjunto de impacto.',
    size: 'Una transposición de la matriz de incidencia: mismo tamaño.',
    where: 'Karp (1972). Con la condición «al menos uno» el problema cambia de nombre (set cover).',
  },
  dm3: {
    id: 'dm3',
    idea: 'Cada conjunto de la familia se sustituye por un anillo de ternas que alterna sus elementos con elementos auxiliares; usar el anillo «a un lado» u «al otro» decide si el conjunto se elige o no.',
    map: 'Recubrimiento exacto $\\to$ en cada anillo se escoge el lado de los conjuntos elegidos. La inversa lee qué anillos cubren sus elementos reales.',
    size: 'Polinómico: cada conjunto de tamaño $s$ da un anillo de $\\bigO(s)$ ternas.',
    where: 'Karp (1972); gadget de elección de dos modos. No se desarrolla en esta lección.',
  },
  part3: {
    id: 'part3',
    idea: 'Se llega desde el emparejamiento tridimensional pasando por la 4-partición: cada elemento y cada terna se codifican como números con varios bloques de dígitos en una base polinómica en $n$, de modo que los grupos de suma $B$ corresponden a las ternas elegidas.',
    map: 'Las ternas elegidas $\\leftrightarrow$ las ternas de suma $B$. La construcción mantiene los números acotados por un polinomio en $n$: por eso el problema es NP-difícil en sentido fuerte.',
    size: 'Los números son $\\bigO(n^{c})$, no exponenciales.',
    where: 'Garey y Johnson (1975, 1979). Se cita sin demostrar; es el pilar de la dificultad fuerte.',
  },
  dhc: {
    id: 'dhc',
    idea: 'Una escalera por variable que se recorre en un sentido u otro (verdadero o falso) y un vértice por cláusula que solo se puede visitar desviándose desde una fila cuyo sentido hace verdadero un literal de la cláusula.',
    map: 'Asignación $\\to$ sentido de cada fila y, por cláusula, un desvío por un literal verdadero. Ciclo $\\to$ sentido de cada fila, que fija la variable.',
    size: '$n(3m + 3) + m + 2$ vértices, polinómico.',
    where: 'Sección «Ciclo hamiltoniano». Interactivo 4. Karp lo reduce desde el recubrimiento por vértices.',
    demo: () => `Fórmula de ejemplo ($n = 3$, $m = 4$): ${3 * (3 * 4 + 3) + 4 + 2} vértices.`,
  },
  hc: {
    id: 'hc',
    idea: 'Cada vértice $v$ se sustituye por tres, $v_{\\text{in}} \\to v_{\\text{mid}} \\to v_{\\text{out}}$, unidos por una arista cada uno al siguiente; cada arco $u \\to v$ se convierte en la arista $\\{u_{\\text{out}}, v_{\\text{in}}\\}$.',
    map: 'Un ciclo dirigido $\\to$ el ciclo no dirigido que recorre cada terna $\\text{in}$-$\\text{mid}$-$\\text{out}$ de izquierda a derecha. La inversa: $v_{\\text{mid}}$ solo tiene dos vecinos, así que el ciclo los atraviesa siempre.',
    size: 'Triplica el número de vértices.',
    where: 'Sección «Ciclo hamiltoniano». Sustitución local.',
    demo: () => `Digrafo de la fórmula de ejemplo: ${3 * (3 * 4 + 3) + 4 + 2} vértices pasan a ${3 * (3 * (3 * 4 + 3) + 4 + 2)}.`,
  },
  tsp: {
    id: 'tsp',
    idea: 'Las ciudades son los vértices; la distancia vale 1 si hay arista y 2 si no la hay. Se pregunta si existe un circuito de longitud a lo sumo $n$.',
    map: 'Un ciclo hamiltoniano es un circuito con $n$ tramos de longitud 1; un circuito de longitud $n$ solo puede usar aristas.',
    size: 'Una matriz de $n^2$ distancias con valores 1 y 2.',
    where: 'Sección «Ciclo hamiltoniano». Restricción: el viajante contiene el ciclo hamiltoniano. Como los pesos son 1 y 2, la dificultad es fuerte.',
    demo: () => 'Con 5 ciudades, un circuito de longitud 5 existe si y solo si el grafo tiene un ciclo hamiltoniano; en el grafo de ejemplo no lo tiene (el vértice 4 tiene grado 1), así que el óptimo es mayor que 5.',
  },
  ss: {
    id: 'ss',
    idea: 'Números decimales de $n + m$ dígitos: por variable, dos números (verdadero y falso) con un 1 en su dígito y en los de las cláusulas que satisface; por cláusula, dos números de relleno. Objetivo: 1 en los dígitos de variable y 3 en los de cláusula.',
    map: 'Asignación $\\to$ elegir $v_i$ o $v_i\'$ y completar con rellenos. Subconjunto $\\to$ el dígito de variable obliga a elegir exactamente uno de los dos, que da el valor.',
    size: '$2n + 2m$ números de $n + m$ dígitos: cada número vale hasta $10^{n+m}$, exponencial en el tamaño de la fórmula.',
    where: 'Sección «Suma de subconjuntos». Karp lo obtiene desde el recubrimiento exacto con el mismo truco de dígitos.',
    demo: () => `Fórmula de ejemplo ($n = 3$, $m = 4$): ${2 * 3 + 2 * 4} números de 7 dígitos y objetivo 1113333.`,
  },
  seq: {
    id: 'seq',
    idea: 'Una tarea por número: duración $a_i$, penalización $a_i$ y plazo común $T$. Las tareas a tiempo ocupan a lo sumo $T$; las demás pagan su duración.',
    map: 'Un subconjunto de suma $T$ es el conjunto de tareas a tiempo; la penalización total es $\\sum a_i - T$. Si la penalización admitida es esa cota, el conjunto a tiempo suma al menos $T$ y como cabe en $T$, suma exactamente $T$.',
    size: 'Una tarea por número.',
    where: 'Karp (1972), con plazos y penalizaciones generales; esta es la versión de plazo común.',
    demo: () => `Con $a = (3, 5, 8, 13, 21)$ y $T = 16$: penalización admitida $\\le 50 - 16 = 34$; las tareas $\\{3, 13\\}$ a tiempo la cumplen.`,
  },
  part: {
    id: 'part',
    idea: 'Dados $a_1, \\dots, a_n$ y $T$ con $S = \\sum a_i$, se añaden dos números $x = S + T$ e $y = 2S - T$. La suma total es $4S$.',
    map: 'Como $x + y = 3S > 2S$, $x$ e $y$ caen en lados distintos. En el lado de $y$ los $a_i$ suman $2S - y = T$.',
    size: 'Dos números más, del tamaño del mayor de los datos.',
    where: 'Sección «Suma de subconjuntos». Ejercicio de código.',
    demo: () => {
      const S = SS0.a.reduce((p, q) => p + q, 0);
      return `$a = (3, 5, 8, 13, 21)$, $T = 16$, $S = ${S}$: se añaden $x = ${S + SS0.T}$ e $y = ${2 * S - SS0.T}$; cada lado suma ${2 * S}. Con $y$ van $\\{3, 13\\}$, de suma 16.`;
    },
  },
  maxcut: {
    id: 'maxcut',
    idea: 'Un vértice por número y una arista de peso $a_i a_j$ entre cada par. Si un lado suma $s$ y el otro $A - s$, el corte pesa $s(A - s)$, que alcanza su máximo $A^2/4$ solo si $s = A/2$.',
    map: 'Una partición en dos mitades iguales es un corte de peso $A^2/4$, y un corte de ese peso es una partición.',
    size: '$\\binom{n}{2}$ aristas de peso $a_i a_j$.',
    where: 'Karp (1972). Los pesos son cuadráticos en los datos, así que esta reducción solo da dificultad débil; aun así el corte máximo es fuertemente NP-difícil, porque la versión sin pesos ya es NP-completa (Garey, Johnson y Stockmeyer, 1976).',
    demo: () => {
      const A = MC0.reduce((p, q) => p + q, 0);
      return `$a = (${MC0.join(', ')})$, $A = ${A}$: el corte máximo pesa ${maxCutWeight(MC0)} $= A^2/4 = ${(A * A) / 4}$, y existe la partición $\\{3, 2\\}$ y $\\{1, 1, 2, 1\\}$.`;
    },
  },
};

export const childrenOf = (nodes: { id: string; parent: string | null }[], id: string | null) => nodes.filter((n) => n.parent === id);
