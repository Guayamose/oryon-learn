// Utilidades de m01-l18 (SAT): resolvedor DPLL pequeño, fórmulas y Tseitin, codificaciones y 2-SAT.
// Convenio DIMACS: las variables van de 1 a n y un literal es ±v.
import { r2 } from '@/widgets/kit';

export { r2 };
export type Lit = number;
export type Clause = Lit[];

/* ------------------------------------------------------------------ */
/* Resolvedor: DPLL con propagación unitaria por literales vigilados    */
/* ------------------------------------------------------------------ */

export interface SolveResult {
  /** true: satisfacible; false: insatisfacible; null: se agotó el presupuesto */
  sat: boolean | null;
  /** model[v] = 1 (verdadero) o −1 (falso); índice 0 sin usar */
  model: Int8Array | null;
  decisions: number;
  propagations: number;
  conflicts: number;
}

const li = (l: Lit) => (l > 0 ? 2 * l : -2 * l + 1);

/**
 * DPLL clásico (sin aprendizaje de cláusulas): decide, propaga con dos literales vigilados y, ante un conflicto,
 * deshace hasta la última decisión no invertida y la invierte. Basta para Sudoku, N reinas y miters pequeños.
 */
export function solve(nVars: number, clauses: Clause[], maxConflicts = 200_000): SolveResult {
  const stats = { decisions: 0, propagations: 0, conflicts: 0 };
  const val = new Int8Array(nVars + 1);
  const trail: Lit[] = [];
  const lim: number[] = [];
  const flipped: boolean[] = [];
  const watches: number[][] = Array.from({ length: 2 * nVars + 2 }, () => []);
  const cls: Lit[][] = [];
  const units: Lit[] = [];
  const occ = new Float64Array(nVars + 1);
  for (const c0 of clauses) {
    const c = Array.from(new Set(c0));
    if (c.some((l) => c.includes(-l))) continue; // tautología
    if (c.length === 0) return { sat: false, model: null, ...stats };
    for (const l of c) occ[Math.abs(l)] += 1 / c.length;
    if (c.length === 1) {
      units.push(c[0]);
      continue;
    }
    const id = cls.length;
    cls.push(c);
    watches[li(-c[0])].push(id);
    watches[li(-c[1])].push(id);
  }
  const order = Array.from({ length: nVars }, (_, i) => i + 1).sort((a, b) => occ[b] - occ[a] || a - b);
  const valueOf = (l: Lit) => (l > 0 ? val[l] : -val[-l]);
  const enqueue = (l: Lit) => {
    val[Math.abs(l)] = l > 0 ? 1 : -1;
    trail.push(l);
  };
  for (const u of units) {
    const v = valueOf(u);
    if (v === -1) return { sat: false, model: null, ...stats };
    if (v === 0) enqueue(u);
  }
  let qhead = 0;
  const propagate = (): boolean => {
    while (qhead < trail.length) {
      const p = trail[qhead++];
      // cláusulas que vigilan ¬p: ese literal acaba de volverse falso
      const ws = watches[li(p)];
      let i = 0;
      let j = 0;
      while (i < ws.length) {
        const id = ws[i++];
        const c = cls[id];
        if (c[0] === -p) {
          c[0] = c[1];
          c[1] = -p;
        }
        if (valueOf(c[0]) === 1) {
          ws[j++] = id;
          continue;
        }
        let moved = false;
        for (let k = 2; k < c.length; k++) {
          if (valueOf(c[k]) !== -1) {
            c[1] = c[k];
            c[k] = -p;
            watches[li(-c[1])].push(id);
            moved = true;
            break;
          }
        }
        if (moved) continue;
        ws[j++] = id;
        const v0 = valueOf(c[0]);
        if (v0 === -1) {
          while (i < ws.length) ws[j++] = ws[i++];
          ws.length = j;
          return false;
        }
        if (v0 === 0) {
          enqueue(c[0]);
          stats.propagations++;
        }
      }
      ws.length = j;
    }
    return true;
  };
  const undoTo = (level: number) => {
    const t = lim[level];
    while (trail.length > t) val[Math.abs(trail.pop()!)] = 0;
    qhead = trail.length;
    lim.length = level;
    flipped.length = level;
  };
  let ptr = 0;
  for (;;) {
    if (!propagate()) {
      stats.conflicts++;
      if (stats.conflicts > maxConflicts) return { sat: null, model: null, ...stats };
      let lvl = lim.length;
      while (lvl > 0 && flipped[lvl - 1]) lvl--;
      if (lvl === 0) return { sat: false, model: null, ...stats };
      const dec = trail[lim[lvl - 1]];
      undoTo(lvl - 1);
      lim.push(trail.length);
      flipped.push(true);
      enqueue(-dec);
      ptr = 0;
      continue;
    }
    while (ptr < order.length && val[order[ptr]] !== 0) ptr++;
    if (ptr >= order.length) {
      const model = new Int8Array(nVars + 1);
      for (let v = 1; v <= nVars; v++) model[v] = val[v] === 0 ? -1 : val[v];
      return { sat: true, model, ...stats };
    }
    const v = order[ptr];
    stats.decisions++;
    lim.push(trail.length);
    flipped.push(false);
    enqueue(v);
  }
}

