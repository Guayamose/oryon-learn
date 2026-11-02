// Utilidades de los interactivos de m08-l32: FPTAS de la mochila, crecimiento dual del método primal-dual,
// redondeo por hiperplano de Goemans-Williamson y paisaje de la aproximabilidad.
import { rng } from '@/widgets/kit';

/** Redondeo a centésimas para coordenadas SVG (evita avisos de hidratación). */
export const px = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Mochila                                                            */
/* ------------------------------------------------------------------ */

export interface Knap {
  v: number[]; // valores (enteros grandes)
  w: number[]; // pesos enteros
  W: number; // capacidad
}

/** Óptimo exacto por programación dinámica sobre la capacidad (pesos enteros), con reconstrucción. */
export function knapExact({ v, w, W }: Knap): { value: number; set: number[] } {
  const n = v.length;
  const best = new Float64Array(W + 1);
  const take: Uint8Array[] = [];
  for (let i = 0; i < n; i++) {
    const t = new Uint8Array(W + 1);
    if (w[i] <= W) {
      for (let c = W; c >= w[i]; c--) {
        const cand = best[c - w[i]] + v[i];
        if (cand > best[c]) {
          best[c] = cand;
          t[c] = 1;
        }
      }
    }
    take.push(t);
  }
  const set: number[] = [];
  let c = W;
  for (let i = n - 1; i >= 0; i--) {
    if (take[i][c]) {
      set.push(i);
      c -= w[i];
    }
  }
  return { value: best[W], set: set.reverse() };
}

export interface FptasResult {
  K: number;
  scaled: number[]; // v'_i = floor(v_i / K)
  P: number; // suma de valores escalados
  cells: number; // n (P + 1): tamaño de la tabla de la programación dinámica por valor
  set: number[];
  value: number; // valor real del conjunto devuelto
}

/**
 * FPTAS de la mochila: K = eps * vmax / n, valores escalados floor(v / K) y programación dinámica por valor
 * (A[p] = peso mínimo para alcanzar exactamente el valor escalado p). Se supone que cada objeto cabe solo.
 */
export function knapFptas({ v, w, W }: Knap, eps: number): FptasResult {
  const n = v.length;
  const vmax = Math.max(...v);
  const K = (eps * vmax) / n;
  // el 1e-9 solo absorbe el ruido de coma flotante en cocientes que son enteros exactos
  const scaled = v.map((x) => Math.floor(x / K + 1e-9));
  const P = scaled.reduce((a, b) => a + b, 0);
  const A = new Float64Array(P + 1).fill(Infinity);
  A[0] = 0;
  const take: Uint8Array[] = [];
  for (let i = 0; i < n; i++) {
    const t = new Uint8Array(P + 1);
    const s = scaled[i];
    if (s > 0) {
      for (let p = P; p >= s; p--) {
        const cand = A[p - s] + w[i];
        if (cand < A[p]) {
          A[p] = cand;
          t[p] = 1;
        }
      }
    }
    take.push(t);
  }
  let p = 0;
  for (let q = P; q >= 0; q--) {
    if (A[q] <= W) {
      p = q;
      break;
    }
  }
  const set: number[] = [];
  for (let i = n - 1; i >= 0; i--) {
    if (take[i][p]) {
      set.push(i);
      p -= scaled[i];
    }
  }
  set.reverse();
  return { K, scaled, P, cells: n * (P + 1), set, value: set.reduce((a, i) => a + v[i], 0) };
}

/** Instancia al azar con valores grandes: n objetos, valores en [10^5, 10^6), pesos en [5, 40], capacidad 40 %. */
export function randomKnap(seed: number, n = 12): Knap {
  const r = rng(seed);
  const v = Array.from({ length: n }, () => r.int(100000, 999999));
  const w = Array.from({ length: n }, () => r.int(5, 40));
  const W = Math.floor(0.4 * w.reduce((a, b) => a + b, 0));
  return { v, w, W };
}

