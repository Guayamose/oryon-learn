// Utilidades de los interactivos de m01-l07 (definiciones inductivas, inducción estructural y puntos fijos).

export const MATH_FONT = "KaTeX_Main, 'Latin Modern Math', 'Cambria Math', var(--font-serif), serif";

/* ------------------------------------------------------------------ */
/* 1. Expresiones aritméticas: E ::= n | x | (E + E) | (E × E) | −E      */
/* ------------------------------------------------------------------ */

export type Expr =
  | { k: 'num'; v: number }
  | { k: 'var' }
  | { k: 'add' | 'mul'; a: Expr; b: Expr }
  | { k: 'neg'; a: Expr };

export type Ctor = 'num' | 'var' | 'add' | 'mul' | 'neg';

export const num = (v: number): Expr => ({ k: 'num', v });
export const X: Expr = { k: 'var' };
export const add = (a: Expr, b: Expr): Expr => ({ k: 'add', a, b });
export const mul = (a: Expr, b: Expr): Expr => ({ k: 'mul', a, b });
export const neg = (a: Expr): Expr => ({ k: 'neg', a });

/** recursión estructural: una ecuación por constructor */
export function size(e: Expr): number {
  switch (e.k) {
    case 'num':
    case 'var':
      return 1;
    case 'neg':
      return 1 + size(e.a);
    default:
      return 1 + size(e.a) + size(e.b);
  }
}
export function height(e: Expr): number {
  switch (e.k) {
    case 'num':
    case 'var':
      return 0;
    case 'neg':
      return 1 + height(e.a);
    default:
      return 1 + Math.max(height(e.a), height(e.b));
  }
}
export function leaves(e: Expr): number {
  switch (e.k) {
    case 'num':
    case 'var':
      return 1;
    case 'neg':
      return leaves(e.a);
    default:
      return leaves(e.a) + leaves(e.b);
  }
}
export const internals = (e: Expr) => size(e) - leaves(e);
export function evalE(e: Expr, x: number): number {
  switch (e.k) {
    case 'num':
      return e.v;
    case 'var':
      return x;
    case 'neg':
      return -evalE(e.a, x);
    case 'add':
      return evalE(e.a, x) + evalE(e.b, x);
    case 'mul':
      return evalE(e.a, x) * evalE(e.b, x);
  }
}

/** texto con todos los paréntesis (signo menos tipográfico) */
export function showE(e: Expr): string {
  switch (e.k) {
    case 'num':
      return String(e.v);
    case 'var':
      return 'x';
    case 'neg':
      return `−${showE(e.a)}`;
    case 'add':
      return `(${showE(e.a)} + ${showE(e.b)})`;
    case 'mul':
      return `(${showE(e.a)} × ${showE(e.b)})`;
  }
}

export const children = (e: Expr): Expr[] => (e.k === 'add' || e.k === 'mul' ? [e.a, e.b] : e.k === 'neg' ? [e.a] : []);

export function getAt(e: Expr, path: string): Expr | null {
  let cur: Expr = e;
  for (const c of path) {
    const ch = children(cur);
    const i = c === 'a' ? 0 : 1;
    if (!ch[i]) return null;
    cur = ch[i];
  }
  return cur;
}

export function setAt(e: Expr, path: string, sub: Expr): Expr {
  if (path === '') return sub;
  const [c, rest] = [path[0], path.slice(1)];
  if (e.k === 'neg') return { k: 'neg', a: setAt(e.a, rest, sub) };
  if (e.k === 'add' || e.k === 'mul') return c === 'a' ? { ...e, a: setAt(e.a, rest, sub) } : { ...e, b: setAt(e.b, rest, sub) };
  return e;
}

export interface TreeNode {
  path: string;
  e: Expr;
  x: number; // en unidades de hoja
  depth: number;
}

/** disposición clásica: hojas equiespaciadas, cada nodo interno centrado sobre sus hijos */
export function layoutExpr(e: Expr): { nodes: TreeNode[]; nLeaves: number; depth: number } {
  const nodes: TreeNode[] = [];
  let leaf = 0;
  let maxD = 0;
  const go = (g: Expr, path: string, d: number): number => {
    maxD = Math.max(maxD, d);
    let x: number;
    if (g.k === 'num' || g.k === 'var') x = leaf++;
    else if (g.k === 'neg') x = go(g.a, path + 'a', d + 1);
    else {
      const xa = go(g.a, path + 'a', d + 1);
      const xb = go(g.b, path + 'b', d + 1);
      x = (xa + xb) / 2;
    }
    nodes.push({ path, e: g, x, depth: d });
    return x;
  };
  go(e, '', 0);
  return { nodes, nLeaves: leaf, depth: maxD };
}