/** Cuenta (hasta `limit`) los modelos distintos en las variables `proj`, añadiendo cláusulas de bloqueo. */
export function countModels(nVars: number, clauses: Clause[], proj: number[], limit = 2000): { count: number; complete: boolean; first: Int8Array | null } {
  const cs = clauses.map((c) => [...c]);
  let count = 0;
  let first: Int8Array | null = null;
  for (;;) {
    const r = solve(nVars, cs);
    if (!r.sat || !r.model) return { count, complete: r.sat === false, first };
    if (!first) first = r.model;
    count++;
    if (count >= limit) return { count, complete: false, first };
    cs.push(proj.map((v) => (r.model![v] === 1 ? -v : v)));
  }
}

/** ¿Satisface la valoración todas las cláusulas? Devuelve el índice de la primera falsa o −1. */
export function firstFalse(model: Int8Array, clauses: Clause[]): number {
  for (let i = 0; i < clauses.length; i++) if (!clauses[i].some((l) => (l > 0 ? model[l] === 1 : model[-l] === -1))) return i;
  return -1;
}

/* ------------------------------------------------------------------ */
/* Fórmulas: AST, analizador y transformación de Tseitin                */
/* ------------------------------------------------------------------ */

export type BinOp = 'and' | 'or' | 'xor' | 'imp' | 'iff';
export type F = { k: 'var'; name: string } | { k: 'not'; a: F } | { k: BinOp; a: F; b: F };

export const OP_TEX: Record<BinOp, string> = { and: '\\land', or: '\\lor', xor: '\\oplus', imp: '\\to', iff: '\\leftrightarrow' };
export const OP_SYM: Record<BinOp, string> = { and: '∧', or: '∨', xor: '⊕', imp: '→', iff: '↔' };