/**
 * Instancia trampa para un eps dado (m objetos pequeños): un objeto grande de valor 10^6 que está en toda buena
 * solución, m objetos A de valor 1.999 K (escalan a 1 y pierden casi la mitad) y un señuelo D de valor algo mayor
 * que m K (escala a m y no pierde nada) y algo más ligero que los m objetos A juntos. Tras escalar, «grande + D»
 * empata con «grande + todos los A» y pesa menos, así que la programación dinámica elige el señuelo.
 */
export function trapKnap(eps: number, m = 10): Knap {
  const n = m + 2;
  const vmax = 1_000_000;
  const K = (eps * vmax) / n;
  const a = Math.floor(1.999 * K);
  const d = Math.ceil(1.0001 * m * K);
  const v = [vmax, ...Array(m).fill(a), d];
  const w = [100 * m, ...Array(m).fill(100), 99 * m];
  return { v, w, W: 200 * m };
}

/* ------------------------------------------------------------------ */
/* Primal-dual para cobertura de conjuntos                            */
/* ------------------------------------------------------------------ */

export interface SetCoverInst {
  elems: string[]; // nombres de los elementos (aristas, en recubrimiento por vértices)
  sets: { label: string; cost: number; elems: number[] }[];
}

export interface PDEvent {
  t: number; // instante en que se ajustan
  sets: number[]; // conjuntos que entran a la vez
}

export interface PDRun {
  events: PDEvent[];
  freeze: number[]; // instante en que cada elemento queda cubierto (su y_e final)
  order: number[]; // conjuntos en orden de entrada
  pruned: number[]; // conjuntos que quedan tras la poda inversa
  f: number; // frecuencia máxima
  opt: number; // óptimo entero (fuerza bruta)
  optSets: number[];
}

const EPS = 1e-9;

/**
 * Crecimiento dual uniforme: todas las y_e de los elementos sin cubrir crecen a la vez a velocidad 1. Cuando un conjunto
 * se ajusta (sum_{e in S} y_e = c_S) entra en la solución y sus elementos quedan cubiertos y congelados. Si varios se
 * ajustan en el mismo instante, entran todos.
 */
export function primalDual(inst: SetCoverInst): PDRun {
  const nE = inst.elems.length;
  const m = inst.sets.length;
  const freeze = Array(nE).fill(Infinity);
  const paid = Array(m).fill(0); // sum de y_e, en el instante actual
  const inSol = Array(m).fill(false);
  const covered = Array(nE).fill(false);
  const events: PDEvent[] = [];
  const order: number[] = [];
  let t = 0;
  while (covered.some((c) => !c)) {
    const act = inst.sets.map((S) => S.elems.filter((e) => !covered[e]).length);
    let dt = Infinity;
    for (let j = 0; j < m; j++) if (!inSol[j] && act[j] > 0) dt = Math.min(dt, (inst.sets[j].cost - paid[j]) / act[j]);
    if (!Number.isFinite(dt)) break; // elemento sin conjunto: instancia inválida
    t += dt;
    for (let j = 0; j < m; j++) paid[j] += dt * act[j];
    const tight: number[] = [];
    for (let j = 0; j < m; j++) if (!inSol[j] && act[j] > 0 && paid[j] >= inst.sets[j].cost - EPS) tight.push(j);
    for (const j of tight) {
      inSol[j] = true;
      order.push(j);
      for (const e of inst.sets[j].elems) if (!covered[e]) {
        covered[e] = true;
        freeze[e] = t;
      }
    }
    events.push({ t, sets: tight });
  }
  // poda inversa: se recorre la solución en orden inverso y se quita cada conjunto que no hace falta
  let pruned = [...order];
  for (let k = order.length - 1; k >= 0; k--) {
    const rest = pruned.filter((j) => j !== order[k]);
    const cov = new Set(rest.flatMap((j) => inst.sets[j].elems));
    if (cov.size === nE) pruned = rest;
  }
  const f = Math.max(...inst.elems.map((_, e) => inst.sets.filter((S) => S.elems.includes(e)).length));
  // óptimo por fuerza bruta (m pequeño)
  let opt = Infinity;
  let optSets: number[] = [];
  for (let mask = 1; mask < 1 << m; mask++) {
    let c = 0;
    const cov = new Set<number>();
    const ss: number[] = [];
    for (let j = 0; j < m; j++) if ((mask >> j) & 1) {
      c += inst.sets[j].cost;
      ss.push(j);
      for (const e of inst.sets[j].elems) cov.add(e);
    }
    if (cov.size === nE && c < opt - EPS) {
      opt = c;
      optSets = ss;
    }
  }
  return { events, freeze, order, pruned, f, opt, optSets };
}

