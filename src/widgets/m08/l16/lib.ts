// Utilidades de m08-l16: cadena de matrices, programación dinámica en árboles (conjunto independiente y rerooting)
// y Held-Karp con máscaras de bits. Todo es cálculo entero o con redondeo explícito, para que servidor y navegador
// produzcan exactamente el mismo marcado.

export const px = (x: number) => Math.round(x * 100) / 100;

/** Número compacto: 950, 12.3k, 4.01M. */
export function compact(x: number): string {
  const a = Math.abs(x);
  if (a < 1e4) return String(Math.round(x));
  if (a < 1e6) return `${(x / 1e3).toFixed(a < 1e5 ? 1 : 0)}k`;
  if (a < 1e9) return `${(x / 1e6).toFixed(a < 1e7 ? 2 : 1)}M`;
  return `${(x / 1e9).toFixed(2)}G`;
}

/** Número con separador de miles fino: 268 000. */
export function thousands(x: number): string {
  return Math.round(x)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** Potencia de diez legible: 6.08·10¹⁶. */
const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };
export function sci(x: number, digits = 2): string {
  if (x < 1e5) return thousands(x);
  const e = Math.floor(Math.log10(x));
  let m = x / 10 ** e;
  let ee = e;
  if (Number(m.toFixed(digits)) >= 10) {
    m /= 10;
    ee += 1;
  }
  return `${m.toFixed(digits)}·10${String(ee)
    .split('')
    .map((c) => SUP[c])
    .join('')}`;
}

/* ------------------------------------------------------------------ */
/* Cadena de multiplicaciones de matrices                              */
/* ------------------------------------------------------------------ */

export interface ChainResult {
  n: number;
  m: number[][]; // m[i][j]: coste mínimo de A_i···A_j (índices desde 0)
  s: number[][]; // s[i][j]: k óptimo, el producto se parte en (A_i..A_k)(A_{k+1}..A_j)
  order: [number, number][]; // celdas en el orden de rellenado (por longitud, de izquierda a derecha)
}

export function matrixChain(p: number[]): ChainResult {
  const n = p.length - 1;
  const m = Array.from({ length: n }, () => Array(n).fill(0));
  const s = Array.from({ length: n }, () => Array(n).fill(-1));
  const order: [number, number][] = [];
  for (let i = 0; i < n; i++) order.push([i, i]);
  for (let L = 2; L <= n; L++) {
    for (let i = 0; i + L - 1 < n; i++) {
      const j = i + L - 1;
      let best = Infinity;
      for (let k = i; k < j; k++) {
        const c = m[i][k] + m[k + 1][j] + p[i] * p[k + 1] * p[j + 1];
        if (c < best) {
          best = c;
          s[i][j] = k;
        }
      }
      m[i][j] = best;
      order.push([i, j]);
    }
  }
  return { n, m, s, order };
}

/** Coste de cada candidato k para la celda (i, j). */
export function candidates(p: number[], m: number[][], i: number, j: number) {
  const out: { k: number; left: number; right: number; join: number; total: number }[] = [];
  for (let k = i; k < j; k++) {
    const join = p[i] * p[k + 1] * p[j + 1];
    out.push({ k, left: m[i][k], right: m[k + 1][j], join, total: m[i][k] + m[k + 1][j] + join });
  }
  return out;
}

export const leftToRight = (p: number[]) => {
  let c = 0;
  for (let k = 1; k < p.length - 1; k++) c += p[0] * p[k] * p[k + 1];
  return c;
};

/** Coste del peor parentizado (la misma recurrencia con máx). */
export function worstChain(p: number[]) {
  const n = p.length - 1;
  const M = Array.from({ length: n }, () => Array(n).fill(0));
  for (let L = 2; L <= n; L++)
    for (let i = 0; i + L - 1 < n; i++) {
      const j = i + L - 1;
      let w = -Infinity;
      for (let k = i; k < j; k++) w = Math.max(w, M[i][k] + M[k + 1][j] + p[i] * p[k + 1] * p[j + 1]);
      M[i][j] = w;
    }
  return M[0][n - 1];
}

export function parenString(s: number[][], i: number, j: number): string {
  if (i === j) return `A${i + 1}`;
  const k = s[i][j];
  return `(${parenString(s, i, k)}${parenString(s, k + 1, j)})`;
}

