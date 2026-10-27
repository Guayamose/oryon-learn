// Utilidades de m01-l15 (árboles): grafos pequeños, Prüfer, árboles binarios, Laplaciano y dibujo.
import { r2 } from '@/widgets/kit';

export const MATH_FONT = "KaTeX_Main, 'Latin Modern Math', 'Cambria Math', var(--font-serif), serif";

/** signo menos tipográfico en lecturas numéricas */
export const minus = (v: number) => (v < 0 ? `−${Math.abs(v)}` : String(v));

/* ------------------------------------------------------------------ */
/* Grafos simples con vértices 0..n-1                                   */
/* ------------------------------------------------------------------ */

export type Edge = [number, number];
export const ek = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);
export const parseKey = (k: string): Edge => k.split('-').map(Number) as Edge;

export function adjacency(n: number, edges: Edge[]): number[][] {
  const adj: number[][] = Array.from({ length: n }, () => []);
  for (const [a, b] of edges) {
    adj[a].push(b);
    adj[b].push(a);
  }
  for (const l of adj) l.sort((p, q) => p - q);
  return adj;
}

/** componente de cada vértice, numeradas por orden de aparición */
export function componentsOf(n: number, edges: Edge[]): { comp: number[]; count: number } {
  const adj = adjacency(n, edges);
  const comp = Array(n).fill(-1);
  let c = 0;
  for (let s = 0; s < n; s++) {
    if (comp[s] >= 0) continue;
    const stack = [s];
    comp[s] = c;
    while (stack.length) {
      const u = stack.pop()!;
      for (const v of adj[u])
        if (comp[v] < 0) {
          comp[v] = c;
          stack.push(v);
        }
    }
    c++;
  }
  return { comp, count: c };
}

/** camino más corto de a a b (lista de vértices) o null */
export function bfsPath(n: number, edges: Edge[], a: number, b: number): number[] | null {
  const adj = adjacency(n, edges);
  const prev = Array(n).fill(-2);
  prev[a] = -1;
  const q = [a];
  while (q.length) {
    const u = q.shift()!;
    if (u === b) break;
    for (const v of adj[u])
      if (prev[v] === -2) {
        prev[v] = u;
        q.push(v);
      }
  }
  if (prev[b] === -2) return null;
  const path: number[] = [];
  for (let v = b; v !== -1; v = prev[v]) path.push(v);
  return path.reverse();
}

/** un ciclo cualquiera (vértices en orden, sin repetir el primero) o null si el grafo es acíclico */
export function findCycle(n: number, edges: Edge[]): number[] | null {
  // la primera arista que une dos vértices ya conectados cierra un ciclo con el camino entre ellos
  const used: Edge[] = [];
  for (const [a, b] of edges) {
    const p = bfsPath(n, used, a, b);
    if (p) return p;
    used.push([a, b]);
  }
  return null;
}

/** aristas de un ciclo dado como lista de vértices */
export const cycleEdges = (cyc: number[]) => cyc.map((v, i) => ek(v, cyc[(i + 1) % cyc.length]));

/** número de caminos simples de a a b (con tope) */
export function countSimplePaths(adj: number[][], a: number, b: number, cap = 9999): number {
  const seen = new Set<number>([a]);
  let count = 0;
  const go = (u: number) => {
    if (count >= cap) return;
    if (u === b) {
      count++;
      return;
    }
    for (const v of adj[u])
      if (!seen.has(v)) {
        seen.add(v);
        go(v);
        seen.delete(v);
      }
  };
  go(a);
  return count;
}

/* ------------------------------------------------------------------ */
/* Códigos de Prüfer (vértices etiquetados 1..n)                        */
/* ------------------------------------------------------------------ */

export interface PruferStep {
  /** hoja retirada (codificar) o elegida (decodificar) */
  leaf: number;
  /** vecino anotado o al que se une */
  nb: number;
  /** hojas disponibles en ese momento (las candidatas) */
  candidates: number[];
}

/** decodificación: sucesión de longitud n-2 con valores en 1..n */
export function pruferDecode(seq: number[], n: number): { edges: Edge[]; steps: PruferStep[] } {
  const deg = Array(n + 1).fill(1);
  deg[0] = 0;
  for (const s of seq) deg[s]++;
  const edges: Edge[] = [];
  const steps: PruferStep[] = [];
  for (const s of seq) {
    const candidates: number[] = [];
    for (let v = 1; v <= n; v++) if (deg[v] === 1) candidates.push(v);
    const leaf = candidates[0];
    edges.push([leaf, s]);
    steps.push({ leaf, nb: s, candidates });
    deg[leaf] = 0;
    deg[s]--;
  }
  const rest: number[] = [];
  for (let v = 1; v <= n; v++) if (deg[v] === 1) rest.push(v);
  edges.push([rest[0], rest[1]]);
  steps.push({ leaf: rest[0], nb: rest[1], candidates: rest });
  return { edges, steps };
}

