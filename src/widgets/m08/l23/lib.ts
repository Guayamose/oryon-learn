// Utilidades compartidas de los interactivos de m08-l23 (técnicas de algoritmos aleatorizados).
import { rng } from '@/widgets/kit';

export type Edge = [number, number];
export type Pt = [number, number];

export interface GraphSpec {
  n: number;
  /** posiciones en [0, 1] x [0, 1] */
  pos: Pt[];
  edges: Edge[];
}

const ring = (n: number, cx: number, cy: number, rx: number, ry: number, phase = -Math.PI / 2): Pt[] =>
  Array.from({ length: n }, (_, i) => {
    const t = phase + (2 * Math.PI * i) / n;
    return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)] as Pt;
  });

/** Dos racimos densos de 5 vértices unidos por dos aristas: un único corte mínimo, de tamaño 2. */
export function clustersGraph(): GraphSpec {
  const left = ring(5, 0.22, 0.5, 0.17, 0.36, Math.PI / 2 + Math.PI / 5);
  const right = ring(5, 0.78, 0.5, 0.17, 0.36, -Math.PI / 2 + Math.PI / 5);
  const pos = [...left, ...right];
  const k5minus = (o: number): Edge[] => {
    const out: Edge[] = [];
    for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) if (!((i === 0 && j === 2) || (i === 1 && j === 3))) out.push([o + i, o + j]);
    return out;
  };
  const edges: Edge[] = [...k5minus(0), ...k5minus(5), [3, 8], [4, 7]];
  return { n: 10, pos, edges };
}

/** Ciclo de n vértices: C(n, 2) cortes mínimos de tamaño 2, el caso en que la cota de Karger es exacta. */
export function cycleGraph(n = 8): GraphSpec {
  const pos = ring(n, 0.5, 0.5, 0.4, 0.42);
  const edges: Edge[] = Array.from({ length: n }, (_, i) => [i, (i + 1) % n] as Edge);
  return { n, pos, edges };
}

/** Grafo aleatorio conexo de n vértices sobre una elipse (semilla fija). */
export function randomGraph(n: number, p: number, seed: number): GraphSpec {
  for (let s = seed; ; s++) {
    const R = rng(s);
    const edges: Edge[] = [];
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (R.uniform() < p) edges.push([i, j]);
    if (isConnected(n, edges)) {
      const pos = ring(n, 0.5, 0.5, 0.42, 0.42, -Math.PI / 2 + 0.2);
      return { n, pos, edges };
    }
  }
}

export function isConnected(n: number, edges: Edge[]): boolean {
  const uf = new UnionFind(n);
  for (const [a, b] of edges) uf.union(a, b);
  return uf.count === 1;
}

export class UnionFind {
  parent: number[];
  size: number[];
  count: number;
  constructor(n: number) {
    this.parent = Array.from({ length: n }, (_, i) => i);
    this.size = Array(n).fill(1);
    this.count = n;
  }
  find(x: number): number {
    while (this.parent[x] !== x) {
      this.parent[x] = this.parent[this.parent[x]];
      x = this.parent[x];
    }
    return x;
  }
  union(a: number, b: number): boolean {
    let ra = this.find(a);
    let rb = this.find(b);
    if (ra === rb) return false;
    if (this.size[ra] < this.size[rb]) [ra, rb] = [rb, ra];
    this.parent[rb] = ra;
    this.size[ra] += this.size[rb];
    this.count--;
    return true;
  }
}

/** Corte de una partición dada por máscara de bits (bit v = lado del vértice v). */
export const cutOfMask = (edges: Edge[], mask: number) => {
  let c = 0;
  for (const [a, b] of edges) if (((mask >> a) & 1) !== ((mask >> b) & 1)) c++;
  return c;
};

