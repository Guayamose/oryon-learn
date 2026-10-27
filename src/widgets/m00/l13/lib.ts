import { useEffect, useRef, useState } from 'react';

/* Utilidades compartidas por los interactivos de m00-l13 (autograd). */

/** coordenada de píxel redondeada a centésimas (evita discrepancias de hidratación) */
export const r2 = (x: number) => Math.round(x * 100) / 100;

/** número con signo menos tipográfico, sin «−0» y sin ceros finales */
export function num(x: number, digits = 2): string {
  if (Number.isNaN(x)) return 'nan';
  if (!Number.isFinite(x)) return x > 0 ? 'inf' : '−inf';
  const r = Number(x.toFixed(digits));
  const v = Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r;
  return v
    .toFixed(digits)
    .replace(/(\.\d*?)0+$/, '$1')
    .replace(/\.$/, '')
    .replace('-', '−');
}

/** tensor de una o tres componentes al estilo de PyTorch, pero compacto: 2, [1, −5, 5] */
export function vec(v: number[], digits = 2): string {
  return v.length === 1 ? num(v[0], digits) : `[${v.map((t) => num(t, digits)).join(', ')}]`;
}

export function useNarrow(query = '(max-width: 560px)'): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia(query);
    const f = () => setNarrow(mq.matches);
    f();
    mq.addEventListener?.('change', f);
    return () => mq.removeEventListener?.('change', f);
  }, [query]);
  return narrow;
}

/** ancho en píxeles de un contenedor, actualizado con ResizeObserver */
export function useElementWidth<T extends HTMLElement = HTMLDivElement>(initial = 600) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(initial);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(Math.round(el.getBoundingClientRect().width) || initial);
    const ro = new ResizeObserver((e) => {
      const w = Math.round(e[0].contentRect.width);
      if (w > 0) setWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [initial]);
  return [ref, width] as const;
}

/* ------------------------------------------------------------------ */
/* Mini autograd para el constructor de grafos                         */
/* ------------------------------------------------------------------ */

/** Tensores de forma () o (3,): un array de 1 o 3 componentes. */
export type T = number[];

export type OpKind =
  | 'add'
  | 'sub'
  | 'rsub'
  | 'mul'
  | 'div'
  | 'reciprocal'
  | 'neg'
  | 'pow'
  | 'relu'
  | 'exp'
  | 'log'
  | 'tanh'
  | 'sigmoid'
  | 'sin'
  | 'cos'
  | 'sqrt'
  | 'abs'
  | 'sum'
  | 'mean'
  | 'detach';

/** Nombre de la clase grad_fn que crea PyTorch 2.x para cada operación (comprobado con torch 2.11). */
export const GRAD_FN: Record<OpKind, string> = {
  add: 'AddBackward0',
  sub: 'SubBackward0',
  rsub: 'RsubBackward1',
  mul: 'MulBackward0',
  div: 'DivBackward0',
  reciprocal: 'ReciprocalBackward0',
  neg: 'NegBackward0',
  pow: 'PowBackward0',
  relu: 'ReluBackward0',
  exp: 'ExpBackward0',
  log: 'LogBackward0',
  tanh: 'TanhBackward0',
  sigmoid: 'SigmoidBackward0',
  sin: 'SinBackward0',
  cos: 'CosBackward0',
  sqrt: 'SqrtBackward0',
  abs: 'AbsBackward0',
  sum: 'SumBackward0',
  mean: 'MeanBackward0',
  detach: '',
};

export type Ast =
  | { k: 'var'; name: string }
  | { k: 'num'; value: number }
  | { k: 'op'; op: OpKind; args: Ast[]; exponent?: number };

export class ParseError extends Error {}

const UNARY_METHODS: Record<string, OpKind> = {
  relu: 'relu',
  exp: 'exp',
  log: 'log',
  tanh: 'tanh',
  sigmoid: 'sigmoid',
  sin: 'sin',
  cos: 'cos',
  sqrt: 'sqrt',
  abs: 'abs',
  sum: 'sum',
  mean: 'mean',
  detach: 'detach',
  neg: 'neg',
  reciprocal: 'reciprocal',
};