/** codificación de un árbol con vértices 1..n */
export function pruferEncode(n: number, edges: Edge[]): { seq: number[]; steps: PruferStep[] } {
  const adj: Set<number>[] = Array.from({ length: n + 1 }, () => new Set<number>());
  for (const [a, b] of edges) {
    adj[a].add(b);
    adj[b].add(a);
  }
  const alive = new Set<number>(Array.from({ length: n }, (_, i) => i + 1));
  const seq: number[] = [];
  const steps: PruferStep[] = [];
  for (let k = 0; k < n - 2; k++) {
    const candidates = [...alive].filter((v) => adj[v].size === 1).sort((p, q) => p - q);
    const leaf = candidates[0];
    const nb = [...adj[leaf]][0];
    seq.push(nb);
    steps.push({ leaf, nb, candidates });
    adj[nb].delete(leaf);
    adj[leaf].clear();
    alive.delete(leaf);
  }
  const rest = [...alive].sort((p, q) => p - q);
  steps.push({ leaf: rest[0], nb: rest[1], candidates: rest });
  return { seq, steps };
}

/* ------------------------------------------------------------------ */
/* Dibujo de un árbol enraizado (vértices 1..n)                         */
/* ------------------------------------------------------------------ */

/** posiciones en unidades: x = orden de las hojas (padres centrados), y = profundidad */
export function layoutRooted(n: number, edges: Edge[], root: number): { x: number[]; depth: number[]; leaves: number; height: number; parent: number[] } {
  const adj: number[][] = Array.from({ length: n + 1 }, () => []);
  for (const [a, b] of edges) {
    adj[a].push(b);
    adj[b].push(a);
  }
  const x = Array(n + 1).fill(0);
  const depth = Array(n + 1).fill(0);
  const parent = Array(n + 1).fill(0);
  let next = 0;
  let height = 0;
  const go = (u: number, p: number, d: number) => {
    depth[u] = d;
    parent[u] = p;
    height = Math.max(height, d);
    const kids = adj[u].filter((v) => v !== p).sort((a, b) => a - b);
    if (!kids.length) {
      x[u] = next++;
      return;
    }
    for (const v of kids) go(v, u, d + 1);
    x[u] = (x[kids[0]] + x[kids[kids.length - 1]]) / 2;
  };
  go(root, 0, 0);
  return { x, depth, leaves: next, height, parent };
}

/* ------------------------------------------------------------------ */
/* Árboles binarios con claves                                          */
/* ------------------------------------------------------------------ */

export interface BT {
  k: string;
  l: BT | null;
  r: BT | null;
}
export const T = (k: string, l: BT | null = null, r: BT | null = null): BT => ({ k, l, r });

export const preorder = (t: BT | null): string[] => (t ? [t.k, ...preorder(t.l), ...preorder(t.r)] : []);
export const inorder = (t: BT | null): string[] => (t ? [...inorder(t.l), t.k, ...inorder(t.r)] : []);
export const postorder = (t: BT | null): string[] => (t ? [...postorder(t.l), ...postorder(t.r), t.k] : []);
export const btSize = (t: BT | null): number => (t ? 1 + btSize(t.l) + btSize(t.r) : 0);
export const btHeight = (t: BT | null): number => (t ? 1 + Math.max(btHeight(t.l), btHeight(t.r)) : -1);
export const oneChild = (t: BT | null): string[] => (t ? [...(!!t.l !== !!t.r ? [t.k] : []), ...oneChild(t.l), ...oneChild(t.r)] : []);
export const btSame = (a: BT | null, b: BT | null): boolean => (!a || !b ? a === b : a.k === b.k && btSame(a.l, b.l) && btSame(a.r, b.r));

/** posición de cada clave: columna = rango en inorden, fila = profundidad */
export function layoutBT(t: BT | null): Map<string, { col: number; depth: number; parent: string | null }> {
  const m = new Map<string, { col: number; depth: number; parent: string | null }>();
  let c = 0;
  const go = (u: BT | null, d: number, p: string | null) => {
    if (!u) return;
    go(u.l, d + 1, u.k);
    m.set(u.k, { col: c++, depth: d, parent: p });
    go(u.r, d + 1, u.k);
  };
  go(t, 0, null);
  return m;
}

export type TourKind = 'pre' | 'in' | 'post';
/** recorrido de Euler: cada nodo se visita tres veces (antes del hijo izquierdo, entre los dos, después del derecho) */
export function eulerTour(t: BT | null): { k: string; kind: TourKind }[] {
  const out: { k: string; kind: TourKind }[] = [];
  const go = (u: BT | null) => {
    if (!u) return;
    out.push({ k: u.k, kind: 'pre' });
    go(u.l);
    out.push({ k: u.k, kind: 'in' });
    go(u.r);
    out.push({ k: u.k, kind: 'post' });
  };
  go(t);
  return out;
}

export interface RebuildCall {
  root: string;
  /** intervalo [a, b) del recorrido que da la raíz (preorden o postorden) */
  seq: [number, number];
  /** intervalo [a, b) del inorden */
  ino: [number, number];
  /** tamaño del subárbol izquierdo */
  nl: number;
  depth: number;
}

