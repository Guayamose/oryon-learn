// Utilidades de los interactivos de m09-l20: el analizador de expresiones del contador de temporales,
// el modelo de bloques del GEMM de Goto y las tres formas de calcular una recurrencia lineal.
import { rng } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Expresiones de arrays                                               */
/* ------------------------------------------------------------------ */

export type Node =
  | { kind: 'var'; name: string }
  | { kind: 'num'; value: number }
  | { kind: 'bin'; op: '+' | '-' | '*' | '/'; l: Node; r: Node }
  | { kind: 'neg'; x: Node }
  | { kind: 'fn'; name: string; x: Node };

export const FUNCS = ['exp', 'log', 'sqrt', 'sin', 'cos', 'abs', 'tanh'];

/** Analizador descendente recursivo: suma, resta, producto, cociente, menos unario, paréntesis y funciones de FUNCS. */
export function parseExpr(src: string): { node: Node } | { error: string } {
  const toks: string[] = [];
  const re = /\s*([A-Za-z_][A-Za-z_0-9]*|\d+(?:\.\d*)?(?:e[+-]?\d+)?|\.\d+|[-+*/()])/y;
  let pos = 0;
  const s = src.trim();
  while (pos < s.length) {
    re.lastIndex = pos;
    const m = re.exec(s);
    if (!m) return { error: `carácter no reconocido: «${s[pos]}»` };
    toks.push(m[1]);
    pos = re.lastIndex;
    while (pos < s.length && s[pos] === ' ') pos++;
  }
  if (!toks.length) return { error: 'escribe una expresión' };
  let i = 0;
  const peek = () => toks[i];
  const take = () => toks[i++];
  const expr = (): Node => {
    let n = term();
    while (peek() === '+' || peek() === '-') {
      const op = take() as '+' | '-';
      n = { kind: 'bin', op, l: n, r: term() };
    }
    return n;
  };
  const term = (): Node => {
    let n = unary();
    while (peek() === '*' || peek() === '/') {
      const op = take() as '*' | '/';
      n = { kind: 'bin', op, l: n, r: unary() };
    }
    return n;
  };
  const unary = (): Node => {
    if (peek() === '-') {
      take();
      return { kind: 'neg', x: unary() };
    }
    if (peek() === '+') {
      take();
      return unary();
    }
    return atom();
  };
  const atom = (): Node => {
    const t = take();
    if (t === undefined) throw new Error('la expresión termina antes de tiempo');
    if (t === '(') {
      const n = expr();
      if (take() !== ')') throw new Error('falta un paréntesis de cierre');
      return n;
    }
    if (/^[\d.]/.test(t)) return { kind: 'num', value: Number(t) };
    if (/^[A-Za-z_]/.test(t)) {
      if (peek() === '(') {
        if (!FUNCS.includes(t)) throw new Error(`función desconocida: ${t} (usa ${FUNCS.join(', ')})`);
        take();
        const x = expr();
        if (take() !== ')') throw new Error('falta un paréntesis de cierre');
        return { kind: 'fn', name: t, x };
      }
      return { kind: 'var', name: t };
    }
    throw new Error(`símbolo inesperado: «${t}»`);
  };
  try {
    const node = expr();
    if (i < toks.length) return { error: `sobra «${toks[i]}»` };
    return { node };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

/** ¿El nodo produce un array (depende de alguna variable)? Las constantes se pliegan y no tocan memoria. */
export const isArray = (n: Node): boolean =>
  n.kind === 'var' ? true : n.kind === 'num' ? false : n.kind === 'bin' ? isArray(n.l) || isArray(n.r) : isArray(n.x);

export interface Pass {
  /** nodo que calcula esta pasada */
  node: Node;
  /** operandos array que lee (variables o temporales) */
  reads: string[];
  /** nombre del array que escribe */
  out: string;
  /** temporales vivos justo al ejecutarla (operandos + salida) */
  live: number;
}

export interface Plan {
  passes: Pass[];
  vars: string[];
  /** etiqueta (t1, t2, ..., y) de cada nodo interno que es una pasada */
  label: Map<Node, string>;
  /** arrays nuevos (temporales y resultado) vivos a la vez, en el peor momento */
  peakLive: number;
}

/**
 * Orden de evaluación de NumPy: postorden de izquierda a derecha, una pasada (un ufunc) por cada operación con algún
 * operando array. Cada pasada lee sus operandos array y escribe un temporal nuevo; el último es el resultado y.
 * Un temporal se libera en cuanto lo consume la operación siguiente (recuento de referencias de CPython).
 */
export function plan(root: Node): Plan {
  const passes: Pass[] = [];
  const vars: string[] = [];
  const label = new Map<Node, string>();
  let t = 0;
  let live = 0;
  let peak = 0;
  const visit = (n: Node): string | null => {
    if (n.kind === 'var') {
      if (!vars.includes(n.name)) vars.push(n.name);
      return n.name;
    }
    if (n.kind === 'num') return null;
    if (!isArray(n)) return null;
    const kids = n.kind === 'bin' ? [visit(n.l), visit(n.r)] : [visit(n.x)];
    const reads = kids.filter((k): k is string => k !== null);
    const out = `t${++t}`;
    live += 1;
    peak = Math.max(peak, live);
    passes.push({ node: n, reads, out, live });
    const freed = reads.filter((r) => /^t\d+$/.test(r)).length;
    live -= freed;
    label.set(n, out);
    return out;
  };
  visit(root);
  // la última pasada escribe el resultado, que no es un temporal
  if (passes.length) {
    const last = passes[passes.length - 1];
    label.set(last.node, 'y');
    for (const p of passes) p.reads = p.reads.map((r) => (r === last.out ? 'y' : r));
    last.out = 'y';
  }
  return { passes, vars, label, peakLive: peak };
}

/* ------------------------------------------------------------------ */
/* GEMM de Goto: tamaños de bloque y tráfico                           */
/* ------------------------------------------------------------------ */

export interface GotoParams {
  s: number; // bytes por elemento
  mr: number;
  nr: number;
  L1: number; // bytes
  L2: number;
  L3: number;
}

const floorTo = (x: number, q: number) => Math.max(q, Math.floor(x / q) * q);

/**
 * Reglas de tamaño de bloque (modelo simplificado y explícito, inspirado en Low et al., 2016):
 *   kc: la microtira de B~ (kc x nr) ocupa la mitad de L1;
 *   mc: el bloque A~ (mc x kc) ocupa la mitad de L2;
 *   nc: el panel B~ (kc x nc) ocupa la mitad de L3.
 * La otra mitad de cada nivel queda para lo que circula por él (A~ por L1, B~ por L2, C).
 */
export function gotoBlocks(p: GotoParams) {
  const kc = floorTo(p.L1 / 2 / (p.nr * p.s), 8);
  const mc = floorTo(p.L2 / 2 / (kc * p.s), p.mr);
  const nc = floorTo(p.L3 / 2 / (kc * p.s), p.nr);
  return { kc, mc, nc };
}

/** Lecturas de memoria principal (en elementos) de C = AB con m = n = k = N y los bloques dados. */
export function gotoTraffic(N: number, kc: number, nc: number) {
  const cd = (a: number, b: number) => Math.ceil(a / b);
  const A = N * N * cd(N, nc);
  const B = N * N;
  const Cr = N * N * cd(N, kc);
  return { A, B, Cr, Cw: Cr, perA: cd(N, nc), perC: cd(N, kc) };
}

/* ------------------------------------------------------------------ */
/* Recurrencia lineal y_t = a_t y_{t-1} + x_t                          */
/* ------------------------------------------------------------------ */

/** Serie positiva reproducible (precios de un paseo aleatorio geométrico, en torno a 1). */
export function series(T: number, seed = 7): number[] {
  const g = rng(seed);
  const out: number[] = [];
  let p = 1;
  for (let t = 0; t < T; t++) {
    p *= Math.exp(0.01 * g.normal());
    out.push(p);
  }
  return out;
}

export function recSequential(a: number[], x: number[]): number[] {
  const y: number[] = [];
  let v = 0;
  for (let t = 0; t < x.length; t++) {
    v = a[t] * v + x[t];
    y.push(v);
  }
  return y;
}

/** Scan de Hillis y Steele sobre pares (A, X): las mismas operaciones que la celda scan_afin de la lección. */
export function recScan(a: number[], x: number[]): number[] {
  let A = a.slice();
  let X = x.slice();
  for (let k = 1; k < X.length; k *= 2) {
    const A2 = A.slice();
    const X2 = X.slice();
    for (let t = k; t < X.length; t++) {
      X2[t] = A[t] * X[t - k] + X[t];
      A2[t] = A[t] * A[t - k];
    }
    A = A2;
    X = X2;
  }
  return X;
}

/** El mismo truco con a_t = a constante y L_t = (t + 1) log a calculado con un solo redondeo (como ewma_log). */
export function recLogTrickConst(a: number, x: number[]): number[] {
  const la = Math.log(a);
  const y: number[] = [];
  let S = 0;
  for (let t = 0; t < x.length; t++) {
    const L = (t + 1) * la;
    S += x[t] * Math.exp(-L);
    y.push(Math.exp(L) * S);
  }
  return y;
}