export const usesNeg = (e: Expr): boolean => e.k === 'neg' || children(e).some(usesNeg);

/* ------------------------------------------------------------------ */
/* 2. Fórmulas con ¬, ∧, ∨ y la forma normal negativa por reescritura   */
/* ------------------------------------------------------------------ */

export type Fm = { k: 'v'; n: string } | { k: 'not'; a: Fm } | { k: 'and' | 'or'; a: Fm; b: Fm };
export const V = (n: string): Fm => ({ k: 'v', n });
export const Not = (a: Fm): Fm => ({ k: 'not', a });
export const And = (a: Fm, b: Fm): Fm => ({ k: 'and', a, b });
export const Or = (a: Fm, b: Fm): Fm => ({ k: 'or', a, b });

const PREC: Record<string, number> = { or: 1, and: 2 };
/** texto con los paréntesis justos (∧ liga más que ∨) */
export function showF(f: Fm, ctx = 0): string {
  if (f.k === 'v') return f.n;
  if (f.k === 'not') return `¬${showF(f.a, 3)}`;
  const p = PREC[f.k];
  const s = `${showF(f.a, p)} ${f.k === 'and' ? '∧' : '∨'} ${showF(f.b, p + 0.5)}`;
  return p < ctx ? `(${s})` : s;
}

export type Rule = 'literal' | 'dobleneg' | 'morgan-and' | 'morgan-or' | 'split-and' | 'split-or';
export const RULE_LABEL: Record<Rule, string> = {
  literal: 'literal',
  dobleneg: '¬¬',
  'morgan-and': 'De Morgan',
  'morgan-or': 'De Morgan',
  'split-and': '∧',
  'split-or': '∨',
};

export interface Call {
  id: number;
  parent: number; // −1 en la llamada inicial
  depth: number;
  arg: Fm;
  rule: Rule;
}

/** forma normal negativa «por reescritura»: aplica una ley y vuelve a llamar sobre el resultado */
export function nnfTrace(f: Fm): Call[] {
  const calls: Call[] = [];
  const go = (g: Fm, parent: number, depth: number) => {
    const id = calls.length;
    let rule: Rule = 'literal';
    const next: Fm[] = [];
    if (g.k === 'v' || (g.k === 'not' && g.a.k === 'v')) rule = 'literal';
    else if (g.k === 'and' || g.k === 'or') {
      rule = g.k === 'and' ? 'split-and' : 'split-or';
      next.push(g.a, g.b);
    } else if (g.k === 'not') {
      const h = g.a;
      if (h.k === 'not') {
        rule = 'dobleneg';
        next.push(h.a);
      } else if (h.k === 'and') {
        rule = 'morgan-and';
        next.push(Or(Not(h.a), Not(h.b)));
      } else if (h.k === 'or') {
        rule = 'morgan-or';
        next.push(And(Not(h.a), Not(h.b)));
      }
    }
    calls.push({ id, parent, depth, arg: g, rule });
    for (const n of next) go(n, id, depth + 1);
  };
  go(f, -1, 0);
  return calls;
}

export interface MeasureParams {
  k: number; // μ(¬φ) = k·μ(φ) + wNot
  wNot: number;
  wBin: number; // μ(φ ∘ ψ) = μ(φ) + μ(ψ) + wBin
}
/** μ(p) = 1, μ(¬φ) = k μ(φ) + w¬, μ(φ ∘ ψ) = μ(φ) + μ(ψ) + w∘ */
export function measure(f: Fm, m: MeasureParams): number {
  if (f.k === 'v') return 1;
  if (f.k === 'not') return m.k * measure(f.a, m) + m.wNot;
  return measure(f.a, m) + measure(f.b, m) + m.wBin;
}

/* ------------------------------------------------------------------ */
/* 3. Análisis de contaminación (taint) sobre un grafo de flujo        */
/* ------------------------------------------------------------------ */

export const TVARS = ['u', 't', 'q', 'n'] as const;
export type TVar = (typeof TVARS)[number];
export const TCOLOR: Record<TVar, string> = { u: 'var(--viz-8)', t: 'var(--viz-2)', q: 'var(--viz-7)', n: 'var(--viz-1)' };