/** Corte mínimo global por fuerza bruta (n ≤ 16): valor, número de cortes mínimos y uno de ellos. */
export function bruteMinCut(g: GraphSpec) {
  const { n, edges } = g;
  let best = Infinity;
  let count = 0;
  let first = 0;
  // el vértice n - 1 siempre en el lado 0: cada corte se cuenta una vez
  for (let mask = 1; mask < 1 << (n - 1); mask++) {
    const c = cutOfMask(edges, mask);
    if (c < best) {
      best = c;
      count = 1;
      first = mask;
    } else if (c === best) count++;
  }
  return { value: best, count, mask: first };
}

/** Corte máximo por fuerza bruta (n ≤ 16). */
export function bruteMaxCut(g: GraphSpec) {
  let best = 0;
  let arg = 0;
  for (let mask = 0; mask < 1 << (g.n - 1); mask++) {
    const c = cutOfMask(g.edges, mask);
    if (c > best) {
      best = c;
      arg = mask;
    }
  }
  return { value: best, mask: arg };
}

/** Normaliza un corte (máscara) para compararlo: el vértice n - 1 en el lado 0. */
export const canonMask = (mask: number, n: number) => ((mask >> (n - 1)) & 1 ? ~mask & ((1 << n) - 1) : mask);

export interface KargerStep {
  /** índice de la arista elegida para contraer */
  pick: number;
  /** grupo (representante) de cada vértice después de contraer */
  group: number[];
  /** color de cada vértice después de contraer (−1 si sigue solo) */
  color: number[];
  /** aristas contraídas hasta ahora (forman un bosque generador de cada supervértice) */
  tree: boolean[];
  /** aristas que siguen en el multigrafo (las que no son lazos) después de contraer */
  alive: number;
  /** probabilidad de no tocar el corte marcado en este paso, k / m_i, antes de contraer */
  mBefore: number;
}

/**
 * Una ejecución de Karger con la traza completa: en cada paso se elige una arista uniforme entre las que no son
 * lazos del multigrafo actual y se contrae. Devuelve los n − 2 pasos.
 */
export function kargerTrace(g: GraphSpec, seed: number): KargerStep[] {
  const { n, edges } = g;
  const R = rng(seed);
  const uf = new UnionFind(n);
  const color = Array(n).fill(-1);
  const tree = Array(edges.length).fill(false);
  let nextColor = 0;
  const steps: KargerStep[] = [];
  while (uf.count > 2) {
    const live: number[] = [];
    edges.forEach(([a, b], i) => {
      if (uf.find(a) !== uf.find(b)) live.push(i);
    });
    const pick = live[Math.floor(R.uniform() * live.length)];
    const [a, b] = edges[pick];
    const ra = uf.find(a);
    const rb = uf.find(b);
    const ca = color[a];
    const cb = color[b];
    const sa = uf.size[ra];
    const sb = uf.size[rb];
    let c: number;
    if (ca < 0 && cb < 0) c = nextColor++ % 6;
    else if (ca < 0) c = cb;
    else if (cb < 0) c = ca;
    else c = sa >= sb ? ca : cb;
    uf.union(a, b);
    tree[pick] = true;
    const root = uf.find(a);
    for (let v = 0; v < n; v++) if (uf.find(v) === root) color[v] = c;
    let alive = 0;
    for (const [x, y] of edges) if (uf.find(x) !== uf.find(y)) alive++;
    steps.push({
      pick,
      group: Array.from({ length: n }, (_, v) => uf.find(v)),
      color: [...color],
      tree: [...tree],
      alive,
      mBefore: live.length,
    });
  }
  return steps;
}

/**
 * Karger rápido para experimentos: permutación aleatoria de las aristas y union-find hasta dejar 2 componentes
 * (equivale a elegir en cada paso una arista uniforme entre las que no son lazos). Devuelve la máscara del corte.
 */
