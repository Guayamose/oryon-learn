/*
  Utilidades de m10-l22 (razonamiento bajo incertidumbre en sistemas simbólicos). Todo lo que dibujan los
  interactivos sale de estos modelos explícitos, que son los mismos que las celdas de la lección:
  1. Factores de certeza: combinación paralela de MYCIN y la interpretación de Heckerman (1985) como razón de
     verosimilitudes; el modelo de listas de reputación que se copian (celda «MYCIN frente a Bayes»).
  2. Dempster-Shafer sobre un marco de tres hipótesis, con subconjuntos como máscaras de 3 bits
     (celda «Dempster-Shafer desde cero»).
  3. Circuitos: tablas de verdad de hasta 5 variables, compilación a decision-DNNF por descomposición en
     componentes y expansión de Shannon (la traza del contador de la celda «#SAT y WMC desde cero»), DNF de las
     demostraciones, CNF de cortes, suavizado, evaluación ascendente y comprobación de propiedades.
  4. Los mundos posibles del programa ProbLog de la red de tres máquinas.
*/

/* ================================================================== */
/* 1. Factores de certeza                                              */
/* ================================================================== */

/** Combinación paralela de MYCIN (en la forma que analiza Heckerman, 1985). */
export function combineCF(x: number, y: number): number {
  if (x >= 0 && y >= 0) return x + y - x * y;
  if (x < 0 && y < 0) return x + y + x * y;
  return (x + y) / (1 - Math.min(Math.abs(x), Math.abs(y)));
}

/** Interpretación de Heckerman que reproduce exactamente la combinación de MYCIN: CF = (λ-1)/λ si λ ≥ 1, λ-1 si λ < 1. */
export const cfFromLambda = (l: number) => (l >= 1 ? (l - 1) / l : l - 1);
export const lambdaFromCF = (c: number) => (c >= 0 ? 1 / (1 - c) : 1 + c);
export const odds = (p: number) => p / (1 - p);
export const prob = (o: number) => (Number.isFinite(o) ? o / (1 + o) : 1);

/**
  Modelo de las listas de reputación. H = cuenta comprometida, con P(H) = prior.
  n listas marcan la IP; cada una, por separado, cumple P(marca | H) = a y P(marca | ¬H) = b.
  La primera es independiente; cada una de las demás copia la marca de la primera con probabilidad c y, si no,
  decide por su cuenta (con las mismas a y b). Opcionalmente, una evidencia independiente E2 con razón lam2.
  Devuelve la razón de verosimilitudes que asume MYCIN (producto) y la verdadera, y las dos posteriores.
*/
export function feedsModel(prior: number, a: number, b: number, n: number, c: number, e2: boolean, lam2: number) {
  const cfFeed = cfFromLambda(a / b);
  const cfE2 = cfFromLambda(lam2);
  let cf = cfFeed;
  for (let i = 1; i < n; i++) cf = combineCF(cf, cfFeed);
  if (e2) cf = combineCF(cf, cfE2);
  const lamCF = lambdaFromCF(cf);
  const lamTrue = (a / b) * Math.pow((c + (1 - c) * a) / (c + (1 - c) * b), n - 1) * (e2 ? lam2 : 1);
  const O = odds(prior);
  return { cfFeed, cfE2, cf, lamCF, lamTrue, pCF: prob(lamCF * O), pTrue: prob(lamTrue * O) };
}

/* ================================================================== */
/* 2. Dempster-Shafer con tres hipótesis                               */
/* ================================================================== */

/** Subconjuntos no vacíos de {0,1,2} como máscaras 1..7. */
export const SUBSETS = [1, 2, 4, 3, 5, 6, 7];
export type Mass = Record<number, number>;

export function subsetLabel(mask: number, names: string[]): string {
  const els = [0, 1, 2].filter((i) => mask & (1 << i)).map((i) => names[i]);
  return mask === 7 ? 'Θ' : `{${els.join(', ')}}`;
}

export type Rule = 'dempster' | 'yager' | 'smets';

