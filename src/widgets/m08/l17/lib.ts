/*
  Utilidades compartidas por los interactivos de m08-l17 (programación dinámica avanzada).
  - Semianillos y la programación dinámica genérica sobre un DAG pequeño (con pasada hacia atrás para
    repartir el «peso» de los caminos entre las aristas).
  - Envolvente inferior de rectas (convex hull trick) con aritmética exacta sobre enteros escalados.
  - Matrices de coste de una transición, comprobación de la desigualdad cuadrangular y simulación de la
    optimización por divide y vencerás.
*/
import { rng } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/** Número con signo menos tipográfico, sin «−0» y sin ceros finales. */
export function short(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  const r = Number(x.toFixed(digits));
  const v = Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r;
  return String(v).replace('-', '−');
}

/** Igual que short pero para LaTeX. */
export function texShort(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '\\infty' : '-\\infty';
  const r = Number(x.toFixed(digits));
  const v = Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r;
  return String(v);
}

/** Coordenada SVG redondeada a centésimas (evita discrepancias de hidratación). */
export const px = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Semianillos                                                         */
/* ------------------------------------------------------------------ */

export type SrKey = 'bool' | 'minplus' | 'maxplus' | 'count' | 'prob' | 'viterbi' | 'widest' | 'logsum';

export interface SemiringDef {
  key: SrKey;
  /** nombre corto para el selector */
  label: string;
  /** (⊕, ⊗) en LaTeX */
  pair: string;
  zero: number;
  one: number;
  /** ⊕ y ⊗; T solo lo usa el semianillo logarítmico */
  plus: (a: number, b: number, T: number) => number;
  times: (a: number, b: number) => number;
  /** valor de una arista a partir de su peso entero w y de su probabilidad de transición p */
  lift: (w: number, p: number) => number;
  /** ⊕ elige uno de sus argumentos (min, max, ∨): hay un camino ganador */
  selective: boolean;
  /** qué significa el valor en el destino */
  meaning: string;
  /** cómo se interpreta cada arista */
  edgeMeaning: string;
  fmt: (v: number) => string;
  /** fórmula numérica de la recurrencia en un nodo: términos (valor del padre, valor de la arista) */
  numTex: (terms: [number, number][], T: number) => string;
}

const logaddexp = (a: number, b: number) => {
  if (a === -Infinity) return b;
  if (b === -Infinity) return a;
  const m = Math.max(a, b);
  return m + Math.log(Math.exp(a - m) + Math.exp(b - m));
};

const tx = (v: number, d = 2) => texShort(v, d);
const join = (xs: string[]) => xs.join(',\\; ');

