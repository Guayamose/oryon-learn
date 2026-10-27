/*
  Utilidades de m01-l16: emparejamientos bipartitos con certificado (Hall y König), coloración voraz y DSatur,
  geometría de dibujos de grafos (cruces, caras, cintura) y conteo de cliques monocromáticos para Ramsey.
  Todo es determinista y sin dependencias: los widgets calculan en el cliente y en SSR igual.
*/

export type Edge = [number, number];

/* ------------------------------------------------------------------ */
/* Emparejamiento bipartito por caminos aumentantes                    */
/* ------------------------------------------------------------------ */

/** Grafo bipartito: adj[x] = puestos (índices de Y) vecinos del candidato x, en orden creciente. */
export interface Bip {
  nx: number;
  ny: number;
  adj: number[][];
}

export type MatchPhase = 'inicio' | 'busqueda' | 'camino' | 'aumento' | 'bloqueo' | 'final';

export interface MatchFrame {
  phase: MatchPhase;
  /** matchX[x] = y emparejado con x, o −1 */
  matchX: number[];
  /** raíz de la búsqueda en curso */
  root: number;
  /** vértices alcanzados por caminos alternantes desde la raíz (o, en el final, desde todos los X libres) */
  reachX: number[];
  reachY: number[];
  /** aristas (x, y) del árbol alternante que no están en el emparejamiento */
  tree: Edge[];
  /** camino aumentante como sucesión x0, y0, x1, y1, ..., y_k (índices alternos X / Y) */
  path: number[];
  /** final: conjunto violador S ⊆ X y su vecindad N(S) ⊆ Y (vacíos si M satura X) */
  S: number[];
  NS: number[];
  /** final: cubrimiento de König, (X \ Z) ∪ (Y ∩ Z) */
  coverX: number[];
  coverY: number[];
}

const sortNum = (a: number[]) => [...a].sort((p, q) => p - q);

/** Búsqueda en anchura alternante desde un conjunto de raíces de X. */
function alternatingBFS(g: Bip, matchX: number[], matchY: number[], roots: number[]) {
  const seenX = new Array(g.nx).fill(false);
  const seenY = new Array(g.ny).fill(false);
  const parentY = new Array(g.ny).fill(-1); // x desde el que se llegó a y
  const tree: Edge[] = [];
  const queue: number[] = [];
  for (const r of roots) {
    seenX[r] = true;
    queue.push(r);
  }
  let freeY = -1;
  while (queue.length && freeY < 0) {
    const x = queue.shift()!;
    for (const y of g.adj[x]) {
      if (seenY[y] || matchX[x] === y) continue;
      seenY[y] = true;
      parentY[y] = x;
      tree.push([x, y]);
      if (matchY[y] < 0) {
        freeY = y;
        break;
      }
      const x2 = matchY[y];
      if (!seenX[x2]) {
        seenX[x2] = true;
        queue.push(x2);
      }
    }
  }
  const reachX = seenX.flatMap((s, i) => (s ? [i] : []));
  const reachY = seenY.flatMap((s, i) => (s ? [i] : []));
  let path: number[] = [];
  if (freeY >= 0) {
    // reconstruye y_k, x_k, y_{k−1}, ... hasta la raíz y le da la vuelta
    const rev: number[] = [];
    let y = freeY;
    for (;;) {
      const x = parentY[y];
      rev.push(y, x);
      if (matchX[x] < 0) break;
      y = matchX[x];
    }
    path = rev.reverse();
  }
  return { reachX, reachY, tree, path };
}

/**
 * Algoritmo de caminos aumentantes, fotograma a fotograma. Procesa los candidatos en orden; para cada uno libre
 * busca un camino alternante hasta un puesto libre. Si lo encuentra, invierte el camino (|M| crece en 1); si no,
 * los alcanzados forman un conjunto S con |N(S)| = |S| − 1. Al final, Z = alcanzables desde los X libres da a la vez
 * el conjunto violador de máximo déficit S = X ∩ Z y el cubrimiento de König (X \ Z) ∪ (Y ∩ Z).
 */
