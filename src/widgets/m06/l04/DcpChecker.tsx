import { useMemo, useState, type CSSProperties } from 'react';
import { Widget, Select, Toggle, Readout, Callout, RichText, ControlGroup, Legend, rng } from '@/widgets/kit';

/*
  Interactivo 4 de m06-l04: ¿lo acepta DCP?
  Pregunta: ¿cómo decide CVXPY, nodo a nodo, si una expresión es convexa, y por qué rechaza expresiones que sí lo son?
  El lector escribe una expresión (o elige una de la lista) con las variables x, y, z y ve el árbol con la curvatura y el
  signo de cada nodo y la regla de composición aplicada; el nodo que rompe la regla se marca con su motivo. A la derecha
  del veredicto DCP, un muestreo numérico dice si la función es convexa de verdad: así se ve que DCP es una condición
  suficiente, no necesaria, y qué reescritura la salva.
*/

/* ------------------------------------------------------------------ */
/* Análisis sintáctico                                                 */
/* ------------------------------------------------------------------ */

type Ast =
  | { t: 'num'; v: number }
  | { t: 'var'; name: string }
  | { t: 'call'; name: string; args: Ast[] }
  | { t: 'bin'; op: '+' | '-' | '*' | '/' | '^'; a: Ast; b: Ast }
  | { t: 'neg'; a: Ast }
  | { t: 'vec'; items: Ast[] };

const VARS = ['x', 'y', 'z'];

function tokenize(s: string): string[] {
  const re = /\s*(\d+\.?\d*(?:e[+-]?\d+)?|\.\d+|[A-Za-z_][A-Za-z_0-9]*|\*\*|[-+*/^()[\],])/y;
  const out: string[] = [];
  let pos = 0;
  while (pos < s.length) {
    if (/^\s*$/.test(s.slice(pos))) break;
    re.lastIndex = pos;
    const m = re.exec(s);
    if (!m) throw new Error(`carácter no reconocido: «${s.slice(pos).trim()[0]}»`);
    out.push(m[1] === '**' ? '^' : m[1]);
    pos = re.lastIndex;
  }
  return out;
}

function parse(src: string): Ast {
  const tk = tokenize(src);
  let i = 0;
  const peek = () => tk[i];
  const eat = (t?: string) => {
    if (t && tk[i] !== t) throw new Error(`se esperaba «${t}»${tk[i] ? ` y aparece «${tk[i]}»` : ' al final de la expresión'}`);
    return tk[i++];
  };
  const sum = (): Ast => {
    let a = prod();
    while (peek() === '+' || peek() === '-') {
      const op = eat() as '+' | '-';
      a = { t: 'bin', op, a, b: prod() };
    }
    return a;
  };
  const prod = (): Ast => {
    let a = unary();
    while (peek() === '*' || peek() === '/') {
      const op = eat() as '*' | '/';
      a = { t: 'bin', op, a, b: unary() };
    }
    return a;
  };
  const unary = (): Ast => {
    if (peek() === '-') {
      eat();
      return { t: 'neg', a: unary() };
    }
    if (peek() === '+') {
      eat();
      return unary();
    }
    return pow();
  };
  const pow = (): Ast => {
    const a = atom();
    if (peek() === '^') {
      eat();
      return { t: 'bin', op: '^', a, b: unary() };
    }
    return a;
  };
  const atom = (): Ast => {
    const t = peek();
    if (t === undefined) throw new Error('la expresión está incompleta');
    if (/^[\d.]/.test(t)) {
      eat();
      return { t: 'num', v: parseFloat(t) };
    }
    if (t === '(') {
      eat();
      const e = sum();
      eat(')');
      return e;
    }
    if (t === '[') {
      eat();
      const items: Ast[] = [sum()];
      while (peek() === ',') {
        eat();
        items.push(sum());
      }
      eat(']');
      return { t: 'vec', items };
    }
    if (/^[A-Za-z_]/.test(t)) {
      eat();
      if (peek() === '(') {
        eat();
        const args: Ast[] = [];
        if (peek() !== ')') {
          args.push(sum());
          while (peek() === ',') {
            eat();
            args.push(sum());
          }
        }
        eat(')');
        if (t === 'hstack' || t === 'vstack') return args.length === 1 && args[0].t === 'vec' ? args[0] : { t: 'vec', items: args };
        return { t: 'call', name: t, args };
      }
      if (t === 'inf') return { t: 'num', v: Infinity };
      if (t === 'pi') return { t: 'num', v: Math.PI };
      if (!VARS.includes(t)) throw new Error(`variable desconocida: «${t}» (usa x, y o z)`);
      return { t: 'var', name: t };
    }
    throw new Error(`símbolo inesperado: «${t}»`);
  };
  const e = sum();
  if (i < tk.length) throw new Error(`sobra «${tk[i]}»`);
  return e;
}

