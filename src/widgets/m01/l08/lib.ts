/*
  Utilidades compartidas por los interactivos de m01-l08 (invariantes de bucle y terminación).
  - Aritmética entera con la semántica de Python (división entera, resto con el signo del divisor, mcd).
  - Un lenguaje de expresiones pequeño y seguro (sin eval) para escribir invariantes candidatos.
  - Bucles de ejemplo y comprobación de las tres obligaciones sobre todos los estados de una caja acotada.
  - Trazas de la búsqueda binaria de cota inferior y de la bandera holandesa, con errores inyectables.
  - Euclides extendido y series de variantes (Euclides, búsqueda binaria, orden lexicográfico, Collatz).
*/
import { rng } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Aritmética con la semántica de Python                               */
/* ------------------------------------------------------------------ */

export const pyMod = (a: number, b: number) => {
  const r = a % b;
  return r !== 0 && r < 0 !== b < 0 ? r + b : r;
};
export const pyDiv = (a: number, b: number) => Math.floor(a / b);
export function gcd(a: number, b: number): number {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

/* ------------------------------------------------------------------ */
/* Lenguaje de expresiones                                             */
/* ------------------------------------------------------------------ */

export type Value = number | boolean;
export type Env = Record<string, number>;
type Ev = (e: Env) => Value;

interface Tok {
  t: 'num' | 'id' | 'op' | 'end';
  v: string;
  pos: number;
}

const OPS = ['=>', '==', '!=', '<=', '>=', '//', '**', '&&', '||', '<', '>', '+', '-', '*', '/', '%', '(', ')', ',', '!', '='];
const UNICODE: Record<string, string> = { '≤': '<=', '≥': '>=', '≠': '!=', '∧': '&&', '∨': '||', '¬': '!', '⇒': '=>', '→': '=>', '−': '-', '·': '*', '×': '*' };

function tokenize(src: string): Tok[] {
  const s = [...src].map((c) => UNICODE[c] ?? c).join('');
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (/[0-9]/.test(c)) {
      let j = i;
      while (j < s.length && /[0-9_]/.test(s[j])) j++;
      out.push({ t: 'num', v: s.slice(i, j).replace(/_/g, ''), pos: i });
      i = j;
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      let j = i;
      while (j < s.length && /[A-Za-z0-9_]/.test(s[j])) j++;
      out.push({ t: 'id', v: s.slice(i, j), pos: i });
      i = j;
      continue;
    }
    const op = OPS.find((o) => s.startsWith(o, i));
    if (!op) throw new Error(`carácter inesperado «${c}»`);
    if (op === '=') throw new Error('para comparar se escribe «==», no «=»');
    out.push({ t: 'op', v: op, pos: i });
    i += op.length;
  }
  out.push({ t: 'end', v: '', pos: s.length });
  return out;
}

const num = (v: Value) => (typeof v === 'boolean' ? (v ? 1 : 0) : v);
const truthy = (v: Value) => (typeof v === 'boolean' ? v : v !== 0);

const FUNCS: Record<string, { arity: [number, number]; f: (...xs: number[]) => number }> = {
  gcd: { arity: [2, 2], f: (a, b) => gcd(a, b) },
  abs: { arity: [1, 1], f: (a) => Math.abs(a) },
  min: { arity: [2, 4], f: (...xs) => Math.min(...xs) },
  max: { arity: [2, 4], f: (...xs) => Math.max(...xs) },
};

class EvalError extends Error {}

export interface Compiled {
  ok: true;
  ev: Ev;
}
export interface CompileError {
  ok: false;
  error: string;
}

/**
 * Compila una expresión al estilo de Python: enteros, + − * // % / **, comparaciones encadenables
 * (0 <= r < b), and/or/not (también && || !), implicación =>, True/False y las funciones gcd, abs, min, max.
 * Solo admite las variables indicadas. No usa eval.
 */