/** Estado en el instante tau: y_e y lo pagado por cada conjunto. */
export function pdState(inst: SetCoverInst, run: PDRun, tau: number) {
  const y = run.freeze.map((fz) => Math.min(tau, fz));
  const paid = inst.sets.map((S) => S.elems.reduce((a, e) => a + y[e], 0));
  const entered: number[] = [];
  for (const ev of run.events) if (ev.t <= tau + EPS) entered.push(...ev.sets);
  return { y, paid, entered, dual: y.reduce((a, b) => a + b, 0) };
}

/** Recubrimiento por vértices visto como cobertura de conjuntos: elementos = aristas, conjuntos = vértices. */
function vertexCover(names: string[], costs: number[], edges: [number, number][]): SetCoverInst {
  return {
    elems: edges.map(([a, b]) => `${names[a]}${names[b]}`),
    sets: names.map((nm, i) => ({ label: nm, cost: costs[i], elems: edges.map((e, k) => (e[0] === i || e[1] === i ? k : -1)).filter((k) => k >= 0) })),
  };
}

export const PD_PRESETS: Record<'conjuntos' | 'vertices' | 'k33', { label: string; inst: SetCoverInst }> = {
  conjuntos: {
    label: 'Conjuntos (f = 3)',
    inst: {
      elems: ['1', '2', '3', '4', '5', '6', '7', '8', '9'],
      sets: [
        { label: 'S₁', cost: 3, elems: [0, 1, 2, 3] },
        { label: 'S₂', cost: 2, elems: [0, 4, 5] },
        { label: 'S₃', cost: 4, elems: [2, 5, 6, 7] },
        { label: 'S₄', cost: 2, elems: [1, 6, 8] },
        { label: 'S₅', cost: 3, elems: [3, 4, 7, 8] },
        { label: 'S₆', cost: 1.5, elems: [0, 3] },
        { label: 'S₇', cost: 2.5, elems: [5, 7, 8] },
      ],
    },
  },
  vertices: {
    label: 'Vértices (f = 2)',
    inst: vertexCover(
      ['a', 'b', 'c', 'd', 'e', 'f'],
      [3, 1, 2, 4, 1, 2],
      [
        [0, 1],
        [0, 2],
        [1, 2],
        [1, 3],
        [2, 4],
        [3, 4],
        [3, 5],
        [4, 5],
      ],
    ),
  },
  k33: {
    label: 'K₃,₃ (peor caso)',
    inst: vertexCover(
      ['a', 'b', 'c', 'x', 'y', 'z'],
      [1, 1, 1, 1, 1, 1],
      [
        [0, 3],
        [0, 4],
        [0, 5],
        [1, 3],
        [1, 4],
        [1, 5],
        [2, 3],
        [2, 4],
        [2, 5],
      ],
    ),
  },
};

/* ------------------------------------------------------------------ */
/* Goemans-Williamson                                                 */
/* ------------------------------------------------------------------ */

/** Cociente entre la probabilidad de separar (theta / pi) y la aportación a la SDP ((1 - cos theta) / 2). */
export const gwRatio = (th: number) => (th / Math.PI) / ((1 - Math.cos(th)) / 2);