export const SEMIRINGS: Record<SrKey, SemiringDef> = {
  bool: {
    key: 'bool',
    label: 'Booleano (∨, ∧)',
    pair: '(\\lor,\\, \\land)',
    zero: 0,
    one: 1,
    plus: (a, b) => (a || b ? 1 : 0),
    times: (a, b) => (a && b ? 1 : 0),
    lift: () => 1,
    selective: true,
    meaning: '¿hay algún camino?',
    edgeMeaning: 'cada arista activa vale «verdadero»',
    fmt: (v) => (v ? 'V' : 'F'),
    numTex: (t) => t.map(([a, w]) => `(${a ? 'V' : 'F'} \\land ${w ? 'V' : 'F'})`).join(' \\lor '),
  },
  minplus: {
    key: 'minplus',
    label: 'Tropical (min, +)',
    pair: '(\\min,\\, +)',
    zero: Infinity,
    one: 0,
    plus: (a, b) => Math.min(a, b),
    times: (a, b) => a + b,
    lift: (w) => w,
    selective: true,
    meaning: 'longitud del camino más corto',
    edgeMeaning: 'cada arista vale su longitud $w$',
    fmt: (v) => short(v, 0),
    numTex: (t) => (t.length === 1 ? `${tx(t[0][0])} + ${tx(t[0][1])}` : `\\min(${join(t.map(([a, w]) => `${tx(a)} + ${tx(w)}`))})`),
  },
  maxplus: {
    key: 'maxplus',
    label: 'Ártico (max, +)',
    pair: '(\\max,\\, +)',
    zero: -Infinity,
    one: 0,
    plus: (a, b) => Math.max(a, b),
    times: (a, b) => a + b,
    lift: (w) => w,
    selective: true,
    meaning: 'longitud del camino más largo (ruta crítica)',
    edgeMeaning: 'cada arista vale su duración $w$',
    fmt: (v) => short(v, 0),
    numTex: (t) => (t.length === 1 ? `${tx(t[0][0])} + ${tx(t[0][1])}` : `\\max(${join(t.map(([a, w]) => `${tx(a)} + ${tx(w)}`))})`),
  },
  count: {
    key: 'count',
    label: 'Conteo (+, ×)',
    pair: '(+,\\, \\times)',
    zero: 0,
    one: 1,
    plus: (a, b) => a + b,
    times: (a, b) => a * b,
    lift: () => 1,
    selective: false,
    meaning: 'número de caminos distintos',
    edgeMeaning: 'cada arista vale 1',
    fmt: (v) => short(v, 0),
    numTex: (t) => t.map(([a, w]) => `${tx(a)} \\cdot ${tx(w)}`).join(' + '),
  },
  prob: {
    key: 'prob',
    label: 'Probabilidad (+, ×)',
    pair: '(+,\\, \\times)',
    zero: 0,
    one: 1,
    plus: (a, b) => a + b,
    times: (a, b) => a * b,
    lift: (_w, p) => p,
    selective: false,
    meaning: 'probabilidad de que el paseo aleatorio pase por el nodo',
    edgeMeaning: 'cada arista vale $p = w / \\sum w_{\\text{salida}}$',
    fmt: (v) => short(v, 3),
    numTex: (t) => t.map(([a, w]) => `${tx(a, 3)} \\cdot ${tx(w)}`).join(' + '),
  },
  viterbi: {
    key: 'viterbi',
    label: 'Viterbi (max, ×)',
    pair: '(\\max,\\, \\times)',
    zero: 0,
    one: 1,
    plus: (a, b) => Math.max(a, b),
    times: (a, b) => a * b,
    lift: (_w, p) => p,
    selective: true,
    meaning: 'probabilidad del camino más probable',
    edgeMeaning: 'cada arista vale $p = w / \\sum w_{\\text{salida}}$',
    fmt: (v) => short(v, 3),
    numTex: (t) => (t.length === 1 ? `${tx(t[0][0], 3)} \\cdot ${tx(t[0][1])}` : `\\max(${join(t.map(([a, w]) => `${tx(a, 3)} \\cdot ${tx(w)}`))})`),
  },
  widest: {
    key: 'widest',
    label: 'Cuello de botella (max, min)',
    pair: '(\\max,\\, \\min)',
    zero: -Infinity,
    one: Infinity,
    plus: (a, b) => Math.max(a, b),
    times: (a, b) => Math.min(a, b),
    lift: (w) => w,
    selective: true,
    meaning: 'capacidad del camino más ancho',
    edgeMeaning: 'cada arista vale su capacidad $w$',
    fmt: (v) => short(v, 0),
    numTex: (t) => (t.length === 1 ? `\\min(${tx(t[0][0])}, ${tx(t[0][1])})` : `\\max(${join(t.map(([a, w]) => `\\min(${tx(a)}, ${tx(w)})`))})`),
  },
  logsum: {
    key: 'logsum',
    label: 'Logarítmico (log-sum-exp, +)',
    pair: '(\\oplus_T,\\, +)',
    zero: -Infinity,
    one: 0,
    plus: (a, b, T) => T * logaddexp(a / T, b / T),
    times: (a, b) => a + b,
    lift: (w) => w,
    selective: false,
    meaning: 'máximo suave $T \\log \\sum e^{\\text{longitud}/T}$ de los caminos',
    edgeMeaning: 'cada arista vale su puntuación $w$',
    fmt: (v) => short(v, 2),
    numTex: (t, T) =>
      t.length === 1
        ? `${tx(t[0][0])} + ${tx(t[0][1])}`
        : `${tx(T)}\\log(${t.map(([a, w]) => `e^{(${tx(a)} + ${tx(w)})/${tx(T)}}`).join(' + ')})`,
  },
};