/** Analizador recursivo. Precedencia: ¬ > ∧ > ∨ > ⊕ > → (por la derecha) > ↔. */
export function parseFormula(src: string): { f: F | null; error: string | null } {
  const toks: string[] = [];
  const s = src.replace(/\s+/g, ' ');
  let i = 0;
  const multi: [string, string][] = [
    ['<->', 'iff'], ['<=>', 'iff'], ['↔', 'iff'], ['->', 'imp'], ['=>', 'imp'], ['→', 'imp'],
    ['∧', 'and'], ['&', 'and'], ['∨', 'or'], ['|', 'or'], ['⊕', 'xor'], ['^', 'xor'],
    ['¬', 'not'], ['!', 'not'], ['~', 'not'], ['(', '('], [')', ')'],
  ];
  while (i < s.length) {
    if (s[i] === ' ') {
      i++;
      continue;
    }
    const m = multi.find(([t]) => s.startsWith(t, i));
    if (m) {
      toks.push(m[1]);
      i += m[0].length;
      continue;
    }
    const id = /^[A-Za-z][A-Za-z0-9_]*/.exec(s.slice(i));
    if (id) {
      const w = id[0];
      const kw: Record<string, string> = { and: 'and', or: 'or', xor: 'xor', not: 'not' };
      toks.push(kw[w.toLowerCase()] ?? `v:${w}`);
      i += w.length;
      continue;
    }
    return { f: null, error: `Símbolo no reconocido: «${s[i]}»` };
  }
  let p = 0;
  const peek = () => toks[p];
  const fail = (msg: string) => {
    throw new Error(msg);
  };
  const atom = (): F => {
    const t = toks[p++];
    if (t === undefined) fail('La fórmula termina antes de tiempo');
    if (t === 'not') return { k: 'not', a: atom() };
    if (t === '(') {
      const e = iff();
      if (toks[p++] !== ')') fail('Falta un paréntesis de cierre');
      return e;
    }
    if (t.startsWith('v:')) return { k: 'var', name: t.slice(2) };
    return fail(`Esperaba una variable y encontré «${t}»`);
  };
  const left = (next: () => F, op: BinOp) => () => {
    let e = next();
    while (peek() === op) {
      p++;
      e = { k: op, a: e, b: next() };
    }
    return e;
  };
  const and = left(atom, 'and');
  const or = left(and, 'or');
  const xor = left(or, 'xor');
  const imp = (): F => {
    const e = xor();
    if (peek() === 'imp') {
      p++;
      return { k: 'imp', a: e, b: imp() };
    }
    return e;
  };
  const iff = left(imp, 'iff');
  try {
    if (!toks.length) return { f: null, error: 'Escribe una fórmula' };
    const f = iff();
    if (p < toks.length) return { f: null, error: `Sobra «${toks[p] === ')' ? ')' : toks[p].replace('v:', '')}»` };
    return { f, error: null };
  } catch (e) {
    return { f: null, error: (e as Error).message };
  }
}

/** Nombre de variable con subíndice en TeX: x1 → x_{1}. */
export const varTex = (name: string) => {
  const m = /^([A-Za-z]+)_?([0-9]+)$/.exec(name);
  return m ? `${m[1]}_{${m[2]}}` : name.length > 1 ? `\\mathit{${name}}` : name;
};

/** TeX de una fórmula, con paréntesis explícitos siempre que se mezclan conectivas binarias (más legible). */
export function formulaTex(f: F): string {
  if (f.k === 'var') return varTex(f.name);
  if (f.k === 'not') return f.a.k === 'var' || f.a.k === 'not' ? `\\lnot ${formulaTex(f.a)}` : `\\lnot (${formulaTex(f.a)})`;
  const side = (c: F, right: boolean) => {
    const t = formulaTex(c);
    if (c.k === 'var' || c.k === 'not') return t;
    const assoc = c.k === f.k && (f.k === 'and' || f.k === 'or' || f.k === 'xor') && !right;
    return assoc ? t : `(${t})`;
  };
  return `${side(f.a, false)} ${OP_TEX[f.k]} ${side(f.b, true)}`;
}

export function varsOf(f: F, out: string[] = []): string[] {
  if (f.k === 'var') {
    if (!out.includes(f.name)) out.push(f.name);
  } else if (f.k === 'not') varsOf(f.a, out);
  else {
    varsOf(f.a, out);
    varsOf(f.b, out);
  }
  return out;
}

export function evalF(f: F, env: Record<string, boolean>): boolean {
  switch (f.k) {
    case 'var':
      return env[f.name];
    case 'not':
      return !evalF(f.a, env);
    case 'and':
      return evalF(f.a, env) && evalF(f.b, env);
    case 'or':
      return evalF(f.a, env) || evalF(f.b, env);
    case 'xor':
      return evalF(f.a, env) !== evalF(f.b, env);
    case 'imp':
      return !evalF(f.a, env) || evalF(f.b, env);
    case 'iff':
      return evalF(f.a, env) === evalF(f.b, env);
  }
}