export function combineDS(m1: Mass, m2: Mass, rule: Rule = 'dempster') {
  const raw: Mass = {};
  let K = 0;
  for (const A of SUBSETS)
    for (const B of SUBSETS) {
      const x = (m1[A] ?? 0) * (m2[B] ?? 0);
      if (!x) continue;
      const C = A & B;
      if (C === 0) K += x;
      else raw[C] = (raw[C] ?? 0) + x;
    }
  const m: Mass = {};
  if (rule === 'dempster') {
    if (K < 1 - 1e-12) for (const A of SUBSETS) m[A] = (raw[A] ?? 0) / (1 - K);
  } else if (rule === 'yager') {
    for (const A of SUBSETS) m[A] = (raw[A] ?? 0) + (A === 7 ? K : 0);
  } else {
    for (const A of SUBSETS) m[A] = raw[A] ?? 0; // la masa K queda en el vacío
  }
  return { K, m, empty: rule === 'smets' ? K : 0, defined: rule !== 'dempster' || K < 1 - 1e-12 };
}

export const bel = (m: Mass, A: number) => SUBSETS.filter((B) => (B & A) === B).reduce((s, B) => s + (m[B] ?? 0), 0);
export const pl = (m: Mass, A: number) => SUBSETS.filter((B) => (B & A) !== 0).reduce((s, B) => s + (m[B] ?? 0), 0);

/* ================================================================== */
/* 3. Circuitos NNF sobre tablas de verdad                             */
/* ================================================================== */

/*
  Una función booleana de n ≤ 5 variables se guarda como tabla de verdad de 2^n bits en un entero sin signo:
  el bit i es f(asignación i), con la variable j cierta si (i >> j) & 1.
*/
export interface Formula {
  key: string;
  label: string;
  n: number;
  names: string[];
  short: string[];
  probs: number[];
  /** función monótona sobre las variables (true si la consulta se cumple) */
  f: (x: boolean[]) => boolean;
  tex: string;
}

export const FORMULAS: Formula[] = [
  {
    key: 'red',
    label: 'Red de tres máquinas',
    n: 4,
    names: ['entrada(web)', 'salto(web,app)', 'salto(web,db)', 'salto(app,db)'],
    short: ['e', 'a', 'd', 'b'],
    probs: [0.5, 0.7, 0.4, 0.6],
    f: ([e, a, d, b]) => e && (d || (a && b)),
    tex: String.raw`q \leftrightarrow e \wedge (d \vee (a \wedge b))`,
  },
  {
    key: 'puente',
    label: 'Puente (s a t)',
    n: 5,
    names: ['s→u', 's→v', 'u→t', 'v→t', 'u→v'],
    short: ['x₁', 'x₂', 'x₃', 'x₄', 'x₅'],
    probs: [0.9, 0.6, 0.5, 0.8, 0.7],
    f: ([x1, x2, x3, x4, x5]) => (x1 && x3) || (x2 && x4) || (x1 && x5 && x4),
    tex: String.raw`q \leftrightarrow (x_1 \wedge x_3) \vee (x_2 \wedge x_4) \vee (x_1 \wedge x_5 \wedge x_4)`,
  },
];

export const fullMask = (n: number) => (n === 5 ? 0xffffffff : (2 ** (1 << n) - 1)) >>> 0;

export function truthTable(F: Formula): number {
  let t = 0;
  for (let i = 0; i < 1 << F.n; i++) {
    const x = Array.from({ length: F.n }, (_, j) => ((i >> j) & 1) === 1);
    if (F.f(x)) t = (t | (1 << i)) >>> 0;
  }
  return t >>> 0;
}

const bit = (t: number, i: number) => (t >>> i) & 1;

/** Tabla de la cofactorización f|x_j=val, vista otra vez como función de las n variables (no depende de x_j). */
export function cofactor(t: number, n: number, j: number, val: 0 | 1): number {
  let r = 0;
  for (let i = 0; i < 1 << n; i++) {
    const src = val ? i | (1 << j) : i & ~(1 << j);
    if (bit(t, src)) r = (r | (1 << i)) >>> 0;
  }
  return r >>> 0;
}