export const SR_ORDER: SrKey[] = ['minplus', 'maxplus', 'count', 'prob', 'viterbi', 'logsum', 'widest', 'bool'];

/* ------------------------------------------------------------------ */
/* El DAG del primer interactivo                                       */
/* ------------------------------------------------------------------ */

export interface DagNode {
  id: string;
  /** columna (orden topológico por capas) y fila en unidades */
  x: number;
  y: number;
}
export interface DagEdge {
  u: number;
  v: number;
  w: number;
  /** curvatura en píxeles (aristas largas que esquivan nodos) */
  bend?: number;
}

export const DAG_NODES: DagNode[] = [
  { id: 's', x: 0, y: 0 },
  { id: 'a', x: 1, y: 1 },
  { id: 'b', x: 1, y: -1 },
  { id: 'c', x: 2, y: 1.55 },
  { id: 'd', x: 2, y: 0 },
  { id: 'e', x: 2, y: -1.55 },
  { id: 'f', x: 3, y: 0.8 },
  { id: 'g', x: 3, y: -0.8 },
  { id: 't', x: 4, y: 0 },
];

const ix = (id: string) => DAG_NODES.findIndex((n) => n.id === id);
const E = (u: string, v: string, w: number, bend?: number): DagEdge => ({ u: ix(u), v: ix(v), w, bend });

export const DAG_EDGES: DagEdge[] = [
  E('s', 'a', 5),
  E('s', 'b', 2),
  E('s', 'd', 6),
  E('a', 'c', 9),
  E('a', 'd', 7),
  E('b', 'd', 9),
  E('b', 'e', 4),
  E('c', 'f', 5),
  E('c', 't', 5, 50),
  E('d', 'f', 8),
  E('d', 'g', 9),
  E('e', 'g', 7),
  E('e', 't', 1, -40),
  E('f', 't', 8),
  E('g', 't', 4),
];

export interface DagResult {
  /** valor de cada nodo (α, hacia delante desde s) */
  val: number[];
  /** valor hacia atrás (β, de cada nodo al destino) */
  back: number[];
  /** aristas «iluminadas» con su peso relativo en [0, 1] */
  share: number[];
  /** para semianillos selectivos: arista ganadora que entra en cada nodo (−1 si ninguna) */
  win: number[];
  /** valor de cada arista ya elevado al semianillo */
  lifted: number[];
  plusOps: number;
  timesOps: number;
}

/**
 * Programación dinámica genérica sobre el DAG (los nodos ya están en orden topológico).
 * val[v] = ⊕_{(u,v)} val[u] ⊗ w(u,v), con val[s] = 1̄. Después, una pasada hacia atrás hasta `target`
 * reparte el valor entre las aristas: en semianillos de suma, la fracción de la masa de caminos que usa
 * cada arista (forward-backward); en los selectivos, el camino ganador.
 */