/** Cláusulas de la CNF por distribución ingenua (sin simplificar): [CNF de f, DNF de f]. */
export function naiveCounts(f: F): [number, number] {
  if (f.k === 'var') return [1, 1];
  if (f.k === 'not') {
    const [c, d] = naiveCounts(f.a);
    return [d, c];
  }
  const [ca, da] = naiveCounts(f.a);
  const [cb, db] = naiveCounts(f.b);
  switch (f.k) {
    case 'and':
      return [ca + cb, da * db];
    case 'or':
      return [ca * cb, da + db];
    case 'imp': // ¬a ∨ b
      return [da * cb, ca + db];
    case 'iff': // (¬a ∨ b) ∧ (a ∨ ¬b)  |  (a ∧ b) ∨ (¬a ∧ ¬b)
      return [da * cb + ca * db, da * db + ca * cb];
    case 'xor': // (a ∨ b) ∧ (¬a ∨ ¬b)  |  (a ∧ ¬b) ∨ (¬a ∧ b)
      return [ca * cb + da * db, da * cb + ca * db];
  }
}

export interface Gate {
  /** variable DIMACS de la puerta */
  v: number;
  op: BinOp;
  /** literales de las entradas (variables originales o de otras puertas, con signo si van negadas) */
  a: Lit;
  b: Lit;
  /** profundidad: 1 + máximo de las entradas (las variables tienen 0) */
  depth: number;
  /** polaridades con que aparece: +1, −1 o ambas */
  pos: boolean;
  neg: boolean;
}

export interface TseitinResult {
  inputs: string[];
  gates: Gate[];
  root: Lit;
  /** cláusulas con la puerta que las define (−1 para la cláusula unitaria de la raíz) */
  clauses: { c: Clause; gate: number; side: 'pos' | 'neg' | 'root' }[];
  nVars: number;
}

/** Cláusulas de definición de g ↔ (a op b). `pos`: las de g → definición; `neg`: las de definición → g. */
export function gateClauses(op: BinOp, g: Lit, a: Lit, b: Lit): { pos: Clause[]; neg: Clause[] } {
  switch (op) {
    case 'and':
      return { pos: [[-g, a], [-g, b]], neg: [[g, -a, -b]] };
    case 'or':
      return { pos: [[-g, a, b]], neg: [[g, -a], [g, -b]] };
    case 'xor':
      return { pos: [[-g, a, b], [-g, -a, -b]], neg: [[g, -a, b], [g, a, -b]] };
    case 'iff':
      return { pos: [[-g, -a, b], [-g, a, -b]], neg: [[g, a, b], [g, -a, -b]] };
    case 'imp':
      return { pos: [[-g, -a, b]], neg: [[g, a], [g, -b]] };
  }
}

/**
 * Tseitin con compartición de subfórmulas idénticas (hash estructural). Las negaciones no crean puertas: se
 * absorben en el signo del literal. Con `pg`, solo se emiten las cláusulas de la polaridad en que aparece cada
 * puerta (Plaisted y Greenbaum).
 */
export function tseitin(f: F, pg = false): TseitinResult {
  const inputs = varsOf(f);
  const varId = new Map(inputs.map((n, i) => [n, i + 1]));
  const gates: Gate[] = [];
  const memo = new Map<string, number>();
  const depthOf = (l: Lit) => (Math.abs(l) <= inputs.length ? 0 : gates[Math.abs(l) - inputs.length - 1].depth);
  const build = (e: F): Lit => {
    if (e.k === 'var') return varId.get(e.name)!;
    if (e.k === 'not') return -build(e.a);
    const a = build(e.a);
    const b = build(e.b);
    const key = `${e.k}(${a},${b})`;
    const hit = memo.get(key);
    if (hit) return hit;
    const v = inputs.length + gates.length + 1;
    gates.push({ v, op: e.k, a, b, depth: 1 + Math.max(depthOf(a), depthOf(b)), pos: false, neg: false });
    memo.set(key, v);
    return v;
  };
  const root = build(f);
  // polaridades: de la raíz hacia abajo
  const mark = (l: Lit, positive: boolean) => {
    const v = Math.abs(l);
    if (v <= inputs.length) return;
    const g = gates[v - inputs.length - 1];
    const p = l > 0 ? positive : !positive;
    if (p ? g.pos : g.neg) return;
    if (p) g.pos = true;
    else g.neg = true;
    if (g.op === 'and' || g.op === 'or') {
      mark(g.a, p);
      mark(g.b, p);
    } else if (g.op === 'imp') {
      mark(g.a, !p);
      mark(g.b, p);
    } else {
      for (const s of [true, false]) {
        mark(g.a, s);
        mark(g.b, s);
      }
    }
  };
  mark(root, true);
  const clauses: TseitinResult['clauses'] = [];
  gates.forEach((g, gi) => {
    const { pos, neg } = gateClauses(g.op, g.v, g.a, g.b);
    if (!pg || g.pos) pos.forEach((c) => clauses.push({ c, gate: gi, side: 'pos' }));
    if (!pg || g.neg) neg.forEach((c) => clauses.push({ c, gate: gi, side: 'neg' }));
  });
  clauses.push({ c: [root], gate: -1, side: 'root' });
  return { inputs, gates, root, clauses, nVars: inputs.length + gates.length };
}