export function support(t: number, n: number): number {
  let s = 0;
  for (let j = 0; j < n; j++) if (cofactor(t, n, j, 0) !== cofactor(t, n, j, 1)) s |= 1 << j;
  return s;
}

/** ∃ de las variables de la máscara m. */
function exists(t: number, n: number, m: number): number {
  let r = t;
  for (let j = 0; j < n; j++) if (m & (1 << j)) r = (cofactor(r, n, j, 0) | cofactor(r, n, j, 1)) >>> 0;
  return r >>> 0;
}

export type NodeKind = 'lit' | 'and' | 'or' | 'true' | 'false';
export interface CNode {
  id: number;
  kind: NodeKind;
  /** literal: +(j+1) o -(j+1) */
  lit?: number;
  kids: number[];
  /** variables que menciona el subcircuito (máscara) */
  vars: number;
  /** función que representa (tabla de verdad) */
  fn: number;
  /** nodo añadido al suavizar */
  smooth?: boolean;
}
export interface Circuit {
  n: number;
  nodes: CNode[];
  root: number;
}

class Builder {
  nodes: CNode[] = [];
  n: number;
  constructor(n: number) {
    this.n = n;
  }
  litTable(l: number) {
    const j = Math.abs(l) - 1;
    let t = 0;
    for (let i = 0; i < 1 << this.n; i++) if (((i >> j) & 1) === (l > 0 ? 1 : 0)) t = (t | (1 << i)) >>> 0;
    return t >>> 0;
  }
  add(kind: NodeKind, kids: number[], lit?: number, smooth = false): number {
    const n = this.n;
    let vars = 0;
    let fn: number;
    if (kind === 'lit') {
      vars = 1 << (Math.abs(lit!) - 1);
      fn = this.litTable(lit!);
    } else if (kind === 'true') fn = fullMask(n);
    else if (kind === 'false') fn = 0;
    else {
      for (const k of kids) vars |= this.nodes[k].vars;
      fn = kind === 'and' ? fullMask(n) : 0;
      for (const k of kids) fn = (kind === 'and' ? fn & this.nodes[k].fn : fn | this.nodes[k].fn) >>> 0;
    }
    const id = this.nodes.length;
    this.nodes.push({ id, kind, lit, kids, vars, fn: fn >>> 0, smooth });
    return id;
  }
}

/**
  Compilación descendente a decision-DNNF: si la función se parte en componentes con variables disjuntas, un AND
  de sus compilaciones; si no, expansión de Shannon en la primera variable del soporte. Una tabla única comparte
  los subcircuitos de la misma función (la caché de componentes del contador).
*/
export function compileDDNNF(t: number, n: number): Circuit {
  const B = new Builder(n);
  const memo = new Map<number, number>();
  const rec = (f: number): number => {
    f = f >>> 0;
    if (memo.has(f)) return memo.get(f)!;
    let id: number;
    if (f === 0) id = B.add('false', []);
    else if (f === fullMask(n)) id = B.add('true', []);
    else {
      const s = support(f, n);
      const sv = [0, 1, 2, 3, 4].filter((j) => j < n && s & (1 << j));
      if (sv.length === 1) {
        const j = sv[0];
        id = B.add('lit', [], cofactor(f, n, j, 1) === fullMask(n) ? j + 1 : -(j + 1));
      } else {
        // la partición más fina: la componente más pequeña que contiene a la primera variable
        let comp = 0;
        for (let size = 1; size < sv.length && !comp; size++) {
          for (let m = 1; m < 1 << sv.length; m++) {
            const S = sv.reduce((acc, v, k) => (m & (1 << k) ? acc | (1 << v) : acc), 0);
            if (!(S & (1 << sv[0])) || popcount(S) !== size) continue;
            const g = exists(f, n, s & ~S);
            const h = exists(f, n, S);
            if (((g & h) >>> 0) === f) {
              comp = S;
              break;
            }
          }
        }
        if (comp) {
          const g = exists(f, n, s & ~comp);
          const h = exists(f, n, comp);
          const kids: number[] = [];
          const push = (k: number) => {
            const nd = B.nodes[k];
            if (nd.kind === 'and') kids.push(...nd.kids);
            else kids.push(k);
          };
          push(rec(g));
          push(rec(h));
          id = B.add('and', kids);
        } else {
          const j = sv[0];
          const hi = cofactor(f, n, j, 1);
          const lo = cofactor(f, n, j, 0);
          const branch = (lit: number, sub: number): number | null => {
            if (sub === 0) return null;
            const x = B.add('lit', [], lit);
            if (sub === fullMask(n)) return x;
            const r = rec(sub);
            const nd = B.nodes[r];
            return B.add('and', nd.kind === 'and' ? [x, ...nd.kids] : [x, r]);
          };
          const kids = [branch(j + 1, hi), branch(-(j + 1), lo)].filter((k): k is number => k !== null);
          id = kids.length === 1 ? kids[0] : B.add('or', kids);
        }
      }
    }
    memo.set(f, id);
    return id;
  };
  const root = rec(t);
  return { n, nodes: B.nodes, root };
}