export function runDag(sr: SemiringDef, weights: number[], active: boolean[], target: number, T = 1): DagResult {
  const n = DAG_NODES.length;
  const m = DAG_EDGES.length;
  const outSum = Array(n).fill(0);
  DAG_EDGES.forEach((e, k) => {
    if (active[k]) outSum[e.u] += weights[k];
  });
  const lifted = DAG_EDGES.map((e, k) => (active[k] ? sr.lift(weights[k], outSum[e.u] > 0 ? weights[k] / outSum[e.u] : 0) : sr.zero));
  const val = Array(n).fill(sr.zero);
  const win = Array(n).fill(-1);
  val[0] = sr.one;
  let plusOps = 0;
  let timesOps = 0;
  for (let v = 1; v < n; v++) {
    let acc = sr.zero;
    let first = true;
    const contrib: [number, number][] = [];
    DAG_EDGES.forEach((e, k) => {
      if (e.v !== v || !active[k]) return;
      const c = sr.times(val[e.u], lifted[k]);
      contrib.push([k, c]);
      timesOps++;
      if (first) {
        acc = c;
        first = false;
      } else {
        acc = sr.plus(acc, c, T);
        plusOps++;
      }
    });
    val[v] = acc;
    // en un semianillo selectivo, ⊕ devuelve uno de sus argumentos: la primera arista que lo alcanza gana
    if (sr.selective && acc !== sr.zero) win[v] = contrib.find(([, c]) => c === acc)?.[0] ?? -1;
  }
  // pasada hacia atrás hasta el destino
  const back = Array(n).fill(sr.zero);
  back[target] = sr.one;
  for (let u = target - 1; u >= 0; u--) {
    let acc = sr.zero;
    DAG_EDGES.forEach((e, k) => {
      if (e.u !== u || !active[k] || e.v > target) return;
      acc = sr.plus(acc, sr.times(lifted[k], back[e.v]), T);
    });
    back[u] = acc;
  }
  const share = Array(m).fill(0);
  const total = val[target];
  if (sr.selective) {
    if (total !== sr.zero) {
      let v = target;
      while (v > 0 && win[v] >= 0) {
        share[win[v]] = 1;
        v = DAG_EDGES[win[v]].u;
      }
    }
  } else {
    DAG_EDGES.forEach((e, k) => {
      if (!active[k] || e.v > target) return;
      if (sr.key === 'logsum') {
        if (total === -Infinity || val[e.u] === -Infinity || back[e.v] === -Infinity) return;
        share[k] = Math.exp((val[e.u] + lifted[k] + back[e.v] - total) / T);
      } else if (total > 0) {
        share[k] = (val[e.u] * lifted[k] * back[e.v]) / total;
      }
    });
  }
  return { val, back, share, win, lifted, plusOps, timesOps };
}

/* ------------------------------------------------------------------ */
/* Convex hull trick                                                   */
/* ------------------------------------------------------------------ */

export interface Line {
  m: number;
  b: number;
}
export const evalLine = (l: Line, x: number) => l.m * x + l.b;

/**
 * ¿Sobra la recta del medio? Con pendientes m1 > m2 > m3, ℓ2 nunca es la mínima si la intersección de ℓ1 y ℓ3
 * queda a la izquierda (o encima) de la de ℓ1 y ℓ2: (b3 − b1)(m1 − m2) ≤ (b2 − b1)(m1 − m3).
 * Se compara con productos cruzados, sin dividir. Pendientes y ordenadas tienen dos decimales: se escalan a
 * enteros (centésimas) para que la comparación sea exacta y los empates no dependan del redondeo.
 */
const cents = (v: number) => Math.round(v * 100);
export const useless = (l1: Line, l2: Line, l3: Line) => {
  const [m1, m2, m3] = [cents(l1.m), cents(l2.m), cents(l3.m)];
  const [b1, b2, b3] = [cents(l1.b), cents(l2.b), cents(l3.b)];
  return (b3 - b1) * (m1 - m2) <= (b2 - b1) * (m1 - m3);
};

export interface HullEvent {
  /** índice de la recta insertada */
  added: number;
  /** rectas eliminadas al insertarla, con la recta anterior frente a la que se decidió (ℓ1 del criterio) */
  popped: { j: number; prev: number }[];
  /** envolvente (índices) tras la inserción */
  hull: number[];
}

/** Inserta las rectas en orden (pendientes estrictamente decrecientes) y registra la envolvente tras cada paso. */
export function buildHull(lines: Line[]): HullEvent[] {
  const hull: number[] = [];
  const events: HullEvent[] = [];
  lines.forEach((l, k) => {
    const popped: { j: number; prev: number }[] = [];
    while (hull.length >= 2 && useless(lines[hull[hull.length - 2]], lines[hull[hull.length - 1]], l)) {
      const j = hull.pop()!;
      popped.push({ j, prev: hull[hull.length - 1] });
    }
    hull.push(k);
    events.push({ added: k, popped, hull: [...hull] });
  });
  return events;
}

/** x de la intersección de dos rectas. */
export const meetX = (a: Line, b: Line) => (b.b - a.b) / (a.m - b.m);

/* ------------------------------------------------------------------ */
/* Matrices de coste y divide y vencerás                               */
/* ------------------------------------------------------------------ */