export function kargerOnce(g: GraphSpec, next: () => number): number {
  const { n, edges } = g;
  const order = edges.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const uf = new UnionFind(n);
  for (const i of order) {
    if (uf.count === 2) break;
    uf.union(edges[i][0], edges[i][1]);
  }
  const r0 = uf.find(0);
  let mask = 0;
  for (let v = 0; v < n; v++) if (uf.find(v) !== r0) mask |= 1 << v;
  return mask;
}

/** Coeficiente binomial en coma flotante. */
export function binom(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
}

/** log de la masa binomial P[Bin(k, p) = j]. */
const lgamma = (x: number): number => {
  // Lanczos (g = 7), suficiente para colas binomiales en una figura
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgamma(1 - x);
  x -= 1;
  let a = c[0];
  const t = x + 7.5;
  for (let i = 1; i < 9; i++) a += c[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
};
const logPmf = (k: number, j: number, p: number) =>
  lgamma(k + 1) - lgamma(j + 1) - lgamma(k - j + 1) + (j === 0 ? 0 : j * Math.log(p)) + (k - j === 0 ? 0 : (k - j) * Math.log(1 - p));

/** P[Bin(k, p) ≥ t], sumando en espacio logarítmico. */
export function binomTailGE(k: number, p: number, t: number): number {
  if (t <= 0) return 1;
  if (t > k) return 0;
  const logs: number[] = [];
  for (let j = t; j <= k; j++) logs.push(logPmf(k, j, p));
  const m = Math.max(...logs);
  return Math.min(1, Math.exp(m) * logs.reduce((s, l) => s + Math.exp(l - m), 0));
}

/** Bolas y cajas con d elecciones: carga final de cada caja. `next` da uniformes en [0, 1). */
export function throwBalls(n: number, m: number, d: number, next: () => number): Int32Array {
  const load = new Int32Array(n);
  for (let b = 0; b < m; b++) {
    let best = Math.floor(next() * n);
    for (let j = 1; j < d; j++) {
      const c = Math.floor(next() * n);
      if (load[c] < load[best]) best = c;
    }
    load[best]++;
  }
  return load;
}

export const maxOf = (a: ArrayLike<number>) => {
  let m = -Infinity;
  for (let i = 0; i < a.length; i++) if (a[i] > m) m = a[i];
  return m;
};

/** Entero con los miles separados por un espacio fino: 1 000 000 (igual en servidor y navegador). */
export const grp = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/** Formatea con signo menos tipográfico. */
export const fx = (x: number, d = 2) => x.toFixed(d).replace('-', '−');

/** Notación científica legible: 3.2 × 10⁻⁴. */
const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
export function sci(x: number, digits = 2): string {
  if (x === 0) return '0';
  if (x >= 1e-3 && x < 1e4) return String(Number(x.toPrecision(digits + 1)));
  let e = Math.floor(Math.log10(x) + 1e-9);
  let m = x / 10 ** e;
  if (Number(m.toFixed(digits - 1)) >= 10) {
    e += 1;
    m /= 10;
  }
  const exp = String(e)
    .split('')
    .map((ch) => SUP[ch] ?? ch)
    .join('');
  return `${m.toFixed(digits - 1)} × 10${exp}`;
}

/** Igual que sci, pero en TeX: para lecturas con fuente monoespaciada, que no tiene superíndices. */
export function sciTex(x: number, digits = 2): string {
  if (x === 0) return '0';
  if (x >= 1e-3 && x < 1e4) return String(Number(x.toPrecision(digits + 1)));
  let e = Math.floor(Math.log10(x) + 1e-9);
  let m = x / 10 ** e;
  if (Number(m.toFixed(digits - 1)) >= 10) {
    e += 1;
    m /= 10;
  }
  return `${m.toFixed(digits - 1)} \\times 10^{${e}}`;
}

/** Coordenadas de un grafo en un lienzo de w x h con margen. */
export const place = (p: Pt, w: number, h: number, pad: number): Pt => [Math.round((pad + p[0] * (w - 2 * pad)) * 100) / 100, Math.round((pad + p[1] * (h - 2 * pad)) * 100) / 100];
