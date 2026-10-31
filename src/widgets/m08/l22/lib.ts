// Utilidades de los interactivos de m08-l22 (emparejamientos, asignación y flujo de coste mínimo).
// Sin dependencias: se puede probar con node (los tipos se eliminan al cargar).

/** Coordenada redondeada a centésimas (servidor y navegador coinciden). */
export const px = (v: number) => Math.round(v * 100) / 100;

/** Generador determinista (mulberry32). */
export function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Signo menos tipográfico en lecturas. */
export const fmtInt = (x: number) => (x < 0 ? `−${Math.abs(x)}` : String(x));

/* ------------------------------------------------------------------ */
/* Hopcroft-Karp (interactivo 1)                                       */
/* ------------------------------------------------------------------ */

export interface BGraph {
  nL: number;
  nR: number;
  /** adj[u] = vecinos derechos de u, en el orden en que los prueba la DFS */
  adj: number[][];
}

export type HKKind = 'start' | 'layers' | 'paths' | 'augment' | 'done';

export interface HKFrame {
  kind: HKKind;
  phase: number;
  /** emparejamiento que se dibuja: mL[u] = v o −1 */
  mL: number[];
  /** capa BFS de cada vértice (−1 = no alcanzado o más allá de la capa del sumidero) */
  layerL: number[];
  layerR: number[];
  /** longitud (en aristas) del camino aumentante más corto de la fase; 0 si no hay fase */
  Lstar: number;
  /** caminos aumentantes de la fase: [u0, v0, u1, v1, ..., uk, vk] */
  paths: number[][];
  /** longitudes de las fases hasta esta (incluida) */
  lengths: number[];
  cover?: { L: boolean[]; R: boolean[] };
}

const INF = 1e9;

export function edgeCount(g: BGraph) {
  return g.adj.reduce((a, l) => a + l.length, 0);
}

/** Ejecuta Hopcroft-Karp y devuelve los fotogramas de la animación. */
export function hopcroftKarpFrames(g: BGraph): HKFrame[] {
  const { nL, nR, adj } = g;
  const mL = new Array(nL).fill(-1);
  const mR = new Array(nR).fill(-1);
  const frames: HKFrame[] = [];
  const lengths: number[] = [];
  const blankL = () => new Array(nL).fill(-1);
  const blankR = () => new Array(nR).fill(-1);
  frames.push({ kind: 'start', phase: 0, mL: [...mL], layerL: blankL(), layerR: blankR(), Lstar: 0, paths: [], lengths: [] });
  let phase = 0;
  for (let guard = 0; guard < nL + 2; guard++) {
    // BFS por capas desde todos los vértices libres de la izquierda
    const dist = new Array(nL).fill(INF);
    const layerR = new Array(nR).fill(INF);
    const q: number[] = [];
    for (let u = 0; u < nL; u++)
      if (mL[u] === -1) {
        dist[u] = 0;
        q.push(u);
      }
    for (let h = 0; h < q.length; h++) {
      const u = q[h];
      for (const v of adj[u]) {
        if (layerR[v] === INF) layerR[v] = 2 * dist[u] + 1;
        const w = mR[v];
        if (w !== -1 && dist[w] === INF) {
          dist[w] = dist[u] + 1;
          q.push(w);
        }
      }
    }
    let Lstar = INF;
    for (let v = 0; v < nR; v++) if (mR[v] === -1 && layerR[v] < Lstar) Lstar = layerR[v];
    if (Lstar === INF) {
      // sin caminos aumentantes: certificado de König
      const zL = new Array(nL).fill(false);
      const zR = new Array(nR).fill(false);
      const qq: number[] = [];
      for (let u = 0; u < nL; u++)
        if (mL[u] === -1) {
          zL[u] = true;
          qq.push(u);
        }
      for (let h = 0; h < qq.length; h++) {
        const u = qq[h];
        for (const v of adj[u]) {
          if (v === mL[u] || zR[v]) continue;
          zR[v] = true;
          const w = mR[v];
          if (w !== -1 && !zL[w]) {
            zL[w] = true;
            qq.push(w);
          }
        }
      }
      frames.push({
        kind: 'done',
        phase,
        mL: [...mL],
        layerL: blankL(),
        layerR: blankR(),
        Lstar: 0,
        paths: [],
        lengths: [...lengths],
        cover: { L: zL.map((z) => !z), R: zR },
      });
      break;
    }
    phase++;
    lengths.push(Lstar);
    const layerL = dist.map((d) => (d === INF || 2 * d >= Lstar ? -1 : 2 * d));
    const layerRv = layerR.map((l) => (l === INF || l > Lstar ? -1 : l));
    frames.push({ kind: 'layers', phase, mL: [...mL], layerL, layerR: layerRv, Lstar, paths: [], lengths: [...lengths] });
    // DFS por el grafo de capas; aumenta en el acto (los caminos salen disjuntos en vértices)
    const before = [...mL];
    const dd = [...dist];
    const dfs = (u: number): number[] | null => {
      for (const v of adj[u]) {
        const w = mR[v];
        if (w === -1) {
          if (2 * dd[u] + 1 !== Lstar) continue;
          mR[v] = u;
          mL[u] = v;
          return [u, v];
        }
        if (dd[w] !== dd[u] + 1 || 2 * dd[w] >= Lstar) continue;
        const sub = dfs(w);
        if (!sub) continue;
        mR[v] = u;
        mL[u] = v;
        return [u, v, ...sub];
      }
      dd[u] = INF;
      return null;
    };
    const paths: number[][] = [];
    for (let u = 0; u < nL; u++)
      if (before[u] === -1) {
        const p = dfs(u);
        if (p) paths.push(p);
      }
    frames.push({ kind: 'paths', phase, mL: before, layerL, layerR: layerRv, Lstar, paths, lengths: [...lengths] });
    frames.push({ kind: 'augment', phase, mL: [...mL], layerL, layerR: layerRv, Lstar, paths, lengths: [...lengths] });
  }
  return frames;
}