export function matchingFrames(g: Bip): MatchFrame[] {
  const matchX = new Array(g.nx).fill(-1);
  const matchY = new Array(g.ny).fill(-1);
  const frames: MatchFrame[] = [];
  const base = (phase: MatchPhase, root = -1): MatchFrame => ({
    phase,
    matchX: [...matchX],
    root,
    reachX: [],
    reachY: [],
    tree: [],
    path: [],
    S: [],
    NS: [],
    coverX: [],
    coverY: [],
  });
  frames.push(base('inicio'));
  for (let x = 0; x < g.nx; x++) {
    if (matchX[x] >= 0) continue;
    const r = alternatingBFS(g, matchX, matchY, [x]);
    if (r.path.length) {
      frames.push({ ...base('camino', x), reachX: r.reachX, reachY: r.reachY, tree: r.tree, path: r.path });
      for (let i = 0; i < r.path.length; i += 2) {
        matchX[r.path[i]] = r.path[i + 1];
        matchY[r.path[i + 1]] = r.path[i];
      }
      frames.push({ ...base('aumento', x), path: r.path });
    } else {
      frames.push({ ...base('bloqueo', x), reachX: r.reachX, reachY: r.reachY, tree: r.tree, S: r.reachX, NS: r.reachY });
    }
  }
  const free = matchX.flatMap((y, i) => (y < 0 ? [i] : []));
  const z = free.length ? alternatingBFS(g, matchX, matchY, free) : { reachX: [] as number[], reachY: [] as number[], tree: [] as Edge[] };
  const inZX = new Set(z.reachX);
  frames.push({
    ...base('final'),
    reachX: z.reachX,
    reachY: z.reachY,
    tree: z.tree,
    S: sortNum(z.reachX),
    NS: sortNum(z.reachY),
    coverX: Array.from({ length: g.nx }, (_, i) => i).filter((i) => !inZX.has(i)),
    coverY: sortNum(z.reachY),
  });
  return frames;
}

/** Vecindad de un conjunto de candidatos. */
export function neighborhood(g: Bip, S: number[]): number[] {
  const s = new Set<number>();
  for (const x of S) for (const y of g.adj[x]) s.add(y);
  return sortNum([...s]);
}

/* ------------------------------------------------------------------ */
/* Coloración                                                          */
/* ------------------------------------------------------------------ */

export interface Graph {
  n: number;
  edges: Edge[];
}

export function adjacency(g: Graph): number[][] {
  const adj: number[][] = Array.from({ length: g.n }, () => []);
  for (const [a, b] of g.edges) {
    adj[a].push(b);
    adj[b].push(a);
  }
  return adj.map(sortNum);
}

/** Coloración voraz: cada vértice, en el orden dado, recibe el menor color (1, 2, ...) que no usa ningún vecino ya coloreado. */
export function greedyColoring(adj: number[][], order: number[]): number[] {
  const col = new Array(adj.length).fill(0);
  for (const v of order) {
    const used = new Set(adj[v].map((w) => col[w]));
    let c = 1;
    while (used.has(c)) c++;
    col[v] = c;
  }
  return col;
}

/**
 * DSatur (Brélaz, 1979): elige en cada paso el vértice sin color con más colores distintos entre sus vecinos
 * (saturación); empata por grado y luego por índice. Devuelve el orden en que colorea.
 */
export function dsaturOrder(adj: number[][]): number[] {
  const n = adj.length;
  const col = new Array(n).fill(0);
  const order: number[] = [];
  for (let step = 0; step < n; step++) {
    let best = -1;
    let bestSat = -1;
    let bestDeg = -1;
    for (let v = 0; v < n; v++) {
      if (col[v]) continue;
      const sat = new Set(adj[v].map((w) => col[w]).filter((c) => c > 0)).size;
      const deg = adj[v].length;
      if (sat > bestSat || (sat === bestSat && deg > bestDeg)) {
        best = v;
        bestSat = sat;
        bestDeg = deg;
      }
    }
    const used = new Set(adj[best].map((w) => col[w]));
    let c = 1;
    while (used.has(c)) c++;
    col[best] = c;
    order.push(best);
  }
  return order;
}

/** Número cromático exacto por vuelta atrás (solo para grafos pequeños, n ≤ 14). */
export function chromaticNumber(adj: number[][]): number {
  const n = adj.length;
  if (n === 0) return 0;
  const order = [...adj.keys()].sort((a, b) => adj[b].length - adj[a].length);
  const col = new Array(n).fill(0);
  const tryK = (k: number, i: number, used: number): boolean => {
    if (i === n) return true;
    const v = order[i];
    // rompe la simetría de colores: el vértice i solo puede estrenar el color used + 1
    for (let c = 1; c <= Math.min(k, used + 1); c++) {
      if (adj[v].some((w) => col[w] === c)) continue;
      col[v] = c;
      if (tryK(k, i + 1, Math.max(used, c))) return true;
      col[v] = 0;
    }
    return false;
  };
  for (let k = 1; k <= n; k++) {
    col.fill(0);
    if (tryK(k, 0, 0)) return k;
  }
  return n;
}

/* ------------------------------------------------------------------ */
/* Dibujos: cruces, caras y cintura                                    */
/* ------------------------------------------------------------------ */