export function catalan(n: number) {
  let c = 1;
  for (let k = 0; k < n; k++) c = (c * 2 * (2 * k + 1)) / (k + 2);
  return Math.round(c);
}

/* ------------------------------------------------------------------ */
/* Árboles                                                             */
/* ------------------------------------------------------------------ */

export interface WTree {
  /** aristas no dirigidas como lista de adyacencia; los nodos son 0..n-1 */
  adj: number[][];
  w: number[];
}

export interface Rooted {
  root: number;
  parent: number[];
  children: number[][];
  depth: number[];
  post: number[]; // postorden iterativo
  pre: number[]; // preorden iterativo
}

export function rootAt(t: WTree, root: number): Rooted {
  const n = t.w.length;
  const parent = Array(n).fill(-1);
  const children: number[][] = Array.from({ length: n }, () => []);
  const depth = Array(n).fill(0);
  const pre: number[] = [];
  const stack = [root];
  const seen = Array(n).fill(false);
  seen[root] = true;
  while (stack.length) {
    const u = stack.pop() as number;
    pre.push(u);
    // hijos en orden creciente de índice: se apilan al revés
    const ch = t.adj[u].filter((v) => !seen[v]).sort((a, b) => a - b);
    for (const v of ch) {
      seen[v] = true;
      parent[v] = u;
      depth[v] = depth[u] + 1;
    }
    children[u] = ch;
    for (let q = ch.length - 1; q >= 0; q--) stack.push(ch[q]);
  }
  // postorden: hijos antes que el padre, en el orden natural de izquierda a derecha
  const post: number[] = [];
  const st: [number, number][] = [[root, 0]];
  while (st.length) {
    const top = st[st.length - 1];
    const [u, idx] = top;
    if (idx < children[u].length) {
      top[1]++;
      st.push([children[u][idx], 0]);
    } else {
      post.push(u);
      st.pop();
    }
  }
  return { root, parent, children, depth, post, pre };
}

/** Posiciones (en unidades de hueco) con un dibujo ordenado: hojas consecutivas, padres en el centro de sus hijos. */
export function layoutTree(r: Rooted) {
  const n = r.parent.length;
  const x = Array(n).fill(0);
  let next = 0;
  for (const u of r.post) {
    const ch = r.children[u];
    if (ch.length === 0) x[u] = next++;
    else x[u] = (x[ch[0]] + x[ch[ch.length - 1]]) / 2;
  }
  const maxDepth = Math.max(...r.depth);
  return { x, slots: Math.max(1, next), maxDepth };
}

export interface MisStep {
  node: number; // nodo que se calcula en este paso
  inc: number[]; // valor con el nodo (NaN si aún no calculado)
  exc: number[]; // valor sin el nodo
}

export function misSteps(t: WTree, r: Rooted): { steps: MisStep[]; inc: number[]; exc: number[]; chosen: boolean[] } {
  const n = t.w.length;
  const inc = Array(n).fill(NaN);
  const exc = Array(n).fill(NaN);
  const steps: MisStep[] = [];
  for (const u of r.post) {
    let a = t.w[u];
    let b = 0;
    for (const c of r.children[u]) {
      a += exc[c];
      b += Math.max(inc[c], exc[c]);
    }
    inc[u] = a;
    exc[u] = b;
    steps.push({ node: u, inc: inc.slice(), exc: exc.slice() });
  }
  // reconstrucción de arriba abajo
  const chosen = Array(n).fill(false);
  for (const u of r.pre) {
    const p = r.parent[u];
    // si el padre está, el hijo no puede estar; si no, el padre usó max(con, sin) y elegimos el que lo alcanza
    chosen[u] = p >= 0 && chosen[p] ? false : inc[u] >= exc[u];
  }
  return { steps, inc, exc, chosen };
}

export interface RerootResult {
  W: number[]; // peso del subárbol
  down: number[]; // suma ponderada de distancias dentro del subárbol
  ans: number[]; // suma ponderada de distancias a todos los nodos
}