export const popcount = (x: number) => {
  let c = 0;
  while (x) {
    c += x & 1;
    x >>>= 1;
  }
  return c;
};

/** Conjuntos mínimos de variables ciertas que hacen cierta una función monótona (las demostraciones). */
export function minimalTrueSets(t: number, n: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < 1 << n; i++) {
    if (!bit(t, i)) continue;
    let minimal = true;
    for (let j = 0; j < n && minimal; j++) if (i & (1 << j) && bit(t, i & ~(1 << j))) minimal = false;
    if (minimal) out.push(i);
  }
  return out.sort((a, b) => popcount(a) - popcount(b) || a - b);
}

/** Cortes mínimos: conjuntos de variables que, todas falsas, hacen falsa una función monótona (las cláusulas de su CNF). */
export function minimalCuts(t: number, n: number): number[] {
  const all = (1 << n) - 1;
  const out: number[] = [];
  for (let S = 1; S <= all; S++) {
    const assign = all & ~S; // todas ciertas salvo S
    if (bit(t, assign)) continue;
    let minimal = true;
    for (let j = 0; j < n && minimal; j++) if (S & (1 << j) && !bit(t, assign | (1 << j))) minimal = false;
    if (minimal) out.push(S);
  }
  return out.sort((a, b) => popcount(a) - popcount(b) || a - b);
}

const varsOf = (m: number, n: number) => Array.from({ length: n }, (_, j) => j).filter((j) => m & (1 << j));

/** OR de las demostraciones, cada una un AND de literales positivos: descomponible, pero no determinista. */
export function proofsDNF(t: number, n: number): Circuit {
  const B = new Builder(n);
  const terms = minimalTrueSets(t, n).map((S) => {
    const lits = varsOf(S, n).map((j) => B.add('lit', [], j + 1));
    return lits.length === 1 ? lits[0] : B.add('and', lits);
  });
  const root = terms.length === 1 ? terms[0] : B.add('or', terms);
  return { n, nodes: B.nodes, root };
}

/**
  AND de las cláusulas de cortes, cada cláusula escrita de forma determinista como l1 ∨ (¬l1 ∧ l2) ∨ ...:
  los OR son deterministas y los AND internos descomponibles, pero el AND de arriba comparte variables.
*/
export function cutsCNF(t: number, n: number): Circuit {
  const B = new Builder(n);
  const clauses = minimalCuts(t, n).map((S) => {
    const vs = varsOf(S, n);
    const terms = vs.map((v, k) => {
      const lits = [...vs.slice(0, k).map((u) => B.add('lit', [], -(u + 1))), B.add('lit', [], v + 1)];
      return lits.length === 1 ? lits[0] : B.add('and', lits);
    });
    return terms.length === 1 ? terms[0] : B.add('or', terms);
  });
  const root = clauses.length === 1 ? clauses[0] : B.add('and', clauses);
  return { n, nodes: B.nodes, root };
}