const PREC: Record<string, number> = { '+': 1, '-': 1, '*': 2, '/': 2, '^': 4 };
function show(a: Ast, parent = 0): string {
  switch (a.t) {
    case 'num':
      return Number.isInteger(a.v) ? String(a.v) : a.v === Infinity ? 'inf' : String(+a.v.toFixed(4));
    case 'var':
      return a.name;
    case 'vec':
      return `[${a.items.map((x) => show(x)).join(', ')}]`;
    case 'call':
      return `${a.name}(${a.args.map((x) => show(x)).join(', ')})`;
    case 'neg': {
      const s = `-${show(a.a, 3)}`;
      return parent > 3 ? `(${s})` : s;
    }
    case 'bin': {
      const p = PREC[a.op];
      const s = `${show(a.a, p)}${a.op === '^' ? '^' : ` ${a.op} `}${show(a.b, a.op === '^' ? p : p + 0.5)}`;
      return p < parent ? `(${s})` : s;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Análisis DCP                                                        */
/* ------------------------------------------------------------------ */

type Curv = 'constant' | 'affine' | 'convex' | 'concave' | 'unknown';
interface Sign {
  nn: boolean;
  np: boolean;
}
const S_NN: Sign = { nn: true, np: false };
const S_NP: Sign = { nn: false, np: true };
const S_Z: Sign = { nn: true, np: true };
const S_U: Sign = { nn: false, np: false };
const signOf = (v: number): Sign => (v === 0 ? S_Z : v > 0 ? S_NN : S_NP);
const flipSign = (s: Sign): Sign => ({ nn: s.np, np: s.nn });
const mulSign = (a: Sign, b: Sign): Sign => ({
  nn: (a.nn && b.nn) || (a.np && b.np) || a.nn && a.np || b.nn && b.np,
  np: (a.nn && b.np) || (a.np && b.nn) || a.nn && a.np || b.nn && b.np,
});
const signText = (s: Sign) => (s.nn && s.np ? '= 0' : s.nn ? '≥ 0' : s.np ? '≤ 0' : 'signo ?');

interface DNode {
  text: string;
  curv: Curv;
  sign: Sign;
  children: DNode[];
  rule?: string;
  /** motivo de rechazo, solo en el nodo donde se rompe la regla */
  why?: string;
}

const isAff = (c: Curv) => c === 'constant' || c === 'affine';
const flipCurv = (c: Curv): Curv => (c === 'convex' ? 'concave' : c === 'concave' ? 'convex' : c);
const CURV_ES: Record<Curv, string> = { constant: 'constante', affine: 'afín', convex: 'convexa', concave: 'cóncava', unknown: 'sin curvatura DCP' };

type Mono = 'incr' | 'decr' | 'none';
interface Atom {
  curv: 'convex' | 'concave';
  mono: (i: number, s: Sign) => Mono;
  sign: (a: DNode[]) => Sign;
  desc: string;
}
const bySign = (_i: number, s: Sign): Mono => (s.nn ? 'incr' : s.np ? 'decr' : 'none');
const incr = (): Mono => 'incr';
const ATOMS: Record<string, Atom> = {
  abs: { curv: 'convex', mono: bySign, sign: () => S_NN, desc: 'abs es convexa; creciente si el argumento es ≥ 0 y decreciente si es ≤ 0' },
  square: { curv: 'convex', mono: bySign, sign: () => S_NN, desc: 'square es convexa; creciente si el argumento es ≥ 0 y decreciente si es ≤ 0' },
  sum_squares: { curv: 'convex', mono: bySign, sign: () => S_NN, desc: 'sum_squares es convexa; creciente si los argumentos son ≥ 0 y decreciente si son ≤ 0' },
  norm: { curv: 'convex', mono: bySign, sign: () => S_NN, desc: 'norm es convexa; creciente si los argumentos son ≥ 0 y decreciente si son ≤ 0' },
  pos: { curv: 'convex', mono: incr, sign: () => S_NN, desc: 'pos(a) = max(a, 0) es convexa y creciente' },
  sqrt: { curv: 'concave', mono: incr, sign: () => S_NN, desc: 'sqrt es cóncava y creciente' },
  exp: { curv: 'convex', mono: incr, sign: () => S_NN, desc: 'exp es convexa y creciente' },
  log: { curv: 'concave', mono: incr, sign: () => S_U, desc: 'log es cóncava y creciente' },
  inv_pos: { curv: 'convex', mono: () => 'decr', sign: () => S_NN, desc: 'inv_pos(a) = 1/a para a > 0 es convexa y decreciente' },
  max: { curv: 'convex', mono: incr, sign: (a) => ({ nn: a.some((n) => n.sign.nn), np: a.every((n) => n.sign.np) }), desc: 'max es convexa y creciente en cada argumento' },
  min: { curv: 'concave', mono: incr, sign: (a) => ({ nn: a.every((n) => n.sign.nn), np: a.some((n) => n.sign.np) }), desc: 'min es cóncava y creciente en cada argumento' },
  log_sum_exp: { curv: 'convex', mono: incr, sign: () => S_U, desc: 'log_sum_exp es convexa y creciente en cada argumento' },
  entr: { curv: 'concave', mono: () => 'none', sign: () => S_U, desc: 'entr(a) = -a log a es cóncava y sin monotonía global' },
  quad_over_lin: { curv: 'convex', mono: (i, s) => (i === 0 ? bySign(i, s) : 'decr'), sign: () => S_NN, desc: 'quad_over_lin(a, b) = a²/b es conjuntamente convexa; en a como un cuadrado y decreciente en b' },
  geo_mean: { curv: 'concave', mono: incr, sign: () => S_NN, desc: 'geo_mean es cóncava y creciente en cada argumento' },
};
const ALIASES: Record<string, string> = { maximum: 'max', minimum: 'min', norm1: 'norm', norm_inf: 'norm', norm2: 'norm', sum_of_squares: 'sum_squares' };

const MONO_ES: Record<Mono, string> = { incr: 'creciente', decr: 'decreciente', none: 'sin monotonía' };

function join(nodes: DNode[]): Curv {
  if (nodes.every((n) => isAff(n.curv))) return nodes.every((n) => n.curv === 'constant') ? 'constant' : 'affine';
  if (nodes.every((n) => n.curv === 'convex' || isAff(n.curv))) return 'convex';
  if (nodes.every((n) => n.curv === 'concave' || isAff(n.curv))) return 'concave';
  return 'unknown';
}

function constValue(a: Ast): number | null {
  switch (a.t) {
    case 'num':
      return a.v;
    case 'neg': {
      const v = constValue(a.a);
      return v === null ? null : -v;
    }
    case 'bin': {
      const x = constValue(a.a);
      const y = constValue(a.b);
      if (x === null || y === null) return null;
      return a.op === '+' ? x + y : a.op === '-' ? x - y : a.op === '*' ? x * y : a.op === '/' ? x / y : Math.pow(x, y);
    }
    default:
      return null;
  }
}

function analyze(a: Ast, nonneg: Record<string, boolean>): DNode {
  const text = show(a);
  const mk = (curv: Curv, sign: Sign, children: DNode[], rule?: string, why?: string): DNode => ({ text, curv, sign, children, rule, why });
  switch (a.t) {
    case 'num':
      return mk('constant', a.v === Infinity ? S_NN : signOf(a.v), [], undefined);
    case 'var':
      return mk('affine', nonneg[a.name] ? S_NN : S_U, [], nonneg[a.name] ? 'variable con restricción x ≥ 0' : 'variable de signo desconocido');
    case 'vec': {
      const ch = a.items.map((x) => analyze(x, nonneg));
      return mk(join(ch), S_U, ch, 'vector: cada componente se analiza por separado');
    }
    case 'neg': {
      const c = analyze(a.a, nonneg);
      return mk(flipCurv(c.curv), flipSign(c.sign), [c], 'el opuesto intercambia convexa y cóncava y cambia el signo');
    }
    case 'bin': {
      if (a.op === '+' || a.op === '-') {
        const l = analyze(a.a, nonneg);
        const r0 = analyze(a.b, nonneg);
        const rc = a.op === '-' ? flipCurv(r0.curv) : r0.curv;
        const rs = a.op === '-' ? flipSign(r0.sign) : r0.sign;
        const cs: Curv[] = [l.curv, rc];
        const sign: Sign = { nn: l.sign.nn && rs.nn, np: l.sign.np && rs.np };
        const rule = `${a.op === '+' ? 'suma' : 'resta'}: ${CURV_ES[l.curv]} ${a.op === '+' ? '+' : '−'} ${CURV_ES[r0.curv]}`;
        let curv: Curv;
        if (cs.every((c) => c === 'constant')) curv = 'constant';
        else if (cs.every(isAff)) curv = 'affine';
        else if (cs.every((c) => c === 'convex' || isAff(c))) curv = 'convex';
        else if (cs.every((c) => c === 'concave' || isAff(c))) curv = 'concave';
        else curv = 'unknown';
        const why =
          curv === 'unknown' && l.curv !== 'unknown' && r0.curv !== 'unknown'
            ? `se suma una expresión convexa con una cóncava (la resta de dos convexas cuenta como convexa más cóncava): su curvatura no está decidida por las reglas.`
            : undefined;
        return mk(curv, sign, [l, r0], rule, why);
      }
      if (a.op === '*' || a.op === '/') {
        const l = analyze(a.a, nonneg);
        const r0 = analyze(a.b, nonneg);
        if (a.op === '/') {
          if (r0.curv !== 'constant') return mk('unknown', S_U, [l, r0], 'cociente', 'dividir por una expresión que no es constante no es DCP: para 1/a con a > 0 existe el átomo inv_pos(a).');
          const sg = mulSign(l.sign, r0.sign);
          const c = r0.sign.nn && !r0.sign.np ? l.curv : r0.sign.np && !r0.sign.nn ? flipCurv(l.curv) : isAff(l.curv) ? l.curv : 'unknown';
          return mk(c, sg, [l, r0], 'cociente por una constante: conserva la curvatura si la constante es positiva');
        }
        const lc = l.curv === 'constant';
        const rc = r0.curv === 'constant';
        if (!lc && !rc) {
          return mk('unknown', S_U, [l, r0], 'producto', 'producto de dos expresiones que no son constantes: aunque el resultado fuera convexo, DCP exige que un factor sea constante.');
        }
        const k = lc ? l : r0;
        const o = lc ? r0 : l;
        const sg = mulSign(l.sign, r0.sign);
        const c: Curv = k.curv === 'constant' && o.curv === 'constant' ? 'constant' : k.sign.nn && !k.sign.np ? o.curv : k.sign.np && !k.sign.nn ? flipCurv(o.curv) : isAff(o.curv) ? o.curv : 'unknown';
        return mk(c, sg, [l, r0], 'producto por una constante: conserva la curvatura si la constante es positiva y la invierte si es negativa');
      }
      /* potencia */
      const base = analyze(a.a, nonneg);
      const p = constValue(a.b);
      if (p === null || !Number.isFinite(p)) return mk('unknown', S_U, [base], 'potencia', 'el exponente debe ser una constante numérica.');
      return power(text, base, p);
    }
    case 'call': {
      const name = ALIASES[a.name] ?? a.name;
      if (name === 'power') {
        const base = analyze(a.args[0] ?? { t: 'num', v: 0 }, nonneg);
        const p = a.args[1] ? constValue(a.args[1]) : null;
        if (p === null) return mk('unknown', S_U, [base], 'power', 'el segundo argumento de power debe ser una constante numérica.');
        return power(text, base, p);
      }
      const atom = ATOMS[name];
      if (!atom) throw new Error(`función desconocida: «${a.name}»`);
      let dataArgs = a.args;
      if (name === 'norm' && a.args.length > 2) throw new Error('norm admite un vector y, opcionalmente, el exponente');
      if (name === 'norm' || a.name === 'norm1' || a.name === 'norm_inf') dataArgs = a.args.slice(0, 1);
      if (dataArgs.length === 0) throw new Error(`${a.name} necesita al menos un argumento`);
      if (name === 'quad_over_lin' && dataArgs.length !== 2) throw new Error('quad_over_lin lleva dos argumentos: x y y');
      const shown = dataArgs.map((x) => analyze(x, nonneg));
      const flat: DNode[] = shown.flatMap((s) => (s.rule?.startsWith('vector') ? s.children : [s]));
      if (flat.every((f) => f.curv === 'constant')) return mk('constant', atom.sign(flat), shown, `${atom.desc}; todos los argumentos son constantes`);
      const badRef: { v: { i: number; need: string; mono: Mono } | null } = { v: null };
      flat.forEach((f, i) => {
        if (badRef.v || isAff(f.curv)) return;
        const mono = atom.mono(i, f.sign);
        const ok =
          f.curv !== 'unknown' &&
          ((atom.curv === 'convex' && ((mono === 'incr' && f.curv === 'convex') || (mono === 'decr' && f.curv === 'concave'))) ||
            (atom.curv === 'concave' && ((mono === 'incr' && f.curv === 'concave') || (mono === 'decr' && f.curv === 'convex'))));
        if (!ok) {
          const need = mono === 'none' ? 'afín' : (atom.curv === 'convex') === (mono === 'incr') ? 'convexo' : 'cóncavo';
          badRef.v = { i, need, mono };
        }
      });
      const unknownArg = flat.some((f) => f.curv === 'unknown');
      const b = badRef.v;
      if (!b) return mk(atom.curv, atom.sign(flat), shown, atom.desc);
      const f = flat[b.i];
      const why = unknownArg
        ? 'algún argumento ya incumple las reglas: el error viene de más abajo.'
        : `${a.name} es ${CURV_ES[atom.curv]} y ${MONO_ES[b.mono]} en este argumento, así que su argumento debe ser ${b.need}; pero ${f.text} es ${CURV_ES[f.curv]}.`;
      return mk('unknown', S_U, shown, atom.desc, unknownArg ? undefined : why);
    }
  }
}

function power(text: string, base: DNode, p: number): DNode {
  const mk = (curv: Curv, sign: Sign, rule: string, why?: string): DNode => ({ text, curv, sign, children: [base], rule, why });
  if (p === 0) return mk('constant', S_NN, 'a^0 = 1');
  if (p === 1) return mk(base.curv, base.sign, 'a^1 = a');
  if (base.curv === 'constant') return mk('constant', S_U, 'potencia de una constante');
  const even = Number.isInteger(p) && p % 2 === 0;
  let atomCurv: 'convex' | 'concave';
  let mono: Mono;
  let rule: string;
  if (p > 0 && p < 1) {
    atomCurv = 'concave';
    mono = 'incr';
    rule = `a^${p} con 0 < p < 1 es cóncava y creciente`;
  } else if (p > 1 && even) {
    atomCurv = 'convex';
    mono = base.sign.nn ? 'incr' : base.sign.np ? 'decr' : 'none';
    rule = `a^${p} con p par es convexa; creciente si a ≥ 0 y decreciente si a ≤ 0`;
  } else if (p > 1) {
    atomCurv = 'convex';
    mono = 'incr';
    rule = `a^${p} con p > 1 no par es convexa y creciente (impone a ≥ 0)`;
  } else {
    atomCurv = 'convex';
    mono = 'decr';
    rule = `a^${p} con p < 0 es convexa y decreciente (impone a > 0)`;
  }
  const sign = even || p < 1 || p > 1 ? S_NN : S_U;
  if (isAff(base.curv)) return mk(atomCurv, sign, rule);
  const ok = base.curv !== 'unknown' && ((atomCurv === 'convex' && ((mono === 'incr' && base.curv === 'convex') || (mono === 'decr' && base.curv === 'concave'))) || (atomCurv === 'concave' && ((mono === 'incr' && base.curv === 'concave') || (mono === 'decr' && base.curv === 'convex'))));
  if (ok) return mk(atomCurv, sign, rule);
  if (base.curv === 'unknown') return mk('unknown', S_U, rule);
  const need = mono === 'none' ? 'afín' : (atomCurv === 'convex') === (mono === 'incr') ? 'convexo' : 'cóncavo';
  return mk('unknown', S_U, rule, `la potencia es ${CURV_ES[atomCurv]} y ${MONO_ES[mono]} en su argumento, que debe ser ${need}; pero ${base.text} es ${CURV_ES[base.curv]}.`);
}

/* ------------------------------------------------------------------ */
/* Evaluación numérica                                                 */
/* ------------------------------------------------------------------ */

type Val = number | number[];
const flatNum = (v: Val[]): number[] => v.flatMap((x) => (Array.isArray(x) ? x : [x]));

function evalAst(a: Ast, env: Record<string, number>): Val {
  switch (a.t) {
    case 'num':
      return a.v;
    case 'var':
      return env[a.name];
    case 'vec':
      return a.items.map((x) => evalAst(x, env) as number);
    case 'neg':
      return -(evalAst(a.a, env) as number);
    case 'bin': {
      const x = evalAst(a.a, env) as number;
      const y = evalAst(a.b, env) as number;
      return a.op === '+' ? x + y : a.op === '-' ? x - y : a.op === '*' ? x * y : a.op === '/' ? x / y : Math.pow(x, y);
    }
    case 'call': {
      const name = ALIASES[a.name] ?? a.name;
      const args = a.args.map((x) => evalAst(x, env));
      const v = flatNum(args.slice(0, name === 'norm' ? 1 : args.length));
      switch (name) {
        case 'abs':
          return Math.abs(v[0]);
        case 'square':
          return v[0] * v[0];
        case 'sum_squares':
          return v.reduce((s, t) => s + t * t, 0);
        case 'sqrt':
          return v[0] < 0 ? NaN : Math.sqrt(v[0]);
        case 'exp':
          return Math.exp(v[0]);
        case 'log':
          return v[0] <= 0 ? NaN : Math.log(v[0]);
        case 'inv_pos':
          return v[0] <= 0 ? NaN : 1 / v[0];
        case 'pos':
          return Math.max(v[0], 0);
        case 'max':
          return Math.max(...v);
        case 'min':
          return Math.min(...v);
        case 'log_sum_exp':
          return Math.log(v.reduce((s, t) => s + Math.exp(t), 0));
        case 'entr':
          return v[0] < 0 ? NaN : v[0] === 0 ? 0 : -v[0] * Math.log(v[0]);
        case 'quad_over_lin':
          return v[1] <= 0 ? NaN : (v[0] * v[0]) / v[1];
        case 'geo_mean':
          return v.some((t) => t < 0) ? NaN : Math.pow(v.reduce((s, t) => s * t, 1), 1 / v.length);
        case 'power':
          return Math.pow(v[0], args[1] as number);
        case 'norm': {
          const p = a.name === 'norm1' ? 1 : a.name === 'norm_inf' ? Infinity : a.args[1] ? (args[1] as number) : 2;
          if (p === Infinity) return Math.max(...v.map(Math.abs));
          if (p === 1) return v.reduce((s, t) => s + Math.abs(t), 0);
          return Math.sqrt(v.reduce((s, t) => s + t * t, 0));
        }
        default:
          return NaN;
      }
    }
  }
}

function usedVars(a: Ast, acc = new Set<string>()): Set<string> {
  if (a.t === 'var') acc.add(a.name);
  else if (a.t === 'bin') {
    usedVars(a.a, acc);
    usedVars(a.b, acc);
  } else if (a.t === 'neg') usedVars(a.a, acc);
  else if (a.t === 'vec') a.items.forEach((x) => usedVars(x, acc));
  else if (a.t === 'call') a.args.forEach((x) => usedVars(x, acc));
  return acc;
}

type Numeric = { verdict: 'convex' | 'concave' | 'affine' | 'neither' | 'unsure'; used: number };

function numericTest(a: Ast, nonneg: Record<string, boolean>): Numeric {
  const g = rng(2024);
  const vars = [...usedVars(a)];
  const pt = () => Object.fromEntries(vars.map((v) => [v, nonneg[v] ? g.uniform() * 3 + 0.05 : (g.uniform() - 0.5) * 6]));
  let used = 0;
  let cvx = 0;
  let ccv = 0;
  for (let t = 0; t < 1500; t++) {
    const p = pt();
    const q = pt();
    const w = g.uniform();
    const m = Object.fromEntries(vars.map((v) => [v, w * p[v] + (1 - w) * q[v]]));
    const fp = evalAst(a, p) as number;
    const fq = evalAst(a, q) as number;
    const fm = evalAst(a, m) as number;
    if (!Number.isFinite(fp) || !Number.isFinite(fq) || !Number.isFinite(fm)) continue;
    used++;
    const chord = w * fp + (1 - w) * fq;
    const tol = 1e-9 * (1 + Math.abs(chord));
    if (fm > chord + tol) cvx++;
    if (fm < chord - tol) ccv++;
  }
  if (vars.length === 0) return { verdict: 'affine', used };
  if (used < 30) return { verdict: 'unsure', used };
  if (cvx === 0 && ccv === 0) return { verdict: 'affine', used };
  if (cvx === 0) return { verdict: 'convex', used };
  if (ccv === 0) return { verdict: 'concave', used };
  return { verdict: 'neither', used };
}

/* ------------------------------------------------------------------ */
/* Ejemplos y arreglos                                                 */
/* ------------------------------------------------------------------ */

const EXAMPLES: { expr: string; nn?: string }[] = [
  { expr: 'sqrt(1 + x^2)' },
  { expr: 'norm([1, x])' },
  { expr: 'norm([x, y])^2' },
  { expr: 'x^2 / y', nn: 'y' },
  { expr: 'quad_over_lin(x, y)', nn: 'y' },
  { expr: 'x * y' },
  { expr: 'sqrt(x * y)', nn: 'xy' },
  { expr: 'geo_mean(x, y)', nn: 'xy' },
  { expr: 'exp(x) + log(y)', nn: 'y' },
  { expr: 'log(exp(x))' },
  { expr: 'log_sum_exp([x, y, 2 * z])' },
  { expr: 'max(x, y) + 2 * abs(x - 1)' },
  { expr: 'square(sqrt(x))', nn: 'x' },
  { expr: '1 / x', nn: 'x' },
  { expr: 'inv_pos(x) + x', nn: 'x' },
  { expr: '-sqrt(x) + x', nn: 'x' },
];

const FIXES: Record<string, string> = {
  'sqrt(1+x^2)': 'Escribe la raíz como una norma: sqrt(1 + x²) = ‖(1, x)‖₂, es decir, norm([1, x]). El átomo norm es convexo con argumentos afines.',
  'sqrt(1+square(x))': 'Escribe la raíz como una norma: norm([1, x]).',
  'sqrt(x^2+1)': 'Escribe la raíz como una norma: norm([x, 1]).',
  'x^2/y': 'Usa el átomo quad_over_lin(x, y), que es conjuntamente convexo en x y en y con y > 0.',
  '1/x': 'Usa inv_pos(x), convexa y decreciente en x > 0.',
  'x*y': 'No hay reescritura convexa: x·y es indefinida. Si uno de los dos factores fuera una constante (un Parameter) sí sería afín.',
  'sqrt(x*y)': 'Usa el átomo geo_mean(x, y) = √(xy), cóncavo y creciente.',
  'log(exp(x))': 'Simplifica antes de modelar: log(exp(x)) = x, que es afín. DCP solo mira la estructura, no el álgebra.',
  'square(sqrt(x))': 'Simplifica antes de modelar: (√x)² = x para x ≥ 0.',
};
const normKey = (s: string) => s.replace(/\s+/g, '').replace(/\*\*/g, '^');

/* ------------------------------------------------------------------ */
/* Interfaz                                                            */
/* ------------------------------------------------------------------ */

const CURV_COLOR: Record<Curv, string> = {
  constant: 'var(--ink-3)',
  affine: 'var(--viz-1)',
  convex: 'var(--viz-3)',
  concave: 'var(--viz-2)',
  unknown: 'var(--viz-8)',
};

function Chip({ color, children }: { color: string; children: string }) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.35rem',
        padding: '0.05rem 0.55rem',
        borderRadius: 999,
        border: `1.5px solid ${color}`,
        fontSize: '0.72rem',
        fontWeight: 600,
        color: 'var(--ink)',
        background: 'var(--surface)',
        whiteSpace: 'nowrap',
      }}
    >
      <span style={{ width: 8, height: 8, borderRadius: 4, background: color, flex: 'none' }} aria-hidden="true" />
      {children}
    </span>
  );
}