/** Mínimo de gwRatio en (0, pi] por búsqueda de sección áurea (la función es unimodal en ese intervalo). */
export function gwMin(): { theta: number; alpha: number } {
  let a = 1;
  let b = Math.PI;
  const g = (Math.sqrt(5) - 1) / 2;
  for (let i = 0; i < 80; i++) {
    const c = b - g * (b - a);
    const d = a + g * (b - a);
    if (gwRatio(c) < gwRatio(d)) b = d;
    else a = c;
  }
  const theta = (a + b) / 2;
  return { theta, alpha: gwRatio(theta) };
}

/* ------------------------------------------------------------------ */
/* Búsqueda local para MAX-CUT                                        */
/* ------------------------------------------------------------------ */

export interface CutGraph {
  n: number;
  edges: [number, number][];
  pos: [number, number][]; // posiciones en [0, 1]^2
}

/** Número de aristas cortadas por la asignación x (0/1 por vértice). */
export const cutSize = (g: CutGraph, x: number[]) => g.edges.reduce((a, [u, v]) => a + (x[u] !== x[v] ? 1 : 0), 0);

/** Para cada vértice: grado, aristas cortadas y ganancia de moverlo (no cortadas menos cortadas). */
export function vertexStats(g: CutGraph, x: number[]) {
  const deg = Array(g.n).fill(0);
  const cut = Array(g.n).fill(0);
  for (const [u, v] of g.edges) {
    deg[u]++;
    deg[v]++;
    if (x[u] !== x[v]) {
      cut[u]++;
      cut[v]++;
    }
  }
  return { deg, cut, gain: deg.map((d, i) => d - 2 * cut[i]) };
}

/** Máximo corte por fuerza bruta (el vértice 0 fijo en el lado 0). Solo para n pequeño. */
export function maxCutBrute(g: CutGraph): { value: number; x: number[] } {
  let best = -1;
  let bestMask = 0;
  for (let mask = 0; mask < 1 << (g.n - 1); mask++) {
    let c = 0;
    for (const [u, v] of g.edges) {
      const bu = u === 0 ? 0 : (mask >> (u - 1)) & 1;
      const bv = v === 0 ? 0 : (mask >> (v - 1)) & 1;
      if (bu !== bv) c++;
    }
    if (c > best) {
      best = c;
      bestMask = mask;
    }
  }
  return { value: best, x: Array.from({ length: g.n }, (_, u) => (u === 0 ? 0 : (bestMask >> (u - 1)) & 1)) };
}

/** Grafo aleatorio G(n, p) con los vértices en círculo; se rehace hasta que no haya vértices aislados. */
export function randomCutGraph(seed: number, n = 10, p = 0.4): CutGraph {
  for (let s = seed; ; s += 1000) {
    const r = rng(s);
    const edges: [number, number][] = [];
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (r.uniform() < p) edges.push([i, j]);
    const deg = Array(n).fill(0);
    for (const [u, v] of edges) {
      deg[u]++;
      deg[v]++;
    }
    if (deg.every((d) => d > 0)) {
      const pos = Array.from({ length: n }, (_, i) => {
        const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
        return [0.5 + 0.42 * Math.cos(a), 0.5 + 0.42 * Math.sin(a)] as [number, number];
      });
      return { n, edges, pos };
    }
  }
}

/** K_{4,4}: lado A arriba y lado B abajo. */
export const K44: CutGraph = {
  n: 8,
  edges: [0, 1, 2, 3].flatMap((a) => [4, 5, 6, 7].map((b) => [a, b] as [number, number])),
  pos: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [0.14 + 0.24 * (i % 4), i < 4 ? 0.12 : 0.88] as [number, number]),
};

/* ------------------------------------------------------------------ */
/* Paisaje de la aproximabilidad                                      */
/* ------------------------------------------------------------------ */

/** Un factor de aproximación como función del tamaño n (siempre >= 1; en maximización, OPT / ALG). */
export type Factor =
  | { kind: 'exact' } // resolver con exactitud es NP-difícil, sin más
  | { kind: 'eps' } // 1 + eps para todo eps > 0
  | { kind: 'const'; v: number }
  | { kind: 'ln'; c: number; add?: number } // c ln n + add
  | { kind: 'poly'; e: number } // n^e
  | { kind: 'inf' }; // ningún factor calculable en tiempo polinómico