/** Algoritmo simple (Kuhn): una DFS alternante por vértice izquierdo; cuenta aumentos y aristas examinadas. */
export function kuhnStats(g: BGraph) {
  const mR = new Array(g.nR).fill(-1);
  let augments = 0;
  let edges = 0;
  for (let s = 0; s < g.nL; s++) {
    const seen = new Array(g.nR).fill(false);
    const tryK = (u: number): boolean => {
      for (const v of g.adj[u]) {
        edges++;
        if (seen[v]) continue;
        seen[v] = true;
        if (mR[v] === -1 || tryK(mR[v])) {
          mR[v] = u;
          return true;
        }
      }
      return false;
    };
    if (tryK(s)) augments++;
  }
  return { augments, edges };
}

/** Grafo bipartito aleatorio con nL = nR = n y probabilidad p por arista (al menos una arista por vértice izquierdo). */
export function randomBGraph(n: number, p: number, seed: number): BGraph {
  const r = prng(seed * 7919 + 13);
  const adj: number[][] = [];
  for (let u = 0; u < n; u++) {
    const l: number[] = [];
    for (let v = 0; v < n; v++) if (r() < p) l.push(v);
    if (l.length === 0) l.push(Math.floor(r() * n));
    // orden de la DFS al azar
    for (let i = l.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [l[i], l[j]] = [l[j], l[i]];
    }
    adj.push(l);
  }
  return { nL: n, nR: n, adj };
}

/** Escalera: u_i ve primero a v_{i+1} y luego a v_i; la DFS de la primera fase se atasca y deja un único camino larguísimo. */
export function ladderGraph(n: number): BGraph {
  const adj: number[][] = [];
  for (let u = 0; u < n; u++) adj.push(u < n - 1 ? [u + 1, u] : [u]);
  return { nL: n, nR: n, adj };
}

export function toggleEdge(g: BGraph, u: number, v: number): BGraph {
  const adj = g.adj.map((l) => [...l]);
  const k = adj[u].indexOf(v);
  if (k >= 0) adj[u].splice(k, 1);
  else adj[u].push(v);
  return { ...g, adj };
}

/* ------------------------------------------------------------------ */
/* Algoritmo húngaro con potenciales (interactivo 2)                   */
/* ------------------------------------------------------------------ */

export type HKindH = 'start' | 'row' | 'grow' | 'augment' | 'done';