function Row({ n, depth }: { n: DNode; depth: number }) {
  const bad = !!n.why;
  const rowStyle: CSSProperties = {
    marginLeft: depth * 16,
    padding: '0.3rem 0.5rem',
    borderLeft: `3px solid ${bad ? 'var(--viz-8)' : n.curv === 'unknown' ? 'var(--line-strong)' : 'var(--line)'}`,
    background: bad ? 'var(--surface-2)' : 'transparent',
    borderRadius: '0 6px 6px 0',
  };
  return (
    <>
      <div style={rowStyle}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.3rem 0.6rem' }}>
          <code style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem', color: 'var(--ink)', overflowWrap: 'anywhere', minWidth: 0 }}>{n.text}</code>
          <span style={{ display: 'inline-flex', gap: '0.35rem', flexWrap: 'wrap' }}>
            <Chip color={CURV_COLOR[n.curv]}>{CURV_ES[n.curv]}</Chip>
            <Chip color="var(--ink-3)">{signText(n.sign)}</Chip>
          </span>
        </div>
        {n.rule && <div style={{ fontSize: '0.74rem', color: 'var(--ink-3)', marginTop: 2 }}>{n.rule}</div>}
        {n.why && <div style={{ fontSize: '0.78rem', color: 'var(--danger-ink)', marginTop: 3, fontWeight: 600 }}>No cumple la regla: {n.why}</div>}
      </div>
      {n.children.map((c, i) => (
        <Row key={i} n={c} depth={depth + 1} />
      ))}
    </>
  );
}