export function litTex(l: Lit, name: (v: number) => string): string {
  return l > 0 ? name(l) : `\\lnot ${name(-l)}`;
}
export const clauseTex = (c: Clause, name: (v: number) => string) => (c.length === 1 ? litTex(c[0], name) : `(${c.map((l) => litTex(l, name)).join(' \\lor ')})`);

/** Paridad x1 ⊕ ... ⊕ xn (asociada por la izquierda) y φn = (x1 ∧ y1) ∨ ... ∨ (xn ∧ yn). */
export function familyFormula(kind: 'parity' | 'pairs', n: number): F {
  if (kind === 'parity') {
    let f: F = { k: 'var', name: 'x1' };
    for (let i = 2; i <= n; i++) f = { k: 'xor', a: f, b: { k: 'var', name: `x${i}` } };
    return f;
  }
  const term = (i: number): F => ({ k: 'and', a: { k: 'var', name: `x${i}` }, b: { k: 'var', name: `y${i}` } });
  let f = term(1);
  for (let i = 2; i <= n; i++) f = { k: 'or', a: f, b: term(i) };
  return f;
}
export function familySource(kind: 'parity' | 'pairs', n: number): string {
  if (kind === 'parity') return Array.from({ length: n }, (_, i) => `x${i + 1}`).join(' ⊕ ');
  return Array.from({ length: n }, (_, i) => `(x${i + 1} ∧ y${i + 1})`).join(' ∨ ');
}

/* ------------------------------------------------------------------ */
/* Grafos dirigidos: Tarjan iterativo y caminos                          */
/* ------------------------------------------------------------------ */

/**
 * Componentes fuertemente conexas por Tarjan (iterativo). Las componentes salen numeradas en orden topológico
 * inverso: la 0 es un sumidero de la condensación.
 */
export function tarjan(n: number, adj: number[][]): number[] {
  const index = new Int32Array(n).fill(-1);
  const low = new Int32Array(n);
  const onStack = new Uint8Array(n);
  const comp = new Array<number>(n).fill(-1);
  const stack: number[] = [];
  let idx = 0;
  let nc = 0;
  for (let s = 0; s < n; s++) {
    if (index[s] !== -1) continue;
    const work: [number, number][] = [[s, 0]];
    index[s] = low[s] = idx++;
    stack.push(s);
    onStack[s] = 1;
    while (work.length) {
      const top = work[work.length - 1];
      const v = top[0];
      if (top[1] < adj[v].length) {
        const w = adj[v][top[1]++];
        if (index[w] === -1) {
          index[w] = low[w] = idx++;
          stack.push(w);
          onStack[w] = 1;
          work.push([w, 0]);
        } else if (onStack[w]) low[v] = Math.min(low[v], index[w]);
      } else {
        work.pop();
        if (work.length) {
          const u = work[work.length - 1][0];
          low[u] = Math.min(low[u], low[v]);
        }
        if (low[v] === index[v]) {
          let w: number;
          do {
            w = stack.pop()!;
            onStack[w] = 0;
            comp[w] = nc;
          } while (w !== v);
          nc++;
        }
      }
    }
  }
  return comp;
}