export interface HFrame {
  kind: HKindH;
  /** fila que se está insertando (0-based), −1 si ninguna */
  row: number;
  u: number[];
  v: number[];
  /** colRow[j] = fila emparejada con la columna j, o −1 */
  colRow: number[];
  /** filas y columnas del árbol alternante */
  S: boolean[];
  T: boolean[];
  delta: number;
  /** arista que se vuelve ajustada (o la que entra) en este paso */
  cell: [number, number] | null;
  /** celdas del camino aumentante (nuevo emparejamiento) */
  path: [number, number][];
  /** columna recién incorporada al árbol (para el texto) */
  col: number;
  /** si la columna nueva estaba libre */
  free: boolean;
}

/**
 * Algoritmo húngaro O(n^3) en la versión de caminos mínimos aumentantes (Kuhn-Munkres con potenciales,
 * tal como lo escriben Jonker-Volgenant y e-maxx): inserta las filas de una en una y hace crecer un árbol
 * alternante sobre aristas ajustadas, subiendo los potenciales lo justo para que aparezca una arista nueva.
 */
export function hungarianFrames(C: number[][]): HFrame[] {
  const n = C.length;
  const u = new Array(n + 1).fill(0);
  const v = new Array(n + 1).fill(0);
  const p = new Array(n + 1).fill(0); // p[j] = fila (1-based) de la columna j; p[0] = fila que se inserta
  const way = new Array(n + 1).fill(0);
  const frames: HFrame[] = [];
  const snap = (kind: HKindH, row: number, used: boolean[], extra: Partial<HFrame> = {}): HFrame => {
    const S = new Array(n).fill(false);
    const T = new Array(n).fill(false);
    for (let j = 1; j <= n; j++)
      if (used[j]) {
        T[j - 1] = true;
        if (p[j] > 0) S[p[j] - 1] = true;
      }
    if (used[0] && p[0] > 0) S[p[0] - 1] = true;
    return {
      kind,
      row,
      u: u.slice(1),
      v: v.slice(1),
      colRow: p.slice(1).map((r) => r - 1),
      S,
      T,
      delta: 0,
      cell: null,
      path: [],
      col: -1,
      free: false,
      ...extra,
    };
  };
  frames.push(snap('start', -1, new Array(n + 1).fill(false)));
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Array(n + 1).fill(Infinity);
    const minRow = new Array(n + 1).fill(0);
    const used = new Array(n + 1).fill(false);
    used[0] = true;
    frames.push(snap('row', i - 1, used));
    used[0] = false;
    for (let guard = 0; guard < 2 * n + 2; guard++) {
      used[j0] = true;
      const i0 = p[j0];
      let delta = Infinity;
      let j1 = -1;
      for (let j = 1; j <= n; j++)
        if (!used[j]) {
          const cur = C[i0 - 1][j - 1] - u[i0] - v[j];
          if (cur < minv[j]) {
            minv[j] = cur;
            way[j] = j0;
            minRow[j] = i0;
          }
          if (minv[j] < delta) {
            delta = minv[j];
            j1 = j;
          }
        }
      for (let j = 0; j <= n; j++) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else minv[j] -= delta;
      }
      const free = p[j1] === 0;
      // fotograma: potenciales ya ajustados, la columna j1 entra en el árbol
      const usedAfter = [...used];
      usedAfter[j1] = true;
      frames.push(snap('grow', i - 1, usedAfter, { delta, cell: [minRow[j1] - 1, j1 - 1], col: j1 - 1, free }));
      j0 = j1;
      if (free) break;
    }
    // invertir el camino alternante
    const path: [number, number][] = [];
    let jj = j0;
    while (jj !== 0) {
      const j1 = way[jj];
      p[jj] = p[j1];
      path.push([p[jj] - 1, jj - 1]);
      jj = j1;
    }
    frames.push(snap('augment', i - 1, new Array(n + 1).fill(false), { path }));
  }
  frames.push(snap('done', -1, new Array(n + 1).fill(false)));
  return frames;
}

export function assignmentCost(C: number[][], colRow: number[]) {
  let s = 0;
  colRow.forEach((r, j) => {
    if (r >= 0) s += C[r][j];
  });
  return s;
}

export const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

/* ------------------------------------------------------------------ */
/* Gale-Shapley (interactivo 3)                                        */
/* ------------------------------------------------------------------ */

export interface Proposal {
  from: number; // proponente
  to: number; // receptor
  /** aceptada (receptor libre), cambia (deja a otro) o rechazada */
  result: 'accept' | 'replace' | 'reject';
  displaced: number; // proponente que queda libre, o −1
}