const count = (n: DNode): number => 1 + n.children.reduce((s, c) => s + count(c), 0);

export default function DcpChecker() {
  const [expr, setExpr] = useState('sqrt(1 + x^2)');
  const [nonneg, setNonneg] = useState<Record<string, boolean>>({ x: false, y: false, z: false });
  const [ex, setEx] = useState('sqrt(1 + x^2)');

  const result = useMemo(() => {
    try {
      const ast = parse(expr);
      const tree = analyze(ast, nonneg);
      return { ok: true as const, ast, tree, numeric: numericTest(ast, nonneg) };
    } catch (e) {
      return { ok: false as const, msg: (e as Error).message };
    }
  }, [expr, nonneg]);

  const pick = (e: string) => {
    setEx(e);
    setExpr(e);
    const item = EXAMPLES.find((q) => q.expr === e);
    setNonneg({ x: !!item?.nn?.includes('x'), y: !!item?.nn?.includes('y'), z: false });
  };

  const verdictDcp = result.ok ? (result.tree.curv === 'unknown' ? 'rechazada' : CURV_ES[result.tree.curv]) : '-';
  const NUM_ES = { convex: 'convexa', concave: 'cóncava', affine: 'afín', neither: 'ni convexa ni cóncava', unsure: 'sin datos suficientes' } as const;
  const fix = result.ok ? FIXES[normKey(expr)] : undefined;

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        pick('sqrt(1 + x^2)');
      }}
      hint="Edita la expresión o elige un ejemplo. Variables: x, y, z. Átomos: abs, square, sqrt, exp, log, norm, sum_squares, quad_over_lin, inv_pos, max, min, log_sum_exp, geo_mean, entr."
      controls={
        <>
          <Select label="Ejemplos" value={ex} options={EXAMPLES.map((e) => ({ value: e.expr, label: e.expr }))} onChange={pick} />
          <ControlGroup title="Variables no negativas">
            {VARS.map((v) => (
              <Toggle key={v} label={`$${v} \\ge 0$`} checked={nonneg[v]} onChange={(c) => setNonneg((p) => ({ ...p, [v]: c }))} />
            ))}
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label="Veredicto DCP" value={verdictDcp} emphasis />
          <Readout label="Signo inferido" value={result.ok ? signText(result.tree.sign) : '-'} />
          <Readout label="Muestreo numérico" value={result.ok ? NUM_ES[result.numeric.verdict] : '-'} />
          <Readout label="Nodos del árbol" value={result.ok ? String(count(result.tree)) : '-'} />
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--ink-2)', marginBottom: 4 }} htmlFor="dcp-expr">
          Expresión
        </label>
        <input
          id="dcp-expr"
          value={expr}
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => {
            setExpr(e.target.value);
          }}
          style={{
            width: '100%',
            boxSizing: 'border-box',
            padding: '0.5rem 0.75rem',
            borderRadius: 8,
            borderWidth: 1.5,
            borderStyle: 'solid',
            borderColor: result.ok ? 'var(--line-strong)' : 'var(--viz-8)',
            background: 'var(--surface)',
            color: 'var(--ink)',
            fontFamily: 'var(--font-mono)',
            fontSize: '0.95rem',
          }}
        />
        {!result.ok && <div style={{ color: 'var(--danger-ink)', fontSize: '0.82rem', marginTop: 6 }}>No se puede leer la expresión: {result.msg}.</div>}
        {result.ok && (
          <>
            <div style={{ marginTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Row n={result.tree} depth={0} />
            </div>
            <div style={{ marginTop: '0.6rem' }}>
              <Legend
                items={[
                  { label: 'constante', color: 'var(--ink-3)', kind: 'dot' },
                  { label: 'afín', color: 'var(--viz-1)', kind: 'dot' },
                  { label: 'convexa', color: 'var(--viz-3)', kind: 'dot' },
                  { label: 'cóncava', color: 'var(--viz-2)', kind: 'dot' },
                  { label: 'sin curvatura DCP', color: 'var(--viz-8)', kind: 'dot' },
                ]}
              />
            </div>
            {result.tree.curv === 'unknown' && result.numeric.verdict !== 'neither' && result.numeric.verdict !== 'unsure' && (
              <Callout tone="warn">
                <RichText text={`DCP la rechaza, pero el muestreo la encuentra **${NUM_ES[result.numeric.verdict]}** en ${result.numeric.used} pares de puntos: DCP es un conjunto de reglas suficientes, no una prueba de convexidad.`} />
              </Callout>
            )}
            {result.tree.curv === 'unknown' && result.numeric.verdict === 'neither' && (
              <Callout tone="info">
                <RichText text="DCP la rechaza y el muestreo confirma que no es ni convexa ni cóncava: aquí no hay reescritura posible, el problema no es convexo." />
              </Callout>
            )}
            {result.tree.curv !== 'unknown' && (
              <Callout tone="good">
                <RichText text={`Cumple DCP: es **${CURV_ES[result.tree.curv]}** por construcción y CVXPY la puede canonicalizar.`} />
              </Callout>
            )}
            {fix && (
              <Callout tone="info">
                <RichText text={`**Cómo arreglarla.** ${fix}`} />
              </Callout>
            )}
          </>
        )}
      </div>
    </Widget>
  );
}