/** Suavizado (Darwiche y Marquis, 2002, lema A.1): a cada hijo de un OR le faltan variables, se le añade (v ∨ ¬v). */
export function smoothCircuit(C: Circuit, includeRoot = true): Circuit {
  const B = new Builder(C.n);
  const map = new Map<number, number>();
  const taut = (j: number) => {
    const p = B.add('lit', [], j + 1, true);
    const q = B.add('lit', [], -(j + 1), true);
    return B.add('or', [p, q], undefined, true);
  };
  const pad = (k: number, target: number) => {
    const miss = target & ~B.nodes[k].vars;
    if (!miss) return k;
    const extra = varsOf(miss, C.n).map(taut);
    const nd = B.nodes[k];
    return B.add('and', nd.kind === 'and' ? [...nd.kids, ...extra] : [k, ...extra], undefined, true);
  };
  const rec = (id: number): number => {
    if (map.has(id)) return map.get(id)!;
    const nd = C.nodes[id];
    let r: number;
    if (nd.kind === 'lit') r = B.add('lit', [], nd.lit);
    else if (nd.kind === 'true' || nd.kind === 'false') r = B.add(nd.kind, []);
    else {
      const kids = nd.kids.map(rec);
      if (nd.kind === 'or') r = B.add('or', kids.map((k) => pad(k, nd.vars)));
      else r = B.add('and', kids);
    }
    map.set(id, r);
    return r;
  };
  let root = rec(C.root);
  if (includeRoot) root = pad(root, (1 << C.n) - 1);
  return { n: C.n, nodes: B.nodes, root };
}

/** Evaluación ascendente: hojas con su peso, AND multiplica, OR suma. Devuelve el valor de cada nodo. */
export function evaluate(C: Circuit, wPos: number[], wNeg: number[]): number[] {
  const val: number[] = new Array(C.nodes.length).fill(0);
  for (const nd of C.nodes) {
    // los hijos siempre tienen id menor: se construyen antes
    if (nd.kind === 'lit') val[nd.id] = nd.lit! > 0 ? wPos[nd.lit! - 1] : wNeg[-nd.lit! - 1];
    else if (nd.kind === 'true') val[nd.id] = 1;
    else if (nd.kind === 'false') val[nd.id] = 0;
    else if (nd.kind === 'and') val[nd.id] = nd.kids.reduce((s, k) => s * val[k], 1);
    else val[nd.id] = nd.kids.reduce((s, k) => s + val[k], 0);
  }
  return val;
}

/** WMC exacto por enumeración de las 2^n asignaciones. */
export function wmcEnum(t: number, n: number, wPos: number[], wNeg: number[]): number {
  let s = 0;
  for (let i = 0; i < 1 << n; i++) {
    if (!bit(t, i)) continue;
    let p = 1;
    for (let j = 0; j < n; j++) p *= (i >> j) & 1 ? wPos[j] : wNeg[j];
    s += p;
  }
  return s;
}

/** Nodos que solo alcanza la raíz (el resto, por ejemplo hojas del memo no usadas, se descarta). */
export function reachable(C: Circuit): number[] {
  const seen = new Set<number>();
  const st = [C.root];
  while (st.length) {
    const k = st.pop()!;
    if (seen.has(k)) continue;
    seen.add(k);
    st.push(...C.nodes[k].kids);
  }
  return [...seen].sort((a, b) => a - b);
}

export interface Violation {
  node: number;
  prop: 'desc' | 'det' | 'suave';
  vars?: number;
}

/** Comprueba descomponibilidad, determinismo y suavidad en los nodos alcanzables. */
export function checkProps(C: Circuit): Violation[] {
  const out: Violation[] = [];
  for (const id of reachable(C)) {
    const nd = C.nodes[id];
    if (nd.kind === 'and') {
      for (let a = 0; a < nd.kids.length; a++)
        for (let b = a + 1; b < nd.kids.length; b++) {
          const sh = C.nodes[nd.kids[a]].vars & C.nodes[nd.kids[b]].vars;
          if (sh) out.push({ node: id, prop: 'desc', vars: sh });
        }
    } else if (nd.kind === 'or') {
      let det = true;
      for (let a = 0; a < nd.kids.length && det; a++)
        for (let b = a + 1; b < nd.kids.length && det; b++) if ((C.nodes[nd.kids[a]].fn & C.nodes[nd.kids[b]].fn) >>> 0) det = false;
      if (!det) out.push({ node: id, prop: 'det' });
      const miss = nd.kids.reduce((m, k) => m | (nd.vars & ~C.nodes[k].vars), 0);
      if (miss) out.push({ node: id, prop: 'suave', vars: miss });
    }
  }
  return out;
}