export interface Problem {
  id: string;
  name: string;
  sense: 'min' | 'max';
  alg: Factor;
  algText: string;
  hard: Factor;
  hardText: string;
  ugc?: Factor;
  ugcText?: string;
  /** Fuerza el estado del hueco cuando los dos factores coinciden en el dibujo pero la pregunta sigue abierta. */
  closed?: boolean;
}

export function factorValue(f: Factor, n: number): number {
  switch (f.kind) {
    case 'exact':
    case 'eps':
      return 1;
    case 'const':
      return f.v;
    case 'ln':
      return f.c * Math.log(n) + (f.add ?? 0);
    case 'poly':
      return n ** f.e;
    case 'inf':
      return Infinity;
  }
}

/**
 * Resultados publicados (fuentes en el texto de la lección). Los factores de maximización se dan como OPT / ALG:
 * 0.878 de Goemans-Williamson aparece como 1 / 0.878 = 1.138.
 */
export const PROBLEMS: Problem[] = [
  {
    id: 'knap',
    name: 'Mochila',
    sense: 'max',
    alg: { kind: 'eps' },
    algText: 'FPTAS: $(1 - \\varepsilon)$ en tiempo $O(n^3/\\varepsilon)$ (Ibarra y Kim, 1975).',
    hard: { kind: 'exact' },
    hardText: 'Solo es NP-difícil resolverla con exactitud; admite algoritmos pseudopolinómicos.',
  },
  {
    id: 'sched',
    name: 'Planificación P||Cmax',
    sense: 'min',
    alg: { kind: 'eps' },
    algText: 'PTAS (Hochbaum y Shmoys, 1987); con $m$ fijo, el de Graham (1969), con $m^{\\lceil m/\\varepsilon \\rceil}$ asignaciones.',
    hard: { kind: 'eps' },
    hardText: 'Fuertemente NP-difícil: no admite FPTAS salvo que P = NP.',
  },
  {
    id: 'etsp',
    name: 'TSP euclídeo',
    sense: 'min',
    alg: { kind: 'eps' },
    algText: 'PTAS en el plano (Arora, 1998; Mitchell, 1999), con tiempo $n(\\log n)^{O(1/\\varepsilon)}$.',
    hard: { kind: 'exact' },
    hardText: 'NP-difícil incluso en el plano (Papadimitriou, 1977). No se conoce FPTAS, y el argumento de la dureza fuerte no lo excluye directamente porque las longitudes no son enteras.',
    closed: false,
  },
  {
    id: 'tsp',
    name: 'TSP métrico',
    sense: 'min',
    alg: { kind: 'const', v: 1.5 },
    algText: '$3/2$ (Christofides, 1976); mejorado a $3/2 - 10^{-36}$ por Karlin, Klein y Oveis Gharan (2021).',
    hard: { kind: 'const', v: 123 / 122 },
    hardText: 'NP-difícil por debajo de $123/122 \\approx 1.008$ (Karpinski, Lampis y Schmied, 2015).',
  },
  {
    id: 'steiner',
    name: 'Árbol de Steiner',
    sense: 'min',
    alg: { kind: 'const', v: Math.log(4) },
    algText: '$\\ln 4 + \\varepsilon \\approx 1.39$ (Byrka, Grandoni, Rothvoß y Sanità, 2013). El primal-dual da 2.',
    hard: { kind: 'const', v: 96 / 95 },
    hardText: 'NP-difícil por debajo de $96/95 \\approx 1.01$ (Chlebík y Chlebíková, 2008).',
  },
  {
    id: 'max3sat',
    name: 'MAX-E3SAT',
    sense: 'max',
    alg: { kind: 'const', v: 8 / 7 },
    algText: '$7/8$ con una asignación al azar, desaleatorizada por esperanzas condicionadas.',
    hard: { kind: 'const', v: 8 / 7 },
    hardText: 'NP-difícil $7/8 + \\varepsilon$ para todo $\\varepsilon > 0$ (Håstad, 2001): umbral exacto.',
  },
  {
    id: 'maxcut',
    name: 'MAX-CUT',
    sense: 'max',
    alg: { kind: 'const', v: 1 / 0.878567 },
    algText: '$\\alpha_{GW} \\approx 0.878$ con SDP y un hiperplano aleatorio (Goemans y Williamson, 1995).',
    hard: { kind: 'const', v: 17 / 16 },
    hardText: 'NP-difícil $16/17 + \\varepsilon \\approx 0.941$ (Håstad, 2001, con el gadget de Trevisan, Sorkin, Sudan y Williamson, 2000).',
    ugc: { kind: 'const', v: 1 / 0.878567 },
    ugcText: 'Con la UGC, $\\alpha_{GW} + \\varepsilon$ es NP-difícil (Khot, Kindler, Mossel y O’Donnell, 2007): Goemans-Williamson es óptimo.',
  },
  {
    id: 'vc',
    name: 'Recubrimiento por vértices',
    sense: 'min',
    alg: { kind: 'const', v: 2 },
    algText: '2 por primal-dual, por redondeo del LP o con un emparejamiento maximal.',
    hard: { kind: 'const', v: Math.SQRT2 },
    hardText: 'NP-difícil $\\sqrt 2 - \\varepsilon$ (Khot, Minzer y Safra, 2018); antes, $1.36$ (Dinur y Safra, 2005).',
    ugc: { kind: 'const', v: 2 },
    ugcText: 'Con la UGC, $2 - \\varepsilon$ es NP-difícil (Khot y Regev, 2008): el factor 2 es óptimo.',
  },
  {
    id: 'kcenter',
    name: 'k-centro',
    sense: 'min',
    alg: { kind: 'const', v: 2 },
    algText: '2 con el voraz del punto más lejano (Gonzalez, 1985).',
    hard: { kind: 'const', v: 2 },
    hardText: 'NP-difícil $2 - \\varepsilon$ por reducción con hueco desde el conjunto dominante (Hsu y Nemhauser, 1979).',
  },
  {
    id: 'setcover',
    name: 'Cobertura de conjuntos',
    sense: 'min',
    alg: { kind: 'ln', c: 1, add: 1 },
    algText: '$H_n \\le \\ln n + 1$ con el voraz (Johnson, 1974; Lovász, 1975; Chvátal, 1979).',
    hard: { kind: 'ln', c: 0.99 },
    hardText: '$(1 - \\varepsilon)\\ln n$ es NP-difícil (Dinur y Steurer, 2014); Feige (1998) lo probó suponiendo $\\mathrm{NP} \\not\\subseteq \\mathrm{DTIME}(n^{O(\\log\\log n)})$. Aquí, $\\varepsilon = 0.01$.',
  },
  {
    id: 'clique',
    name: 'Clique máximo',
    sense: 'max',
    alg: { kind: 'poly', e: 1 },
    algText: 'Ningún algoritmo conocido baja de $n/\\mathrm{polylog}\\, n$ (Feige, 2004); aquí se dibuja como $n$.',
    hard: { kind: 'poly', e: 0.99 },
    hardText: '$n^{1 - \\varepsilon}$ es NP-difícil (Håstad, 1999, con aleatoriedad; Zuckerman, 2007). Aquí, $\\varepsilon = 0.01$.',
  },
  {
    id: 'gtsp',
    name: 'TSP general',
    sense: 'min',
    alg: { kind: 'inf' },
    algText: 'Ningún factor: ni siquiera $2^n$.',
    hard: { kind: 'inf' },
    hardText: 'Si hubiera un factor $\\rho(n)$ calculable en tiempo polinómico, se decidiría el ciclo hamiltoniano (Sahni y Gonzalez, 1976).',
  },
];