export function compile(src: string, vars: string[]): Compiled | CompileError {
  let toks: Tok[];
  try {
    toks = tokenize(src);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  let k = 0;
  const peek = () => toks[k];
  const isOp = (v: string) => peek().t === 'op' && peek().v === v;
  const isKw = (v: string) => peek().t === 'id' && peek().v === v;
  const fail = (msg: string): never => {
    throw new Error(msg);
  };
  const expect = (v: string) => {
    if (!isOp(v)) fail(`falta «${v}»`);
    k++;
  };

  const implies = (): Ev => {
    const a = or();
    if (isOp('=>')) {
      k++;
      const b = implies();
      return (e) => !truthy(a(e)) || truthy(b(e));
    }
    return a;
  };
  const or = (): Ev => {
    let a = and();
    while (isOp('||') || isKw('or')) {
      k++;
      const l = a;
      const r = and();
      a = (e) => truthy(l(e)) || truthy(r(e));
    }
    return a;
  };
  const and = (): Ev => {
    let a = not();
    while (isOp('&&') || isKw('and')) {
      k++;
      const l = a;
      const r = not();
      a = (e) => truthy(l(e)) && truthy(r(e));
    }
    return a;
  };
  const not = (): Ev => {
    if (isOp('!') || isKw('not')) {
      k++;
      const a = not();
      return (e) => !truthy(a(e));
    }
    return cmp();
  };
  const CMP = ['==', '!=', '<', '<=', '>', '>='];
  const cmp = (): Ev => {
    const first = sum();
    const rest: [string, Ev][] = [];
    while (peek().t === 'op' && CMP.includes(peek().v)) {
      const op = peek().v;
      k++;
      rest.push([op, sum()]);
    }
    if (!rest.length) return first;
    return (e) => {
      let left = num(first(e));
      for (const [op, f] of rest) {
        const right = num(f(e));
        const ok =
          op === '==' ? left === right : op === '!=' ? left !== right : op === '<' ? left < right : op === '<=' ? left <= right : op === '>' ? left > right : left >= right;
        if (!ok) return false;
        left = right;
      }
      return true;
    };
  };
  const sum = (): Ev => {
    let a = term();
    while (isOp('+') || isOp('-')) {
      const op = peek().v;
      k++;
      const l = a;
      const r = term();
      a = op === '+' ? (e) => num(l(e)) + num(r(e)) : (e) => num(l(e)) - num(r(e));
    }
    return a;
  };
  const term = (): Ev => {
    let a = unary();
    while (isOp('*') || isOp('//') || isOp('/') || isOp('%')) {
      const op = peek().v;
      k++;
      const l = a;
      const r = unary();
      if (op === '*') a = (e) => num(l(e)) * num(r(e));
      else
        a = (e) => {
          const d = num(r(e));
          if (d === 0) throw new EvalError('división por cero');
          const n = num(l(e));
          return op === '//' ? pyDiv(n, d) : op === '%' ? pyMod(n, d) : n / d;
        };
    }
    return a;
  };
  const unary = (): Ev => {
    if (isOp('-')) {
      k++;
      const a = unary();
      return (e) => -num(a(e));
    }
    if (isOp('+')) {
      k++;
      return unary();
    }
    return power();
  };
  const power = (): Ev => {
    const a = atom();
    if (isOp('**')) {
      k++;
      const b = unary();
      return (e) => {
        const x = num(b(e));
        if (Math.abs(x) > 200) throw new EvalError('exponente demasiado grande');
        return num(a(e)) ** x;
      };
    }
    return a;
  };
  const atom = (): Ev => {
    const t = peek();
    if (t.t === 'num') {
      k++;
      const v = Number(t.v);
      return () => v;
    }
    if (isOp('(')) {
      k++;
      const a = implies();
      expect(')');
      return a;
    }
    if (t.t === 'id') {
      k++;
      if (t.v === 'True') return () => true;
      if (t.v === 'False') return () => false;
      if (['and', 'or', 'not'].includes(t.v)) fail(`«${t.v}» fuera de lugar`);
      if (isOp('(')) {
        const fn = Object.prototype.hasOwnProperty.call(FUNCS, t.v) ? FUNCS[t.v] : undefined;
        if (!fn) return fail(`función desconocida «${t.v}» (hay gcd, abs, min y max)`);
        k++;
        const args: Ev[] = [];
        if (!isOp(')')) {
          args.push(implies());
          while (isOp(',')) {
            k++;
            args.push(implies());
          }
        }
        expect(')');
        if (args.length < fn.arity[0] || args.length > fn.arity[1]) fail(`«${t.v}» no admite ${args.length} argumentos`);
        return (e) => fn.f(...args.map((g) => num(g(e))));
      }
      if (!vars.includes(t.v)) fail(`variable desconocida «${t.v}»; las variables son ${vars.join(', ')}`);
      const name = t.v;
      return (e) => e[name];
    }
    if (t.t === 'end') fail('la expresión está incompleta');
    return fail(`«${t.v}» fuera de lugar`);
  };

  try {
    if (peek().t === 'end') return { ok: false, error: 'escribe un predicado' };
    const ev = implies();
    if (peek().t !== 'end') fail(`sobra «${peek().v}»`);
    return { ok: true, ev };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Evalúa como predicado; un error en la evaluación (división por cero...) cuenta como falso. */
export function holds(ev: Ev, e: Env): boolean {
  try {
    return truthy(ev(e));
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Bucles de ejemplo y obligaciones de prueba                          */
/* ------------------------------------------------------------------ */

export interface LoopProgram {
  id: string;
  label: string;
  /** líneas de código Python; la de la guarda se resalta */
  code: string[];
  guardLine: number;
  params: string[];
  state: string[];
  pre: (s: Env) => boolean;
  init: (p: Env) => Env;
  guard: (s: Env) => boolean;
  body: (s: Env) => Env;
  post: (s: Env) => boolean;
  box: Record<string, [number, number]>;
  initial: string;
  suggestions: string[];
}

export const PROGRAMS: LoopProgram[] = [
  {
    id: 'bm',
    label: 'Sumas que no bajan de 0',
    code: ['# Pre: n >= 0', 'i, j = 1, 0', 'while i <= n:', '    j = j + i', '    i = i + 1', '# Post: j >= 0'],
    guardLine: 2,
    params: ['n'],
    state: ['i', 'j'],
    pre: (s) => s.n >= 0,
    init: (p) => ({ ...p, i: 1, j: 0 }),
    guard: (s) => s.i <= s.n,
    body: (s) => ({ ...s, j: s.j + s.i, i: s.i + 1 }),
    post: (s) => s.j >= 0,
    box: { n: [0, 6], i: [-6, 8], j: [-4, 24] },
    initial: 'j >= 0',
    suggestions: ['j >= 0', 'j >= 0 and i >= 1', 'j == i*(i-1)//2'],
  },
  {
    id: 'sum',
    label: 'Suma de 1 a n',
    code: ['# Pre: n >= 0', 'i, s = 0, 0', 'while i < n:', '    i = i + 1', '    s = s + i', '# Post: s == n*(n+1)//2'],
    guardLine: 2,
    params: ['n'],
    state: ['i', 's'],
    pre: (s) => s.n >= 0,
    init: (p) => ({ ...p, i: 0, s: 0 }),
    guard: (s) => s.i < s.n,
    body: (s) => ({ ...s, i: s.i + 1, s: s.s + s.i + 1 }),
    post: (s) => s.s === (s.n * (s.n + 1)) / 2,
    box: { n: [0, 8], i: [-3, 11], s: [-3, 50] },
    initial: 's == i*(i+1)//2',
    suggestions: ['s >= 0', 's == i*(i+1)//2', 's == i*(i+1)//2 and i <= n'],
  },
  {
    id: 'div',
    label: 'División entera',
    code: ['# Pre: a >= 0 and b >= 1', 'q, r = 0, a', 'while r >= b:', '    r = r - b', '    q = q + 1', '# Post: a == q*b + r and 0 <= r < b'],
    guardLine: 2,
    params: ['a', 'b'],
    state: ['q', 'r'],
    pre: (s) => s.a >= 0 && s.b >= 1,
    init: (p) => ({ ...p, q: 0, r: p.a }),
    guard: (s) => s.r >= s.b,
    body: (s) => ({ ...s, r: s.r - s.b, q: s.q + 1 }),
    post: (s) => s.a === s.q * s.b + s.r && s.r >= 0 && s.r < s.b,
    box: { a: [0, 12], b: [1, 4], q: [-2, 13], r: [-5, 13] },
    initial: 'a == q*b + r',
    suggestions: ['r >= 0', 'a == q*b + r', 'a == q*b + r and 0 <= r < b', 'a == q*b + r and r >= 0'],
  },
  {
    id: 'gcd',
    label: 'Euclides por restas',
    code: ['# Pre: a >= 1 and b >= 1', 'x, y = a, b', 'while x != y:', '    if x > y: x = x - y', '    else:     y = y - x', '# Post: x == gcd(a, b)'],
    guardLine: 2,
    params: ['a', 'b'],
    state: ['x', 'y'],
    pre: (s) => s.a >= 1 && s.b >= 1,
    init: (p) => ({ ...p, x: p.a, y: p.b }),
    guard: (s) => s.x !== s.y,
    body: (s) => (s.x > s.y ? { ...s, x: s.x - s.y } : { ...s, y: s.y - s.x }),
    post: (s) => s.x === gcd(s.a, s.b),
    box: { a: [1, 8], b: [1, 8], x: [-4, 12], y: [-4, 12] },
    initial: 'gcd(x, y) == gcd(a, b)',
    suggestions: ['x > 0 and y > 0', 'gcd(x, y) == gcd(a, b)', 'gcd(x, y) == gcd(a, b) and x > 0 and y > 0'],
  },
];

export interface Counterexample {
  before: Env;
  after?: Env;
}

export type Verdict =
  | { kind: 'ok'; count: number }
  | { kind: 'vacuous' }
  | { kind: 'fail'; cex: Counterexample; count: number; failures: number };

export interface ObligationReport {
  runs: { ok: boolean; states: number; cex?: Env; stepAt?: number; nonTerminating: number };
  init: Verdict;
  maint: Verdict;
  exit: Verdict;
  boxSize: number;
}

const size = (s: Env, vars: string[]) => vars.reduce((acc, v) => acc + Math.abs(s[v]), 0);

/** Recorre todos los estados de la caja (producto cartesiano de los rangos). */
function forEachState(prog: LoopProgram, vars: string[], f: (s: Env) => void) {
  const ranges = vars.map((v) => prog.box[v]);
  const cur: Env = {};
  const rec = (d: number) => {
    if (d === vars.length) {
      f({ ...cur });
      return;
    }
    const [lo, hi] = ranges[d];
    for (let x = lo; x <= hi; x++) {
      cur[vars[d]] = x;
      rec(d + 1);
    }
  };
  rec(0);
}

/**
 * Comprueba las obligaciones de un invariante candidato:
 * - ejecuciones: el predicado vale en la cabeza del bucle en todas las ejecuciones desde los parámetros de la caja;
 * - inicialización: Pre ⇒ I tras la inicialización;
 * - mantenimiento: I ∧ B ⇒ I tras el cuerpo, para TODOS los estados de la caja (alcanzables o no);
 * - salida: I ∧ ¬B ⇒ Post, también para todos los estados de la caja.
 * Devuelve el contraejemplo de menor tamaño (suma de valores absolutos) de cada obligación que falla.
 */
export function checkObligations(prog: LoopProgram, inv: Ev): ObligationReport {
  const vars = [...prog.params, ...prog.state];
  // ejecuciones
  let states = 0;
  let runCex: Env | undefined;
  let stepAt: number | undefined;
  let nonTerminating = 0;
  forEachState(prog, prog.params, (p) => {
    if (!prog.pre(p)) return;
    let s = prog.init(p);
    for (let k = 0; k <= 400; k++) {
      states++;
      if (!holds(inv, s) && (!runCex || size(s, vars) < size(runCex, vars))) {
        runCex = s;
        stepAt = k;
      }
      if (!prog.guard(s)) return;
      if (k === 400) nonTerminating++;
      s = prog.body(s);
    }
  });

  // inicialización
  let initFail: Env | undefined;
  let initCount = 0;
  let initFailures = 0;
  forEachState(prog, prog.params, (p) => {
    if (!prog.pre(p)) return;
    initCount++;
    const s = prog.init(p);
    if (!holds(inv, s)) {
      initFailures++;
      if (!initFail || size(s, vars) < size(initFail, vars)) initFail = s;
    }
  });

  // mantenimiento y salida sobre toda la caja
  let mCount = 0;
  let mFailures = 0;
  let mCex: Counterexample | undefined;
  let eCount = 0;
  let eFailures = 0;
  let eCex: Env | undefined;
  let boxSize = 0;
  forEachState(prog, vars, (s) => {
    boxSize++;
    if (!prog.pre(s) || !holds(inv, s)) return;
    if (prog.guard(s)) {
      mCount++;
      const t = prog.body(s);
      if (!holds(inv, t)) {
        mFailures++;
        if (!mCex || size(s, vars) < size(mCex.before, vars)) mCex = { before: s, after: t };
      }
    } else {
      eCount++;
      if (!prog.post(s)) {
        eFailures++;
        if (!eCex || size(s, vars) < size(eCex, vars)) eCex = s;
      }
    }
  });

  const verdict = (count: number, failures: number, cex: Counterexample | undefined): Verdict =>
    count === 0 ? { kind: 'vacuous' } : cex ? { kind: 'fail', cex, count, failures } : { kind: 'ok', count };

  return {
    runs: { ok: !runCex, states, cex: runCex, stepAt, nonTerminating },
    init: verdict(initCount, initFailures, initFail ? { before: initFail } : undefined),
    maint: verdict(mCount, mFailures, mCex),
    exit: verdict(eCount, eFailures, eCex ? { before: eCex } : undefined),
    boxSize,
  };
}

/* ------------------------------------------------------------------ */
/* Búsqueda binaria de cota inferior                                   */
/* ------------------------------------------------------------------ */

export type BsBug = 'ok' | 'hi' | 'lo' | 'guard';
export type Status = 'run' | 'done' | 'stuck' | 'oob';

export interface BsFrame {
  lo: number;
  hi: number;
  mid: number | null;
  note: string;
  status: Status;
}

export const BS_ARRAY = [1, 2, 2, 3, 5, 5, 5, 7, 8, 8, 9, 9];

export function traceLowerBound(a: number[], x: number, bug: BsBug): BsFrame[] {
  const n = a.length;
  let lo = 0;
  let hi = n;
  const frames: BsFrame[] = [{ lo, hi, mid: null, note: `Inicio: lo = 0, hi = n = ${n}. Todo el array es desconocido y el invariante se cumple trivialmente.`, status: 'run' }];
  const guard = () => (bug === 'guard' ? lo <= hi : lo < hi);
  for (let it = 0; it < 40 && guard(); it++) {
    const mid = lo + Math.floor((hi - lo) / 2);
    if (mid >= n) {
      frames.push({ lo, hi, mid, note: `lo = hi = ${lo} y la guarda lo ≤ hi sigue siendo cierta: mid = ${mid} y a[${mid}] está fuera del array.`, status: 'oob' });
      return frames;
    }
    const [plo, phi] = [lo, hi];
    let note: string;
    if (a[mid] < x) {
      lo = bug === 'lo' ? mid : mid + 1;
      note = `a[${mid}] = ${a[mid]} < ${x}: todo lo que hay hasta mid es menor que x, así que lo ← ${bug === 'lo' ? 'mid' : 'mid + 1'} = ${lo}.`;
    } else {
      hi = bug === 'hi' ? mid - 1 : mid;
      note = `a[${mid}] = ${a[mid]} ≥ ${x}: desde mid todo es ≥ x, así que hi ← ${bug === 'hi' ? 'mid − 1' : 'mid'} = ${hi}.`;
    }
    if (lo === plo && hi === phi) {
      frames.push({ lo, hi, mid, note: `${note} Pero lo y hi no han cambiado: la variante hi − lo = ${hi - lo} no decrece y el bucle no termina.`, status: 'stuck' });
      return frames;
    }
    frames.push({ lo, hi, mid, note, status: 'run' });
  }
  const last = frames[frames.length - 1];
  last.status = 'done';
  last.note += ` La guarda es falsa: el bucle termina y devuelve lo = ${lo}.`;
  return frames;
}

/** Cláusulas del invariante de la cota inferior: [rango, ∀j<lo a[j]<x, ∀j≥hi a[j]≥x] y celdas que las violan. */
export function bsInvariant(a: number[], x: number, lo: number, hi: number) {
  const n = a.length;
  const range = 0 <= lo && lo <= hi && hi <= n;
  const badLeft: number[] = [];
  const badRight: number[] = [];
  for (let j = 0; j < Math.min(lo, n); j++) if (!(a[j] < x)) badLeft.push(j);
  for (let j = Math.max(hi, 0); j < n; j++) if (!(a[j] >= x)) badRight.push(j);
  return { range, badLeft, badRight, ok: range && !badLeft.length && !badRight.length };
}

/* ------------------------------------------------------------------ */
/* Bandera holandesa                                                   */
/* ------------------------------------------------------------------ */

export type FlagBug = 'ok' | 'skip' | 'guard';

export interface FlagFrame {
  a: number[];
  lt: number;
  i: number;
  gt: number;
  swap: [number, number] | null;
  probe: number | null;
  note: string;
  status: Status;
}

export function flagArray(seed: number, n = 12): number[] {
  const r = rng(seed);
  return Array.from({ length: n }, () => r.int(1, 9));
}

export function traceFlag(a0: number[], p: number, bug: FlagBug): FlagFrame[] {
  const a = [...a0];
  const n = a.length;
  let lt = 0;
  let i = 0;
  let gt = n;
  const frames: FlagFrame[] = [{ a: [...a], lt, i, gt, swap: null, probe: null, note: `Inicio: lt = i = 0, gt = n = ${n}. Todo está por clasificar.`, status: 'run' }];
  const guard = () => (bug === 'guard' ? i <= gt : i < gt);
  const swap = (u: number, v: number) => ([a[u], a[v]] = [a[v], a[u]]);
  for (let it = 0; it < 60 && guard(); it++) {
    if (i >= n) {
      frames.push({ a: [...a], lt, i, gt, swap: null, probe: i, note: `i = gt = ${i} y la guarda i ≤ gt sigue siendo cierta: a[${i}] está fuera del array.`, status: 'oob' });
      return frames;
    }
    const v = a[i];
    const probe = i;
    let note: string;
    let sw: [number, number] | null = null;
    if (v < p) {
      sw = [lt, i];
      swap(lt, i);
      note = `a[${probe}] = ${v} < ${p}: se intercambia con a[lt] = a[${lt}] y avanzan lt e i.`;
      lt++;
      i++;
    } else if (v > p) {
      gt--;
      sw = [i, gt];
      swap(i, gt);
      note = `a[${probe}] = ${v} > ${p}: gt baja a ${gt} y se intercambia con a[${gt}] = ${a[i]}${bug === 'skip' ? '; además, por error, i avanza sin mirar lo que ha llegado.' : '; i no avanza, porque lo que llega no se ha mirado.'}`;
      if (bug === 'skip') i++;
    } else {
      i++;
      note = `a[${probe}] = ${v} = ${p}: ya está en su sitio, i avanza.`;
    }
    frames.push({ a: [...a], lt, i, gt, swap: sw, probe, note, status: 'run' });
  }
  const last = frames[frames.length - 1];
  last.status = 'done';
  last.note += ' La guarda es falsa: el bucle termina.';
  return frames;
}

export function flagInvariant(a: number[], p: number, lt: number, i: number, gt: number) {
  const n = a.length;
  const range = 0 <= lt && lt <= i && i <= gt && gt <= n;
  const badLess: number[] = [];
  const badEq: number[] = [];
  const badGreater: number[] = [];
  for (let j = 0; j < Math.min(lt, n); j++) if (!(a[j] < p)) badLess.push(j);
  for (let j = Math.max(lt, 0); j < Math.min(i, n); j++) if (a[j] !== p) badEq.push(j);
  for (let j = Math.max(gt, 0); j < n; j++) if (!(a[j] > p)) badGreater.push(j);
  return { range, badLess, badEq, badGreater, ok: range && !badLess.length && !badEq.length && !badGreater.length };
}

/* ------------------------------------------------------------------ */
/* Euclides extendido                                                  */
/* ------------------------------------------------------------------ */

export interface EuclidRow {
  r: number;
  s: number;
  t: number;
  /** cociente q_i = ⌊r_{i−1} / r_i⌋ (null en la primera fila y en la del resto 0) */
  q: number | null;
}

/** Filas r_i = s_i·a + t_i·b de Euclides extendido, desde (a, b) hasta el resto 0. */
export function extendedEuclid(a: number, b: number): EuclidRow[] {
  const rows: EuclidRow[] = [
    { r: a, s: 1, t: 0, q: null },
    { r: b, s: 0, t: 1, q: null },
  ];
  while (rows[rows.length - 1].r !== 0) {
    const prev = rows[rows.length - 2];
    const cur = rows[rows.length - 1];
    const q = Math.floor(prev.r / cur.r);
    cur.q = q;
    rows.push({ r: prev.r - q * cur.r, s: prev.s - q * cur.s, t: prev.t - q * cur.t, q: null });
  }
  return rows;
}

export interface Square {
  x: number;
  y: number;
  side: number;
  step: number;
}

/** Teselado de un rectángulo a × b (a ≥ b) con los cuadrados de Euclides: el paso i coloca q_i cuadrados de lado r_i. */
export function euclidSquares(a: number, b: number): Square[] {
  const out: Square[] = [];
  let x = 0;
  let y = 0;
  let w = a;
  let h = b;
  let step = 1;
  while (w > 0 && h > 0) {
    if (w >= h) {
      const q = Math.floor(w / h);
      for (let k = 0; k < q; k++) out.push({ x: x + k * h, y, side: h, step });
      x += q * h;
      w -= q * h;
    } else {
      const q = Math.floor(h / w);
      for (let k = 0; k < q; k++) out.push({ x, y: y + k * w, side: w, step });
      y += q * w;
      h -= q * w;
    }
    step++;
  }
  return out;
}

export function fib(k: number): number {
  let [f0, f1] = [0, 1];
  for (let i = 0; i < k; i++) [f0, f1] = [f1, f0 + f1];
  return f0;
}

/** Mayor k con F_{k+1} ≤ b: la cota de Lamé para el número de divisiones con divisor inicial b. */
export function lameBound(b: number): number {
  let k = 0;
  while (fib(k + 2) <= b) k++;
  return k;
}

/* ------------------------------------------------------------------ */
/* Series de variantes                                                 */
/* ------------------------------------------------------------------ */

export function euclidVariant(a: number, b: number): number[] {
  const out = [b];
  while (b !== 0) {
    [a, b] = [b, a % b];
    out.push(b);
  }
  return out;
}

/** hi − lo a lo largo de la búsqueda de la cota inferior de x en [0, 1, ..., n − 1]. */
export function binaryVariant(n: number, x: number): number[] {
  let lo = 0;
  let hi = n;
  const out = [hi - lo];
  while (lo < hi) {
    const mid = lo + Math.floor((hi - lo) / 2);
    if (mid < x) lo = mid + 1;
    else hi = mid;
    out.push(hi - lo);
  }
  return out;
}

export function collatz(n: number, cap = 2000): number[] {
  const out = [n];
  while (n !== 1 && out.length < cap) {
    n = n % 2 === 0 ? n / 2 : 3 * n + 1;
    out.push(n);
  }
  return out;
}

/**
 * Bucle sobre (x, y) que, mientras x > 0 o y > 0, o bien decrementa x y da a y un valor arbitrario en [0, ymax],
 * o bien decrementa y. Las elecciones salen de rng(seed).
 */
export function lexPath(x0: number, y0: number, ymax: number, seed: number, pX = 0.22): [number, number][] {
  const r = rng(seed);
  let x = x0;
  let y = y0;
  const out: [number, number][] = [[x, y]];
  while ((x > 0 || y > 0) && out.length < 4000) {
    if (x > 0 && (y === 0 || r.uniform() < pX)) {
      x -= 1;
      y = r.int(0, ymax);
    } else {
      y -= 1;
    }
    out.push([x, y]);
  }
  return out;
}