export interface CostMatrix {
  n: number;
  /** M[i][j] definida para j < i (filas 1..n, columnas 0..n−1); Infinity fuera */
  M: number[][];
}

/**
 * Transición real: segunda capa de la partición de una secuencia en bloques con coste cuadrático,
 * M[i][j] = dp₁[j] + (S_i − S_j)², con dp₁[j] = S_j² (un bloque). Se le suma una perturbación ε·R y los
 * «hundimientos» que el usuario marca a mano (la celda pasa a ser la más barata de su fila).
 */
export function costMatrix(n: number, seed: number, eps: number, dips: Set<string>): CostMatrix {
  const r = rng(seed);
  const a = Array.from({ length: n }, () => 1 + Math.floor(r.uniform() * 9));
  const S = [0];
  for (const x of a) S.push(S[S.length - 1] + x);
  const total = S[n];
  const noise = Array.from({ length: n + 1 }, () => Array.from({ length: n }, () => 2 * r.uniform() - 1));
  const M: number[][] = [];
  for (let i = 0; i <= n; i++) {
    const row: number[] = [];
    for (let j = 0; j < n; j++) {
      if (i === 0 || j >= i) {
        row.push(Infinity);
        continue;
      }
      // escala: el coste se mide en unidades de total² para que ε sea comparable entre semillas
      const base = (S[j] * S[j] + (S[i] - S[j]) * (S[i] - S[j])) / (total * total);
      const v = base + eps * 0.2 * noise[i][j];
      row.push(Math.round(v * 1e6) / 1e6);
    }
    // hundir una celda: pasa a ser la más barata de su fila, por un margen pequeño
    if (i > 0) {
      const lo = Math.min(...row.slice(0, i));
      for (let j = 0; j < i; j++) if (dips.has(`${i},${j}`)) row[j] = Math.round((lo - 0.03) * 1e6) / 1e6;
    }
    M.push(row);
  }
  return { n, M };
}

/** argmin más a la izquierda de cada fila (filas 1..n). */
export function rowArgmins(cm: CostMatrix): number[] {
  const res = [-1];
  for (let i = 1; i <= cm.n; i++) {
    let best = 0;
    for (let j = 1; j < i; j++) if (cm.M[i][j] < cm.M[i][best]) best = j;
    res.push(best);
  }
  return res;
}

/** Violaciones de la desigualdad cuadrangular en bloques 2×2 adyacentes (con las cuatro entradas finitas). */
export function quadViolations(cm: CostMatrix, tol = 1e-9): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 1; i < cm.n; i++)
    for (let j = 0; j + 1 < i; j++) {
      const lhs = cm.M[i][j] + cm.M[i + 1][j + 1];
      const rhs = cm.M[i][j + 1] + cm.M[i + 1][j];
      if (lhs > rhs + tol) out.push([i, j]);
    }
  return out;
}

export interface DcTrace {
  /** ventana de columnas examinada en cada fila: [desde, hasta] */
  window: [number, number][];
  /** argmin elegido por divide y vencerás */
  pick: number[];
  /** orden en que se resuelven las filas */
  order: number[];
  evals: number;
}

/** Simula la optimización por divide y vencerás sobre las filas 1..n, suponiendo argmin monótono. */
export function dcTrace(cm: CostMatrix): DcTrace {
  const n = cm.n;
  const window: [number, number][] = Array.from({ length: n + 1 }, () => [0, 0] as [number, number]);
  const pick = Array(n + 1).fill(-1);
  const order: number[] = [];
  let evals = 0;
  const solve = (lo: number, hi: number, olo: number, ohi: number) => {
    if (lo > hi) return;
    const mid = (lo + hi) >> 1;
    const top = Math.min(ohi, mid - 1);
    let best = olo;
    for (let j = olo; j <= top; j++) {
      evals++;
      if (cm.M[mid][j] < cm.M[mid][best]) best = j;
    }
    window[mid] = [olo, Math.max(olo, top)];
    pick[mid] = best;
    order.push(mid);
    solve(lo, mid - 1, olo, best);
    solve(mid + 1, hi, best, ohi);
  };
  solve(1, n, 0, n - 1);
  return { window, pick, order, evals };
}