/** conjunto de variables como máscara de 4 bits: u = 1, t = 2, q = 4, n = 8 */
export type Mask = number;
export const bit = (v: TVar) => 1 << TVARS.indexOf(v);
export const popcount = (m: Mask) => TVARS.reduce((s, _, i) => s + ((m >> i) & 1), 0);
export const maskText = (m: Mask) => (m === 0 ? '∅' : `{${TVARS.filter((v) => m & bit(v)).join(', ')}}`);

export type Stmt =
  | { kind: 'source'; x: TVar; code: string }
  | { kind: 'const'; x: TVar; code: string }
  | { kind: 'nop'; code: string }
  | { kind: 'assign'; x: TVar; deps: TVar[]; code: string }
  | { kind: 'sanitize'; x: TVar; code: string }
  | { kind: 'xor'; x: TVar; deps: [TVar, TVar]; code: string };

export interface CfgOptions {
  loop: boolean;
  sanitizer: boolean;
  swap: boolean;
  nonMonotone: boolean;
}

export interface Cfg {
  stmts: Stmt[]; // índice 0..7 = nodos 1..8
  edges: [number, number][];
}

export function buildCfg(o: CfgOptions): Cfg {
  const s5: Stmt = o.nonMonotone
    ? { kind: 'xor', x: 'q', deps: ['q', 't'], code: 'q = q + t' }
    : { kind: 'assign', x: 'q', deps: ['q', 't'], code: 'q = q + t' };
  const s6: Stmt = o.sanitizer ? { kind: 'sanitize', x: 't', code: 't = escape(u)' } : { kind: 'assign', x: 't', deps: ['u'], code: 't = u' };
  const stmts: Stmt[] = [
    { kind: 'source', x: 'u', code: 'u = input()' },
    { kind: 'const', x: 'q', code: 'q = "SELECT …"' },
    { kind: 'const', x: 'n', code: 'n = 0' },
    { kind: 'nop', code: o.loop ? 'while n < 3:' : 'if n < 3:' },
    o.swap ? s6 : s5,
    o.swap ? s5 : s6,
    { kind: 'assign', x: 'n', deps: ['n'], code: 'n = n + 1' },
    { kind: 'nop', code: 'db.execute(q)' },
  ];
  const edges: [number, number][] = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],
    [4, 5],
    [5, 6],
    [3, 7],
    o.loop ? [6, 3] : [6, 7],
  ];
  return { stmts, edges };
}

/** función de transferencia de una sentencia: conjunto contaminado a la entrada → a la salida */
export function transfer(s: Stmt, T: Mask): Mask {
  switch (s.kind) {
    case 'source':
      return T | bit(s.x);
    case 'const':
    case 'sanitize':
      return T & ~bit(s.x);
    case 'nop':
      return T;
    case 'assign': {
      const hit = s.deps.some((d) => T & bit(d));
      return (T & ~bit(s.x)) | (hit ? bit(s.x) : 0);
    }
    case 'xor': {
      // ERRÓNEA a propósito: «dos entradas contaminadas se cancelan». No es monótona.
      const a = (T & bit(s.deps[0])) !== 0;
      const b = (T & bit(s.deps[1])) !== 0;
      return (T & ~bit(s.x)) | (a !== b ? bit(s.x) : 0);
    }
  }
}

/** un paso de Kleene en paralelo (Jacobi): OUT'(n) = f_n(⋃ OUT(p) para p predecesor de n) */
export function stepF(cfg: Cfg, X: Mask[]): Mask[] {
  return cfg.stmts.map((s, n) => {
    let IN = 0;
    for (const [a, b] of cfg.edges) if (b === n) IN |= X[a];
    return transfer(s, IN);
  });
}

export interface Iteration {
  states: Mask[][]; // states[k] = F^k(inicio)
  stableAt: number | null; // primer k con F^k = F^(k+1)
  cycle: { start: number; period: number } | null;
}

export function iterate(cfg: Cfg, fromTop: boolean, cap = 40): Iteration {
  const full = (1 << TVARS.length) - 1;
  const states: Mask[][] = [cfg.stmts.map(() => (fromTop ? full : 0))];
  const seen = new Map<string, number>([[states[0].join(','), 0]]);
  for (let k = 0; k < cap; k++) {
    const next = stepF(cfg, states[k]);
    states.push(next);
    const key = next.join(',');
    if (key === states[k].join(',')) return { states, stableAt: k, cycle: null };
    const prev = seen.get(key);
    if (prev !== undefined) return { states, stableAt: null, cycle: { start: prev, period: k + 1 - prev } };
    seen.set(key, k + 1);
  }
  return { states, stableAt: null, cycle: null };
}