type Tok = { t: 'num' | 'name' | 'op'; v: string; pos: number };

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] ?? ''))) {
      const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(src.slice(i));
      if (!m) throw new ParseError(`número mal formado en la posición ${i + 1}`);
      out.push({ t: 'num', v: m[0], pos: i });
      i += m[0].length;
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      const m = /^[A-Za-z_][A-Za-z_0-9]*/.exec(src.slice(i))!;
      out.push({ t: 'name', v: m[0], pos: i });
      i += m[0].length;
      continue;
    }
    if (src.startsWith('**', i)) {
      out.push({ t: 'op', v: '**', pos: i });
      i += 2;
      continue;
    }
    if ('+-*/().,'.includes(c)) {
      out.push({ t: 'op', v: c, pos: i });
      i++;
      continue;
    }
    throw new ParseError(`carácter no admitido «${c}» en la posición ${i + 1}`);
  }
  return out;
}

/**
 * Analiza una expresión de PyTorch pequeña: + − * / **, paréntesis, métodos (.relu(), .sum(), .pow(2), .square(),
 * .detach()...) y funciones (torch.exp(...), torch.tanh(...)...). Las variables son las de `vars`.
 */
export function parseExpr(src: string, vars: string[]): Ast {
  const toks = tokenize(src);
  let p = 0;
  const peek = () => toks[p];
  const isOp = (v: string) => peek()?.t === 'op' && peek()!.v === v;
  const expect = (v: string) => {
    if (!isOp(v)) throw new ParseError(`se esperaba «${v}»${peek() ? ` en la posición ${peek()!.pos + 1}` : ' al final'}`);
    p++;
  };
  const numConst = (a: Ast): number | null => (a.k === 'num' ? a.value : a.k === 'op' && a.op === 'neg' && a.args[0].k === 'num' ? -a.args[0].value : null);

  const binary = (op: '+' | '-' | '*' | '/', a: Ast, b: Ast): Ast => {
    if (a.k === 'num' && b.k === 'num') {
      const v = op === '+' ? a.value + b.value : op === '-' ? a.value - b.value : op === '*' ? a.value * b.value : a.value / b.value;
      return { k: 'num', value: v };
    }
    if (op === '+') return { k: 'op', op: 'add', args: [a, b] };
    if (op === '*') return { k: 'op', op: 'mul', args: [a, b] };
    if (op === '-') return a.k === 'num' ? { k: 'op', op: 'rsub', args: [b, a] } : { k: 'op', op: 'sub', args: [a, b] };
    // número / tensor: PyTorch lo ejecuta como reciprocal() seguido de mul
    if (a.k === 'num') return { k: 'op', op: 'mul', args: [{ k: 'op', op: 'reciprocal', args: [b] }, a] };
    return { k: 'op', op: 'div', args: [a, b] };
  };

  const callOp = (name: string, args: Ast[], recv: Ast | null): Ast => {
    const all = recv ? [recv, ...args] : args;
    if (name === 'pow') {
      if (all.length !== 2) throw new ParseError('pow necesita un exponente: .pow(2)');
      const e = numConst(all[1]);
      if (e === null) throw new ParseError('el exponente de pow debe ser un número');
      return { k: 'op', op: 'pow', args: [all[0]], exponent: e };
    }
    if (name === 'square') {
      if (all.length !== 1) throw new ParseError('square no lleva argumentos');
      return { k: 'op', op: 'pow', args: [all[0]], exponent: 2 };
    }
    const op = UNARY_METHODS[name];
    if (!op) throw new ParseError(`función no admitida: ${name}. Prueba relu, exp, log, tanh, sigmoid, sin, cos, sqrt, abs, sum, mean, pow, square o detach`);
    if (all.length !== 1) throw new ParseError(`${name} recibe un solo tensor`);
    if (all[0].k === 'num') throw new ParseError(`${name} se aplica a un tensor, no a un número`);
    return { k: 'op', op, args: [all[0]] };
  };

  const argList = (): Ast[] => {
    expect('(');
    const args: Ast[] = [];
    if (!isOp(')')) {
      args.push(expr());
      while (isOp(',')) {
        p++;
        args.push(expr());
      }
    }
    expect(')');
    return args;
  };

  const primary = (): Ast => {
    const t = peek();
    if (!t) throw new ParseError('la expresión termina antes de tiempo');
    if (t.t === 'num') {
      p++;
      return { k: 'num', value: Number(t.v) };
    }
    if (t.t === 'op' && t.v === '(') {
      p++;
      const e = expr();
      expect(')');
      return e;
    }
    if (t.t === 'name') {
      p++;
      if (t.v === 'torch') {
        expect('.');
        const f = peek();
        if (!f || f.t !== 'name') throw new ParseError('falta el nombre de la función tras «torch.»');
        p++;
        return callOp(f.v, argList(), null);
      }
      if (isOp('(')) return callOp(t.v, argList(), null);
      if (!vars.includes(t.v)) throw new ParseError(`variable desconocida «${t.v}»: usa ${vars.join(', ')}`);
      return { k: 'var', name: t.v };
    }
    throw new ParseError(`símbolo inesperado «${t.v}» en la posición ${t.pos + 1}`);
  };

  const postfix = (): Ast => {
    let a = primary();
    while (isOp('.')) {
      p++;
      const m = peek();
      if (!m || m.t !== 'name') throw new ParseError('falta el nombre del método tras el punto');
      p++;
      a = callOp(m.v, argList(), a);
    }
    return a;
  };

  const power = (): Ast => {
    const base = postfix();
    if (isOp('**')) {
      p++;
      const e = unary();
      const k = numConst(e);
      if (k === null) throw new ParseError('el exponente de ** debe ser un número');
      if (base.k === 'num') return { k: 'num', value: base.value ** k };
      return { k: 'op', op: 'pow', args: [base], exponent: k };
    }
    return base;
  };

  const unary = (): Ast => {
    if (isOp('-')) {
      p++;
      const a = unary();
      return a.k === 'num' ? { k: 'num', value: -a.value } : { k: 'op', op: 'neg', args: [a] };
    }
    if (isOp('+')) {
      p++;
      return unary();
    }
    return power();
  };

  const term = (): Ast => {
    let a = unary();
    while (isOp('*') || isOp('/')) {
      const op = peek()!.v as '*' | '/';
      p++;
      a = binary(op, a, unary());
    }
    return a;
  };

  function expr(): Ast {
    let a = term();
    while (isOp('+') || isOp('-')) {
      const op = peek()!.v as '+' | '-';
      p++;
      a = binary(op, a, term());
    }
    return a;
  }

  if (!toks.length) throw new ParseError('escribe una expresión');
  const out = expr();
  if (p < toks.length) throw new ParseError(`sobra «${toks[p].v}» en la posición ${toks[p].pos + 1}`);
  if (out.k === 'num') throw new ParseError('la expresión no usa ningún tensor');
  return out;
}