export function reroot(t: WTree, r: Rooted): RerootResult {
  const n = t.w.length;
  const W = Array(n).fill(0);
  const down = Array(n).fill(0);
  for (const u of r.post) {
    W[u] = t.w[u];
    down[u] = 0;
    for (const c of r.children[u]) {
      W[u] += W[c];
      down[u] += down[c] + W[c];
    }
  }
  const total = W[r.root];
  const ans = Array(n).fill(0);
  ans[r.root] = down[r.root];
  for (const u of r.pre) for (const c of r.children[u]) ans[c] = ans[u] - W[c] + (total - W[c]);
  return { W, down, ans };
}

/** Distancias por BFS desde cada nodo: la versión cuadrática, para contar y comparar. */
export function bruteDistSums(t: WTree) {
  const n = t.w.length;
  const out = Array(n).fill(0);
  for (let s = 0; s < n; s++) {
    const d = Array(n).fill(-1);
    d[s] = 0;
    const q = [s];
    for (let h = 0; h < q.length; h++) {
      const u = q[h];
      for (const v of t.adj[u])
        if (d[v] < 0) {
          d[v] = d[u] + 1;
          q.push(v);
        }
    }
    for (let v = 0; v < n; v++) out[s] += t.w[v] * d[v];
  }
  return out;
}

export function fromParents(parents: number[], w: number[]): WTree {
  const n = w.length;
  const adj: number[][] = Array.from({ length: n }, () => []);
  parents.forEach((p, v) => {
    if (p >= 0) {
      adj[p].push(v);
      adj[v].push(p);
    }
  });
  return { adj, w: w.slice() };
}

/* ------------------------------------------------------------------ */
/* Held-Karp                                                           */
/* ------------------------------------------------------------------ */

export interface HK {
  n: number;
  /** dp[S * n + j]: camino más corto que sale de 0, visita exactamente {0} ∪ S y termina en j ∈ S (S ⊆ {1..n-1} como máscara sobre los bits 1..n-1) */
  dp: Float64Array;
  par: Int8Array;
  full: number;
  tour: number; // longitud del ciclo óptimo
  last: number; // última ciudad antes de volver a 0
}

export function heldKarp(D: number[][]): HK {
  const n = D.length;
  const size = 1 << n;
  const dp = new Float64Array(size * n).fill(Infinity);
  const par = new Int8Array(size * n).fill(-1);
  for (let j = 1; j < n; j++) {
    dp[(1 << j) * n + j] = D[0][j];
    par[(1 << j) * n + j] = 0;
  }
  // máscaras en orden creciente: S \ {j} < S, así que el subproblema ya está calculado
  for (let S = 2; S < size; S += 2) {
    for (let j = 1; j < n; j++) {
      if (!(S & (1 << j))) continue;
      const P = S ^ (1 << j);
      if (P === 0) continue;
      let best = Infinity;
      let arg = -1;
      for (let i = 1; i < n; i++) {
        if (!(P & (1 << i))) continue;
        const c = dp[P * n + i] + D[i][j];
        if (c < best - 1e-12) {
          best = c;
          arg = i;
        }
      }
      dp[S * n + j] = best;
      par[S * n + j] = arg;
    }
  }
  const full = size - 2;
  let tour = Infinity;
  let last = -1;
  for (let j = 1; j < n; j++) {
    const c = dp[full * n + j] + D[j][0];
    if (c < tour - 1e-12) {
      tour = c;
      last = j;
    }
  }
  return { n, dp, par, full, tour, last };
}

/** Camino óptimo del estado (S, j): lista de ciudades desde 0 hasta j, y la cadena de subconjuntos recorrida. */
export function hkPath(h: HK, S: number, j: number): { path: number[]; chain: number[] } {
  const path: number[] = [];
  const chain: number[] = [];
  let s = S;
  let v = j;
  while (v > 0 && s) {
    path.push(v);
    chain.push(s);
    const p = h.par[s * h.n + v];
    s ^= 1 << v;
    v = p;
  }
  path.push(0);
  chain.push(0);
  return { path: path.reverse(), chain: chain.reverse() };
}

export const popcount = (x: number) => {
  let c = 0;
  while (x) {
    x &= x - 1;
    c++;
  }
  return c;
};

export function factorial(n: number) {
  let f = 1;
  for (let k = 2; k <= n; k++) f *= k;
  return f;
}