/** llamadas de la reconstrucción en el orden en que crean nodos */
export function rebuildCalls(first: 'pre' | 'post', order: string[], ino: string[]): RebuildCall[] {
  const pos = new Map(ino.map((k, i) => [k, i]));
  const calls: RebuildCall[] = [];
  const go = (s0: number, s1: number, i0: number, i1: number, d: number) => {
    if (s0 >= s1) return;
    const root = first === 'pre' ? order[s0] : order[s1 - 1];
    const r = pos.get(root)!;
    const nl = r - i0;
    calls.push({ root, seq: [s0, s1], ino: [i0, i1], nl, depth: d });
    if (first === 'pre') {
      go(s0 + 1, s0 + 1 + nl, i0, r, d + 1);
      go(s0 + 1 + nl, s1, r + 1, i1, d + 1);
    } else {
      // la raíz es la última del postorden; se construye primero la derecha, como en el algoritmo habitual
      go(s0 + nl, s1 - 1, r + 1, i1, d + 1);
      go(s0, s0 + nl, i0, r, d + 1);
    }
  };
  go(0, order.length, 0, ino.length, 0);
  return calls;
}

/** todos los árboles binarios con este preorden y este postorden */
export function allFromPrePost(pre: string[], post: string[]): BT[] {
  if (!pre.length) return [];
  const go = (p: string[], q: string[]): BT[] => {
    const root = p[0];
    if (p.length === 1) return [T(root)];
    const c = p[1];
    const j = q.indexOf(c);
    const nl = j + 1;
    if (nl === p.length - 1) {
      const subs = go(p.slice(1), q.slice(0, -1));
      return subs.flatMap((s) => [T(root, s, null), T(root, null, s)]);
    }
    const L = go(p.slice(1, 1 + nl), q.slice(0, nl));
    const R = go(p.slice(1 + nl), q.slice(nl, -1));
    return L.flatMap((a) => R.map((b) => T(root, a, b)));
  };
  return go(pre, post);
}

/* ------------------------------------------------------------------ */
/* Laplaciano y árboles generadores                                     */
/* ------------------------------------------------------------------ */

export function laplacian(n: number, edges: Edge[]): number[][] {
  const L = Array.from({ length: n }, () => Array(n).fill(0));
  for (const [a, b] of edges) {
    L[a][a]++;
    L[b][b]++;
    L[a][b]--;
    L[b][a]--;
  }
  return L;
}

/** determinante exacto de una matriz entera pequeña (Bareiss, sin fracciones) */
export function detInt(M: number[][]): number {
  const n = M.length;
  if (n === 0) return 1;
  const A = M.map((r) => r.map((v) => BigInt(v)));
  let sign = 1n;
  let prev = 1n;
  for (let k = 0; k < n - 1; k++) {
    if (A[k][k] === 0n) {
      let p = k + 1;
      while (p < n && A[p][k] === 0n) p++;
      if (p === n) return 0;
      [A[k], A[p]] = [A[p], A[k]];
      sign = -sign;
    }
    for (let i = k + 1; i < n; i++)
      for (let j = k + 1; j < n; j++) A[i][j] = (A[i][j] * A[k][k] - A[i][k] * A[k][j]) / prev;
    prev = A[k][k];
  }
  return Number(sign * A[n - 1][n - 1]);
}

export const minorWithout = (M: number[][], v: number) => M.filter((_, i) => i !== v).map((r) => r.filter((_, j) => j !== v));

/** todos los árboles generadores, como listas de índices de aristas (fuerza bruta sobre subconjuntos de n-1 aristas) */
export function spanningTrees(n: number, edges: Edge[]): number[][] {
  const out: number[][] = [];
  const m = edges.length;
  if (n === 1) return [[]];
  const pick: number[] = [];
  const parent = Array(n).fill(0);
  const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  const isTree = () => {
    for (let i = 0; i < n; i++) parent[i] = i;
    for (const e of pick) {
      const a = find(edges[e][0]);
      const b = find(edges[e][1]);
      if (a === b) return false;
      parent[a] = b;
    }
    return true; // n-1 aristas sin ciclo: es árbol
  };
  const go = (start: number) => {
    if (pick.length === n - 1) {
      if (isTree()) out.push([...pick]);
      return;
    }
    for (let e = start; e <= m - (n - 1 - pick.length); e++) {
      pick.push(e);
      go(e + 1);
      pick.pop();
    }
  };
  go(0);
  return out;
}

export const binom = (a: number, b: number) => {
  if (b < 0 || b > a) return 0;
  let r = 1;
  for (let i = 1; i <= b; i++) r = (r * (a - b + i)) / i;
  return Math.round(r);
};

/* ------------------------------------------------------------------ */
/* Pequeñas ayudas de dibujo                                            */
/* ------------------------------------------------------------------ */

export const circlePos = (n: number, cx: number, cy: number, R: number, phase = -Math.PI / 2): [number, number][] =>
  Array.from({ length: n }, (_, i) => [r2(cx + R * Math.cos(phase + (2 * Math.PI * i) / n)), r2(cy + R * Math.sin(phase + (2 * Math.PI * i) / n))]);

export const prefersReducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