type P = [number, number];
const orient = (a: P, b: P, c: P) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

function segPointDist(p: P, a: P, b: P) {
  const abx = b[0] - a[0];
  const aby = b[1] - a[1];
  const L = abx * abx + aby * aby;
  const t = L < 1e-12 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * abx + (p[1] - a[1]) * aby) / L));
  return Math.hypot(p[0] - (a[0] + t * abx), p[1] - (a[1] + t * aby));
}

/**
 * Pares de aristas que se cortan en el dibujo con segmentos rectos. Cuenta como cruce también un vértice apoyado
 * sobre una arista que no es suya (a menos de `tol`), porque ese dibujo tampoco es un dibujo plano.
 */
export function crossings(pos: P[], edges: Edge[], tol = 0.035): { pairs: [number, number][]; bad: Set<number> } {
  const pairs: [number, number][] = [];
  const bad = new Set<number>();
  for (let i = 0; i < edges.length; i++) {
    const [a, b] = edges[i];
    for (let j = i + 1; j < edges.length; j++) {
      const [c, d] = edges[j];
      if (a === c || a === d || b === c || b === d) continue;
      const d1 = orient(pos[a], pos[b], pos[c]);
      const d2 = orient(pos[a], pos[b], pos[d]);
      const d3 = orient(pos[c], pos[d], pos[a]);
      const d4 = orient(pos[c], pos[d], pos[b]);
      if (d1 * d2 < 0 && d3 * d4 < 0) {
        pairs.push([i, j]);
        bad.add(i);
        bad.add(j);
      }
    }
    for (let v = 0; v < pos.length; v++) {
      if (v === a || v === b) continue;
      if (segPointDist(pos[v], pos[a], pos[b]) < tol) {
        pairs.push([i, -1 - v]);
        bad.add(i);
      }
    }
  }
  return { pairs, bad };
}

/** Punto de corte de dos segmentos (se usa solo para marcar los cruces). */
export function intersection(p: P, q: P, r: P, s: P): P {
  const d = (q[0] - p[0]) * (s[1] - r[1]) - (q[1] - p[1]) * (s[0] - r[0]);
  const t = ((r[0] - p[0]) * (s[1] - r[1]) - (r[1] - p[1]) * (s[0] - r[0])) / d;
  return [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])];
}

/**
 * Número de caras de un dibujo plano (sin cruces) de un grafo, recorriendo el sistema de rotaciones: cada arista
 * dirigida (u, v) continúa por la arista de v que sigue a (v, u) en el orden angular. Cada órbita es una cara.
 */
export function countFaces(pos: P[], edges: Edge[]): number {
  const n = pos.length;
  const nbrs: number[][] = Array.from({ length: n }, () => []);
  for (const [a, b] of edges) {
    nbrs[a].push(b);
    nbrs[b].push(a);
  }
  const ang = (u: number, v: number) => Math.atan2(pos[v][1] - pos[u][1], pos[v][0] - pos[u][0]);
  for (let u = 0; u < n; u++) nbrs[u].sort((p, q) => ang(u, p) - ang(u, q));
  const seen = new Set<string>();
  let faces = 0;
  for (const [a, b] of edges) {
    for (const [s, t] of [
      [a, b],
      [b, a],
    ]) {
      if (seen.has(`${s},${t}`)) continue;
      faces++;
      let u = s;
      let v = t;
      while (!seen.has(`${u},${v}`)) {
        seen.add(`${u},${v}`);
        const list = nbrs[v];
        const i = list.indexOf(u);
        const w = list[(i - 1 + list.length) % list.length]; // siguiente en sentido horario: recorre la cara de la izquierda
        u = v;
        v = w;
      }
    }
  }
  return faces;
}

/** Componentes conexas (por búsqueda en anchura). */
export function components(n: number, edges: Edge[]): number {
  const adj: number[][] = Array.from({ length: n }, () => []);
  for (const [a, b] of edges) {
    adj[a].push(b);
    adj[b].push(a);
  }
  const seen = new Array(n).fill(false);
  let c = 0;
  for (let s = 0; s < n; s++) {
    if (seen[s]) continue;
    c++;
    const q = [s];
    seen[s] = true;
    while (q.length) {
      const u = q.shift()!;
      for (const w of adj[u])
        if (!seen[w]) {
          seen[w] = true;
          q.push(w);
        }
    }
  }
  return c;
}