/** Disposición por capas: hojas abajo (duplicadas por padre), nodos internos compartidos a la media de sus hijos. */
export interface LayoutNode {
  key: string;
  id: number;
  x: number;
  level: number;
  leaf: boolean;
}
export interface LayoutEdge {
  from: string;
  to: string;
}
export function layoutCircuit(C: Circuit) {
  const height = new Map<number, number>();
  const h = (id: number): number => {
    if (height.has(id)) return height.get(id)!;
    const nd = C.nodes[id];
    const v = nd.kids.length ? 1 + Math.max(...nd.kids.map(h)) : 0;
    height.set(id, v);
    return v;
  };
  h(C.root);
  const nodes: LayoutNode[] = [];
  const edges: LayoutEdge[] = [];
  const placed = new Map<number, LayoutNode>();
  let slot = 0;
  const visit = (id: number): LayoutNode => {
    const nd = C.nodes[id];
    if (!nd.kids.length) {
      const ln = { key: `L${id}-${slot}`, id, x: slot++, level: 0, leaf: true };
      nodes.push(ln);
      return ln;
    }
    if (placed.has(id)) return placed.get(id)!;
    const kids = nd.kids.map(visit);
    const ln = { key: `N${id}`, id, x: kids.reduce((s, k) => s + k.x, 0) / kids.length, level: height.get(id)!, leaf: false };
    for (const k of kids) edges.push({ from: ln.key, to: k.key });
    placed.set(id, ln);
    nodes.push(ln);
    return ln;
  };
  visit(C.root);
  // separa nodos internos que caen en la misma posición de un mismo nivel
  const byLevel = new Map<number, LayoutNode[]>();
  for (const ln of nodes) if (!ln.leaf) byLevel.set(ln.level, [...(byLevel.get(ln.level) ?? []), ln]);
  for (const arr of byLevel.values()) {
    arr.sort((a, b) => a.x - b.x);
    for (let i = 1; i < arr.length; i++) if (arr[i].x - arr[i - 1].x < 0.9) arr[i].x = arr[i - 1].x + 0.9;
  }
  const maxLevel = Math.max(...nodes.map((n) => n.level));
  return { nodes, edges, slots: Math.max(slot, 1), maxLevel };
}

/* ================================================================== */
/* 4. Mundos posibles del programa ProbLog                             */
/* ================================================================== */

export const PL_FACTS = ['entrada(web)', 'salto(web,app)', 'salto(web,db)', 'salto(app,db)'];
export const PL_SHORT = ['ent(web)', 's(web,app)', 's(web,db)', 's(app,db)'];
export const PL_DEFAULT = [0.5, 0.7, 0.4, 0.6];

/** Modelo mínimo (máquinas comprometidas) del programa definido que deja un mundo de hechos. */
export function plLeastModel(w: boolean[]): { web: boolean; app: boolean; db: boolean } {
  const web = w[0];
  const app = web && w[1];
  const db = (web && w[2]) || (app && w[3]);
  return { web, app, db };
}

export interface World {
  bits: boolean[];
  p: number;
  model: { web: boolean; app: boolean; db: boolean };
}
export function plWorlds(probs: number[]): World[] {
  const out: World[] = [];
  for (let i = 0; i < 16; i++) {
    const bits = [0, 1, 2, 3].map((j) => ((i >> (3 - j)) & 1) === 1);
    const p = bits.reduce((s, b, j) => s * (b ? probs[j] : 1 - probs[j]), 1);
    out.push({ bits, p, model: plLeastModel(bits) });
  }
  return out;
}