/** Camino más corto (BFS) de s a t usando solo vértices permitidos; lista de vértices o null. */
export function bfsPath(adj: number[][], s: number, t: number, allowed?: (v: number) => boolean): number[] | null {
  const prev = new Map<number, number>([[s, -1]]);
  const q = [s];
  for (let h = 0; h < q.length; h++) {
    const v = q[h];
    for (const w of adj[v]) {
      if (prev.has(w) || (allowed && !allowed(w))) continue;
      prev.set(w, v);
      if (w === t) {
        const path = [t];
        let x = v;
        while (x !== -1) {
          path.push(x);
          x = prev.get(x)!;
        }
        return path.reverse();
      }
      q.push(w);
    }
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Geometría SVG                                                        */
/* ------------------------------------------------------------------ */

export type Pt = [number, number];

/** Arista recta o curvada entre dos círculos de radios r0 y r1; devuelve el trazado y la punta. */
export function edgeGeom(p: Pt, q: Pt, r0: number, r1: number, bend = 0): { d: string; tip: Pt; dir: Pt; mid: Pt } {
  const dx = q[0] - p[0];
  const dy = q[1] - p[1];
  const L = Math.hypot(dx, dy) || 1;
  const ux = dx / L;
  const uy = dy / L;
  const nx = -uy;
  const ny = ux;
  const c: Pt = [(p[0] + q[0]) / 2 + nx * bend, (p[1] + q[1]) / 2 + ny * bend];
  const toward = (from: Pt, to: Pt, r: number): Pt => {
    const ex = to[0] - from[0];
    const ey = to[1] - from[1];
    const l = Math.hypot(ex, ey) || 1;
    return [from[0] + (ex / l) * r, from[1] + (ey / l) * r];
  };
  const a = toward(p, c, r0);
  const b = toward(q, c, r1);
  const dir: Pt = [b[0] - c[0], b[1] - c[1]];
  const dl = Math.hypot(...dir) || 1;
  const mid: Pt = [0.25 * a[0] + 0.5 * c[0] + 0.25 * b[0], 0.25 * a[1] + 0.5 * c[1] + 0.25 * b[1]];
  return {
    d: bend === 0 ? `M${r2(a[0])} ${r2(a[1])}L${r2(b[0])} ${r2(b[1])}` : `M${r2(a[0])} ${r2(a[1])}Q${r2(c[0])} ${r2(c[1])} ${r2(b[0])} ${r2(b[1])}`,
    tip: [r2(b[0]), r2(b[1])],
    dir: [dir[0] / dl, dir[1] / dl],
    mid: [r2(mid[0]), r2(mid[1])],
  };
}

export function arrowHead(tip: Pt, dir: Pt, size = 9): string {
  const [x, y] = tip;
  const [ux, uy] = dir;
  const bx = x - ux * size;
  const by = y - uy * size;
  const w = size * 0.5;
  return `M${r2(x)} ${r2(y)}L${r2(bx - uy * w)} ${r2(by + ux * w)}L${r2(bx + uy * w)} ${r2(by - ux * w)}Z`;
}

/** Curva de cable (estilo editor de nodos) de p a q, saliendo y entrando en horizontal. */
export function wirePath(p: Pt, q: Pt): string {
  const dx = Math.max(18, Math.abs(q[0] - p[0]) * 0.5);
  return `M${r2(p[0])} ${r2(p[1])}C${r2(p[0] + dx)} ${r2(p[1])} ${r2(q[0] - dx)} ${r2(q[1])} ${r2(q[0])} ${r2(q[1])}`;
}

/** Subíndices Unicode para rótulos en SVG. */
export const sub = (n: number | string) => String(n).replace(/[0-9]/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[Number(d)]);

export const GATE_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-5)', 'var(--viz-4)', 'var(--viz-6)', 'var(--viz-8)'];

/** Entero con separador de miles por espacio fino a partir de 10 000 (convención del texto: 11 988). */
export const fmtInt = (x: number) => (Math.abs(x) < 10_000 ? String(x) : String(x).replace(/\B(?=(\d{3})+(?!\d))/g, ' '));