/** texto de una expresión, con paréntesis solo donde hacen falta */
export function astToSrc(a: Ast, parentPrec = 0): string {
  const prec: Partial<Record<OpKind, number>> = { add: 1, sub: 1, rsub: 1, mul: 2, div: 2, neg: 3, pow: 4 };
  const wrap = (s: string, pr: number) => (pr < parentPrec ? `(${s})` : s);
  if (a.k === 'num') return num(a.value, 4).replace('−', '-');
  if (a.k === 'var') return a.name;
  const [x, y] = a.args;
  switch (a.op) {
    case 'add':
      return wrap(`${astToSrc(x, 1)} + ${astToSrc(y, 2)}`, 1);
    case 'sub':
      return wrap(`${astToSrc(x, 1)} - ${astToSrc(y, 2)}`, 1);
    case 'rsub':
      return wrap(`${astToSrc(y, 1)} - ${astToSrc(x, 2)}`, 1);
    case 'mul':
      if (x.k === 'op' && x.op === 'reciprocal') return wrap(`${astToSrc(y, 2)} / ${astToSrc(x.args[0], 3)}`, 2);
      return wrap(`${astToSrc(x, 2)} * ${astToSrc(y, 3)}`, 2);
    case 'div':
      return wrap(`${astToSrc(x, 2)} / ${astToSrc(y, 3)}`, 2);
    case 'neg':
      return wrap(`-${astToSrc(x, 3)}`, 3);
    case 'pow':
      return wrap(`${astToSrc(x, 5)} ** ${a.exponent}`, 4);
    default:
      return `${astToSrc(x, 9)}.${a.op}()`;
  }
}

/* ---------- evaluación: tensores, grafo y motor de backward ---------- */

export interface Leaf {
  name: string;
  value: T;
  requiresGrad: boolean;
}

export interface SavedTensor {
  name: string; // _saved_self, _saved_result...
  value: string; // texto
  isTensor: boolean; // los tamaños y escalares de Python no ocupan memoria de activaciones
  /** es un SavedVariable de PyTorch (un tensor, o un número de Python envuelto en tensor): backward lo libera */
  freeable: boolean;
}