/** Cintura (longitud del ciclo más corto), por BFS desde cada vértice. Infinity si el grafo es acíclico. */
export function girth(n: number, edges: Edge[]): number {
  const adj: number[][] = Array.from({ length: n }, () => []);
  for (const [a, b] of edges) {
    adj[a].push(b);
    adj[b].push(a);
  }
  let best = Infinity;
  for (let s = 0; s < n; s++) {
    const dist = new Array(n).fill(-1);
    const par = new Array(n).fill(-1);
    dist[s] = 0;
    const q = [s];
    while (q.length) {
      const u = q.shift()!;
      for (const w of adj[u]) {
        if (dist[w] < 0) {
          dist[w] = dist[u] + 1;
          par[w] = u;
          q.push(w);
        } else if (par[u] !== w) best = Math.min(best, dist[u] + dist[w] + 1);
      }
    }
  }
  return best;
}

/* ------------------------------------------------------------------ */
/* Ramsey: coloraciones de K_n y cliques monocromáticos                */
/* ------------------------------------------------------------------ */

export function binom(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
}

/** Valor esperado de K_k monocromáticos en una coloración uniforme de K_n: C(n, k) · 2^(1 − C(k, 2)). */
export const expectedMono = (n: number, k: number) => binom(n, k) * Math.pow(2, 1 - binom(k, 2));

/** Mayor n con E[X] < 1: la cota de Erdős dice R(k, k) > n. */
export function erdosThreshold(k: number): number {
  let n = k;
  while (expectedMono(n + 1, k) < 1) n++;
  return n;
}

/**
 * Coloración de K_n como dos máscaras de adyacencia (n ≤ 30): red[v] tiene el bit w si la arista vw es roja.
 * Las azules son el complemento.
 */
export interface Coloring {
  n: number;
  red: number[];
}

export function randomColoring(n: number, u: () => number): Coloring {
  const red = new Array(n).fill(0);
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++)
      if (u() < 0.5) {
        red[i] |= 1 << j;
        red[j] |= 1 << i;
      }
  return { n, red };
}

/** Coloración de Paley: arista roja si la diferencia es un residuo cuadrático módulo p (p primo, p ≡ 1 mod 4). */
export function paleyColoring(p: number): Coloring {
  const qr = new Set<number>();
  for (let x = 1; x < p; x++) qr.add((x * x) % p);
  const red = new Array(p).fill(0);
  for (let i = 0; i < p; i++)
    for (let j = i + 1; j < p; j++)
      if (qr.has((j - i) % p)) {
        red[i] |= 1 << j;
        red[j] |= 1 << i;
      }
  return { n: p, red };
}

export const isRed = (c: Coloring, i: number, j: number) => ((c.red[i] >> j) & 1) === 1;

function popcount(x: number) {
  let c = 0;
  while (x) {
    x &= x - 1;
    c++;
  }
  return c;
}

/** Máscaras de adyacencia del color dado (0 = rojo, 1 = azul). */
function colorAdj(c: Coloring, color: 0 | 1): number[] {
  const all = (1 << c.n) - 1;
  return c.red.map((m, v) => (color === 0 ? m : ~m & all & ~(1 << v)));
}

/** Cuenta los K_k monocromáticos (de los dos colores) por vuelta atrás sobre máscaras de candidatos. */
export function countMono(c: Coloring, k: number): number {
  let total = 0;
  for (const color of [0, 1] as const) {
    const adj = colorAdj(c, color);
    const rec = (cand: number, depth: number) => {
      if (depth === k) {
        total++;
        return;
      }
      if (popcount(cand) < k - depth) return;
      let m = cand;
      while (m) {
        const v = 31 - Math.clz32(m & -m);
        m &= m - 1;
        rec(cand & adj[v] & ~((1 << (v + 1)) - 1), depth + 1);
      }
    };
    for (let v = 0; v < c.n; v++) rec(adj[v] & ~((1 << (v + 1)) - 1), 1);
  }
  return total;
}

/** Primer K_k monocromático encontrado (vértices y color), o null. */
export function findMono(c: Coloring, k: number): { verts: number[]; color: 0 | 1 } | null {
  for (const color of [0, 1] as const) {
    const adj = colorAdj(c, color);
    const stack: number[] = [];
    const rec = (cand: number): boolean => {
      if (stack.length === k) return true;
      let m = cand;
      while (m) {
        const v = 31 - Math.clz32(m & -m);
        m &= m - 1;
        stack.push(v);
        if (rec(cand & adj[v] & ~((1 << (v + 1)) - 1))) return true;
        stack.pop();
      }
      return false;
    };
    for (let v = 0; v < c.n; v++) {
      stack.length = 0;
      stack.push(v);
      if (rec(adj[v] & ~((1 << (v + 1)) - 1))) return { verts: [...stack], color };
    }
  }
  return null;
}