/**
 * Aceptación diferida: P[i] es la lista del proponente i (receptores de mejor a peor), R[j] la del receptor j.
 * Devuelve match[i] = receptor del proponente i y el registro de propuestas.
 * Propone siempre el proponente libre de menor índice; el resultado no depende de ese orden.
 */
export function galeShapley(P: number[][], R: number[][]) {
  const n = P.length;
  const rank = R.map((l) => {
    const r = new Array(n).fill(0);
    l.forEach((i, k) => (r[i] = k));
    return r;
  });
  const next = new Array(n).fill(0);
  const eng = new Array(n).fill(-1); // eng[j] = proponente
  const match = new Array(n).fill(-1);
  const log: Proposal[] = [];
  for (let guard = 0; guard < n * n + 1; guard++) {
    let i = -1;
    for (let k = 0; k < n; k++)
      if (match[k] === -1) {
        i = k;
        break;
      }
    if (i === -1) break;
    const j = P[i][next[i]++];
    if (eng[j] === -1) {
      eng[j] = i;
      match[i] = j;
      log.push({ from: i, to: j, result: 'accept', displaced: -1 });
    } else if (rank[j][i] < rank[j][eng[j]]) {
      const d = eng[j];
      match[d] = -1;
      eng[j] = i;
      match[i] = j;
      log.push({ from: i, to: j, result: 'replace', displaced: d });
    } else log.push({ from: i, to: j, result: 'reject', displaced: -1 });
  }
  return { match, log };
}

/** Pares bloqueantes de un emparejamiento perfecto m (proponente → receptor). */
export function blockingPairs(P: number[][], R: number[][], m: number[]) {
  const n = P.length;
  const inv = new Array(n).fill(-1);
  m.forEach((j, i) => (inv[j] = i));
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++)
    for (const j of P[i]) {
      if (j === m[i]) break;
      if (R[j].indexOf(i) < R[j].indexOf(inv[j])) out.push([i, j]);
    }
  return out;
}

export function permutations(n: number): number[][] {
  const out: number[][] = [];
  const a = Array.from({ length: n }, (_, i) => i);
  const rec = (k: number) => {
    if (k === n) {
      out.push([...a]);
      return;
    }
    for (let i = k; i < n; i++) {
      [a[k], a[i]] = [a[i], a[k]];
      rec(k + 1);
      [a[k], a[i]] = [a[i], a[k]];
    }
  };
  rec(0);
  return out;
}

/** Todos los emparejamientos estables (fuerza bruta, n pequeño). */
export function allStable(P: number[][], R: number[][]) {
  return permutations(P.length).filter((m) => blockingPairs(P, R, m).length === 0);
}

/**
 * Mejor mentira para una persona: prueba las n! listas declaradas y evalúa con la lista verdadera.
 * side = 'P' si la persona es proponente, 'R' si es receptora. Devuelve el puesto real (0 = el mejor) con
 * la verdad, el mejor puesto alcanzable y una lista que lo consigue (la más parecida a la verdadera).
 */
export function bestLie(P: number[][], R: number[][], side: 'P' | 'R', who: number) {
  const n = P.length;
  const partnerOf = (PP: number[][], RR: number[][]) => {
    const { match } = galeShapley(PP, RR);
    if (side === 'P') return match[who];
    return match.indexOf(who);
  };
  const truthList = side === 'P' ? P[who] : R[who];
  const truthRank = truthList.indexOf(partnerOf(P, R));
  let bestRank = truthRank;
  let bestList = truthList;
  let bestDist = 0;
  const dist = (a: number[]) => a.reduce((s, x, k) => s + Math.abs(k - truthList.indexOf(x)), 0);
  for (const L of permutations(n)) {
    const PP = side === 'P' ? P.map((l, k) => (k === who ? L : l)) : P;
    const RR = side === 'R' ? R.map((l, k) => (k === who ? L : l)) : R;
    const r = truthList.indexOf(partnerOf(PP, RR));
    const d = dist(L);
    if (r < bestRank || (r === bestRank && r < truthRank && d < bestDist)) {
      bestRank = r;
      bestList = L;
      bestDist = d;
    }
  }
  return { truthRank, bestRank, bestList };
}