/** Un tensor producido por una operación (o una hoja). */
export interface TNode {
  id: number;
  kind: 'leaf' | 'op' | 'const';
  op?: OpKind;
  exponent?: number;
  label: string; // texto de la subexpresión
  value: T;
  requiresGrad: boolean;
  inputs: number[]; // ids de los tensores de entrada (solo tensores, sin números de Python)
  /** ranuras de next_functions: id del tensor de entrada o null para un número de Python */
  slots: (number | null)[];
  constArg?: number; // número de Python que participa (2 * w)
  /** orden de ejecución en el forward (solo op) */
  order: number;
  /** número de secuencia del grad_fn (solo si requiresGrad y op) */
  seq: number;
  saved: SavedTensor[];
  leafName?: string;
}

export interface Built {
  nodes: TNode[];
  root: number;
  /** ids de nodos op por orden de ejecución */
  forwardOrder: number[];
}

const bc = (a: T, b: T) => (a.length >= b.length ? a.length : b.length);
const at = (a: T, i: number) => (a.length === 1 ? a[0] : a[i]);
const map2 = (a: T, b: T, f: (x: number, y: number) => number): T => Array.from({ length: bc(a, b) }, (_, i) => f(at(a, i), at(b, i)));
const map1 = (a: T, f: (x: number) => number): T => a.map(f);
/** reduce un gradiente a la forma de su entrada (sum_to_size) */
const reduceTo = (g: T, n: number): T => (n === 1 && g.length > 1 ? [g.reduce((s, x) => s + x, 0)] : g);

export function buildGraph(ast: Ast, leaves: Leaf[]): Built {
  const nodes: TNode[] = [];
  const leafIds = new Map<string, number>();
  for (const l of leaves) {
    leafIds.set(l.name, nodes.length);
    nodes.push({ id: nodes.length, kind: 'leaf', label: l.name, value: l.value.slice(), requiresGrad: l.requiresGrad, inputs: [], slots: [], order: -1, seq: -1, saved: [], leafName: l.name });
  }
  let order = 0;
  let seq = 0;
  const forwardOrder: number[] = [];

  const ev = (a: Ast): { id: number } | { c: number } => {
    if (a.k === 'num') return { c: a.value };
    if (a.k === 'var') return { id: leafIds.get(a.name)! };
    const args = a.args.map(ev);
    const tIds = args.filter((x): x is { id: number } => 'id' in x).map((x) => x.id);
    const cArg = args.find((x): x is { c: number } => 'c' in x)?.c;
    const vals = args.map((x) => ('id' in x ? nodes[x.id].value : [x.c]));
    const rg = a.op !== 'detach' && tIds.some((i) => nodes[i].requiresGrad);
    const v0 = vals[0];
    let value: T;
    switch (a.op) {
      case 'add':
        value = map2(v0, vals[1], (x, y) => x + y);
        break;
      case 'sub':
        value = map2(v0, vals[1], (x, y) => x - y);
        break;
      case 'rsub':
        value = map2(v0, vals[1], (x, y) => y - x);
        break;
      case 'mul':
        value = map2(v0, vals[1], (x, y) => x * y);
        break;
      case 'div':
        value = map2(v0, vals[1], (x, y) => x / y);
        break;
      case 'reciprocal':
        value = map1(v0, (x) => 1 / x);
        break;
      case 'neg':
        value = map1(v0, (x) => -x);
        break;
      case 'pow':
        value = map1(v0, (x) => x ** a.exponent!);
        break;
      case 'relu':
        value = map1(v0, (x) => Math.max(0, x));
        break;
      case 'exp':
        value = map1(v0, Math.exp);
        break;
      case 'log':
        value = map1(v0, Math.log);
        break;
      case 'tanh':
        value = map1(v0, Math.tanh);
        break;
      case 'sigmoid':
        value = map1(v0, (x) => 1 / (1 + Math.exp(-x)));
        break;
      case 'sin':
        value = map1(v0, Math.sin);
        break;
      case 'cos':
        value = map1(v0, Math.cos);
        break;
      case 'sqrt':
        value = map1(v0, Math.sqrt);
        break;
      case 'abs':
        value = map1(v0, Math.abs);
        break;
      case 'sum':
        value = [v0.reduce((s, x) => s + x, 0)];
        break;
      case 'mean':
        value = [v0.reduce((s, x) => s + x, 0) / v0.length];
        break;
      case 'detach':
        value = v0.slice();
        break;
    }
    // qué guarda cada nodo para el backward (lo que lista dir(grad_fn) y está poblado)
    const saved: SavedTensor[] = [];
    if (rg) {
      const argRg = args.map((x) => ('id' in x ? nodes[x.id].requiresGrad : false));
      const txt = (k: number) => vec(vals[k]);
      const res = vec(value);
      switch (a.op) {
        case 'mul':
          if (cArg !== undefined) {
            // 2 * w se ejecuta como w.__rmul__(2) = mul(w, 2): el número es «other»
            saved.push({ name: '_saved_other', value: num(cArg, 4), isTensor: false, freeable: true });
            break;
          }
          if (argRg[0]) saved.push({ name: '_saved_other', value: txt(1), isTensor: true, freeable: true });
          if (argRg[1]) saved.push({ name: '_saved_self', value: txt(0), isTensor: true, freeable: true });
          break;
        case 'div':
          saved.push({ name: '_saved_other', value: txt(1), isTensor: 'id' in args[1], freeable: true });
          if (argRg[1]) saved.push({ name: '_saved_self', value: txt(0), isTensor: 'id' in args[0], freeable: true });
          break;
        case 'pow':
          saved.push({ name: '_saved_self', value: txt(0), isTensor: true, freeable: true }, { name: '_saved_exponent', value: String(a.exponent), isTensor: false, freeable: false });
          break;
        case 'exp':
        case 'tanh':
        case 'sigmoid':
        case 'relu':
        case 'sqrt':
        case 'reciprocal':
          saved.push({ name: '_saved_result', value: res, isTensor: true, freeable: true });
          break;
        case 'log':
        case 'sin':
        case 'cos':
        case 'abs':
          saved.push({ name: '_saved_self', value: txt(0), isTensor: true, freeable: true });
          break;
        case 'sum':
          saved.push({ name: '_saved_self_sym_sizes', value: v0.length === 1 ? '()' : `(${v0.length},)`, isTensor: false, freeable: false });
          break;
        case 'mean':
          saved.push({ name: '_saved_self_sym_sizes', value: v0.length === 1 ? '()' : `(${v0.length},)`, isTensor: false, freeable: false }, { name: '_saved_self_sym_numel', value: String(v0.length), isTensor: false, freeable: false });
          break;
        case 'add':
        case 'sub':
        case 'rsub':
          saved.push({ name: '_saved_alpha', value: '1', isTensor: false, freeable: false });
          break;
        default:
          break;
      }
    }
    // ranuras de next_functions en el orden de PyTorch: el tensor primero si hay un número de Python
    const binaryOp = a.op === 'add' || a.op === 'sub' || a.op === 'mul' || a.op === 'div';
    const slots: (number | null)[] = binaryOp ? (tIds.length === 2 ? [tIds[0], tIds[1]] : [tIds[0], null]) : [tIds[0]];
    const node: TNode = {
      id: nodes.length,
      kind: 'op',
      op: a.op,
      exponent: a.exponent,
      label: astToSrc(a),
      value,
      requiresGrad: rg,
      inputs: tIds,
      slots,
      constArg: cArg,
      order: order++,
      seq: rg ? seq++ : -1,
      saved,
    };
    nodes.push(node);
    forwardOrder.push(node.id);
    return { id: node.id };
  };

  const r = ev(ast);
  if (!('id' in r)) throw new ParseError('la expresión no usa ningún tensor');
  return { nodes, root: r.id, forwardOrder };
}

/** gradientes locales: dado el gradiente g de la salida, el de cada entrada tensorial (en el orden de inputs) */
export function localVjp(n: TNode, nodes: TNode[], g: T): T[] {
  const ins = n.inputs.map((i) => nodes[i].value);
  const c = n.constArg;
  const r = n.value;
  const x = ins[0];
  const red = (gg: T, k: number) => reduceTo(gg, ins[k].length);
  switch (n.op) {
    case 'add':
      return ins.map((_, k) => red(g, k));
    case 'sub':
      return ins.length === 2 ? [red(g, 0), red(map1(g, (t) => -t), 1)] : [red(g, 0)];
    case 'rsub':
      return [red(map1(g, (t) => -t), 0)];
    case 'mul': {
      if (ins.length === 1) return [red(map2(g, [c!], (a, b) => a * b), 0)];
      return [red(map2(g, ins[1], (a, b) => a * b), 0), red(map2(g, ins[0], (a, b) => a * b), 1)];
    }
    case 'div': {
      if (ins.length === 1) return [red(map2(g, [c!], (a, b) => a / b), 0)];
      const gx = map2(g, ins[1], (a, b) => a / b);
      const gy = map2(map2(g, ins[0], (a, b) => -a * b), ins[1], (a, b) => a / (b * b));
      return [red(gx, 0), red(gy, 1)];
    }
    case 'reciprocal':
      return [red(map2(g, r, (a, b) => -a * b * b), 0)];
    case 'neg':
      return [red(map1(g, (t) => -t), 0)];
    case 'pow': {
      const k = n.exponent!;
      return [red(map2(g, x, (a, b) => a * k * b ** (k - 1)), 0)];
    }
    case 'relu':
      return [red(map2(g, r, (a, b) => (b > 0 ? a : 0)), 0)];
    case 'exp':
      return [red(map2(g, r, (a, b) => a * b), 0)];
    case 'log':
      return [red(map2(g, x, (a, b) => a / b), 0)];
    case 'tanh':
      return [red(map2(g, r, (a, b) => a * (1 - b * b)), 0)];
    case 'sigmoid':
      return [red(map2(g, r, (a, b) => a * b * (1 - b)), 0)];
    case 'sin':
      return [red(map2(g, x, (a, b) => a * Math.cos(b)), 0)];
    case 'cos':
      return [red(map2(g, x, (a, b) => -a * Math.sin(b)), 0)];
    case 'sqrt':
      return [red(map2(g, r, (a, b) => a / (2 * b)), 0)];
    case 'abs':
      return [red(map2(g, x, (a, b) => a * Math.sign(b)), 0)];
    case 'sum':
      return [x.map(() => g[0])];
    case 'mean':
      return [x.map(() => g[0] / x.length)];
    default:
      return [g];
  }
}

/** Un paso del motor: un nodo del grafo de backward que se ejecuta. */
export interface BackwardEvent {
  node: number; // id del tensor cuyo grad_fn se ejecuta (o la hoja, si es AccumulateGrad)
  accumulate: boolean;
  gradIn: T;
  /** gradiente enviado por cada arista: al tensor de entrada `to` */
  out: { to: number; grad: T }[];
}

export type BackwardResult = { ok: true; events: BackwardEvent[]; grads: Map<number, T> } | { ok: false; error: string };

/**
 * Simula el motor de autograd: arranca con gradiente 1 en la raíz, cuenta dependencias y ejecuta en cada momento el
 * nodo listo con mayor número de secuencia (AccumulateGrad tiene prioridad máxima), como el ReadyQueue de PyTorch.
 */
export function runBackward(b: Built): BackwardResult {
  const { nodes, root } = b;
  const R = nodes[root];
  if (!R.requiresGrad) return { ok: false, error: 'RuntimeError: element 0 of tensors does not require grad and does not have a grad_fn' };
  if (R.value.length !== 1) return { ok: false, error: 'RuntimeError: grad can be implicitly created only for scalar outputs' };
  // aristas del grafo de backward: de un nodo con grad a sus entradas que requieren grad
  const edges = (id: number) => (nodes[id].kind === 'op' ? nodes[id].inputs.filter((i) => nodes[i].requiresGrad) : []);
  const reach = new Set<number>();
  const stack = [root];
  while (stack.length) {
    const id = stack.pop()!;
    if (reach.has(id)) continue;
    reach.add(id);
    for (const j of edges(id)) stack.push(j);
  }
  const deps = new Map<number, number>();
  for (const id of reach) for (const j of edges(id)) deps.set(j, (deps.get(j) ?? 0) + 1);
  const buf = new Map<number, T>();
  buf.set(root, [1]);
  const ready: number[] = [root];
  const events: BackwardEvent[] = [];
  const grads = new Map<number, T>();
  const prio = (id: number) => (nodes[id].kind === 'leaf' ? Infinity : nodes[id].seq);
  while (ready.length) {
    ready.sort((p, q) => prio(q) - prio(p));
    const id = ready.shift()!;
    const n = nodes[id];
    const g = buf.get(id)!;
    if (n.kind === 'leaf') {
      events.push({ node: id, accumulate: true, gradIn: g, out: [] });
      grads.set(id, g);
      continue;
    }
    const local = localVjp(n, nodes, g);
    const out: { to: number; grad: T }[] = [];
    n.inputs.forEach((j, k) => {
      if (!nodes[j].requiresGrad) return;
      out.push({ to: j, grad: local[k] });
      const prev = buf.get(j);
      buf.set(j, prev ? prev.map((v, i) => v + local[k][i]) : local[k].slice());
      const d = (deps.get(j) ?? 1) - 1;
      deps.set(j, d);
      if (d === 0) ready.push(j);
    });
    events.push({ node: id, accumulate: false, gradIn: g, out });
  }
  return { ok: true, events, grads };
}
