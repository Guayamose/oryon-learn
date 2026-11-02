/*
  Utilidades de m09-l14 (diferenciación automática en modo forward). Sin dependencias del kit.
  - Números duales a + bε con ε² = 0 y las funciones elementales: los widgets derivan con ellos, igual que el
    motor de la lección, en lugar de usar fórmulas de derivadas escritas a mano.
  - Un analizador de expresiones pequeño (x1, x2, + − * / ^, ln, exp, sin, cos, tanh, sqrt) que construye la traza
    de evaluación con subexpresiones compartidas y propaga valores primales y tangentes por ella.
  - Las aplicaciones de R² en R² del interactivo del JVP, escritas una sola vez sobre duales.
*/

/* ------------------------------------------------------------------ */
/* Números duales                                                      */
/* ------------------------------------------------------------------ */

export interface Dual {
  v: number; // parte primal
  d: number; // coeficiente de ε (tangente)
}
export const dual = (v: number, d = 0): Dual => ({ v, d });
export const dadd = (a: Dual, b: Dual): Dual => ({ v: a.v + b.v, d: a.d + b.d });
export const dsub = (a: Dual, b: Dual): Dual => ({ v: a.v - b.v, d: a.d - b.d });
export const dmul = (a: Dual, b: Dual): Dual => ({ v: a.v * b.v, d: a.d * b.v + a.v * b.d });
export const dscale = (a: Dual, s: number): Dual => ({ v: a.v * s, d: a.d * s });
export function ddiv(a: Dual, b: Dual): Dual {
  const w = a.v / b.v;
  return { v: w, d: (a.d - w * b.d) / b.v };
}
/** extensión de una función escalar derivable: f(a + bε) = f(a) + f'(a) b ε */
export const lift = (f: (x: number) => number, df: (x: number) => number) => (a: Dual): Dual => ({ v: f(a.v), d: df(a.v) * a.d });
export const dsin = lift(Math.sin, Math.cos);
export const dcos = lift(Math.cos, (x) => -Math.sin(x));
export const dexp = lift(Math.exp, Math.exp);
export const dlog = lift(Math.log, (x) => 1 / x);
export const dtanh = lift(Math.tanh, (x) => 1 - Math.tanh(x) ** 2);
export const dsqrt = lift(Math.sqrt, (x) => 0.5 / Math.sqrt(x));
export const dpowc = (a: Dual, p: number): Dual => ({ v: a.v ** p, d: p === 0 ? 0 : p * a.v ** (p - 1) * a.d });

/* ------------------------------------------------------------------ */
/* Funciones de una variable para la composición de duales             */
/* ------------------------------------------------------------------ */

export type UnaryKey = 'sin' | 'exp' | 'sq' | 'tanh' | 'cos' | 'cube';
export const UNARY: Record<UnaryKey, { label: string; tex: (u: string) => string; f: (a: Dual) => Dual }> = {
  sin: { label: 'sen u', tex: (u) => `\\sin ${u}`, f: dsin },
  exp: { label: 'exp u', tex: (u) => `e^{${u}}`, f: dexp },
  sq: { label: 'u²', tex: (u) => `${u}^2`, f: (a) => dmul(a, a) },
  tanh: { label: 'tanh u', tex: (u) => `\\tanh ${u}`, f: dtanh },
  cos: { label: 'cos u', tex: (u) => `\\cos ${u}`, f: dcos },
  cube: { label: 'u³', tex: (u) => `${u}^3`, f: (a) => dmul(a, dmul(a, a)) },
};

/* ------------------------------------------------------------------ */
/* Expresiones y traza de evaluación                                   */
/* ------------------------------------------------------------------ */

export type FnName = 'ln' | 'exp' | 'sin' | 'cos' | 'tanh' | 'sqrt';
type Ast =
  | { k: 'num'; v: number }
  | { k: 'var'; i: 1 | 2 }
  | { k: 'neg'; a: Ast }
  | { k: 'bin'; op: '+' | '-' | '*' | '/' | '^'; a: Ast; b: Ast }
  | { k: 'fn'; f: FnName; a: Ast };

const FNS: FnName[] = ['ln', 'exp', 'sin', 'cos', 'tanh', 'sqrt'];

/** analizador descendente recursivo; lanza Error con un mensaje en español si la expresión no es válida */
export function parseExpr(src: string): Ast {
  const s = src.replace(/\s+/g, '').replace(/·/g, '*').replace(/−/g, '-').replace(/\blog\b/g, 'ln').replace(/\bsen\b/g, 'sin');
  let i = 0;
  const peek = () => s[i];
  const expect = (c: string) => {
    if (s[i] !== c) throw new Error(`se esperaba «${c}» en la posición ${i + 1}`);
    i++;
  };
  function expr(): Ast {
    let a = term();
    while (peek() === '+' || peek() === '-') {
      const op = s[i++] as '+' | '-';
      a = { k: 'bin', op, a, b: term() };
    }
    return a;
  }
  function term(): Ast {
    let a = unary();
    while (peek() === '*' || peek() === '/') {
      const op = s[i++] as '*' | '/';
      a = { k: 'bin', op, a, b: unary() };
    }
    return a;
  }
  function unary(): Ast {
    if (peek() === '-') {
      i++;
      return { k: 'neg', a: unary() };
    }
    if (peek() === '+') {
      i++;
      return unary();
    }
    return power();
  }
  function power(): Ast {
    const base = atom();
    if (peek() === '^') {
      i++;
      return { k: 'bin', op: '^', a: base, b: unary() };
    }
    return base;
  }
  function atom(): Ast {
    const c = peek();
    if (c === undefined) throw new Error('la expresión termina antes de tiempo');
    if (c === '(') {
      i++;
      const a = expr();
      expect(')');
      return a;
    }
    const num = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i));
    if (num) {
      i += num[0].length;
      return { k: 'num', v: Number(num[0]) };
    }
    const id = /^[a-z]+\d?/i.exec(s.slice(i));
    if (id) {
      const w = id[0].toLowerCase();
      i += id[0].length;
      if (w === 'x1' || w === 'x2') return { k: 'var', i: w === 'x1' ? 1 : 2 };
      if (w === 'pi') return { k: 'num', v: Math.PI };
      if ((FNS as string[]).includes(w)) {
        expect('(');
        const a = expr();
        expect(')');
        return { k: 'fn', f: w as FnName, a };
      }
      throw new Error(`«${id[0]}» no es una variable (x1, x2) ni una función conocida (ln, exp, sin, cos, tanh, sqrt)`);
    }
    throw new Error(`carácter inesperado «${c}» en la posición ${i + 1}`);
  }
  if (!s) throw new Error('escribe una expresión en x1 y x2');
  const a = expr();
  if (i < s.length) throw new Error(`sobra «${s.slice(i)}» al final`);
  return a;
}

/** operando de una instrucción de la traza: una variable v_j o una constante */
export type Operand = { kind: 'v'; j: number } | { kind: 'c'; c: number };

export interface TraceNode {
  /** índice de Griewank: las entradas son v_{-1} (x1) y v_0 (x2); los intermedios, v_1, v_2, ... */
  idx: number;
  op: 'input' | '+' | '-' | '*' | '/' | 'pow' | 'neg' | FnName;
  args: Operand[];
  /** profundidad en el grafo (camino más largo desde las entradas) */
  depth: number;
}

export interface Trace {
  nodes: TraceNode[]; // primero las dos entradas, después los intermedios en orden de ejecución
  out: number; // idx de la salida (puede ser una entrada si f = x1)
  constOut: number | null; // si la expresión es constante
}

/** construye la traza con subexpresiones compartidas: dos subexpresiones idénticas son la misma variable */
export function buildTrace(ast: Ast): Trace {
  const nodes: TraceNode[] = [
    { idx: -1, op: 'input', args: [], depth: 0 },
    { idx: 0, op: 'input', args: [], depth: 0 },
  ];
  const memo = new Map<string, number>();
  const key = (o: Operand) => (o.kind === 'v' ? `v${o.j}` : `c${o.c}`);
  const depthOf = (o: Operand) => (o.kind === 'v' ? nodes.find((n) => n.idx === o.j)!.depth : -1);
  const emit = (op: TraceNode['op'], args: Operand[]): Operand => {
    const k = `${op}(${args.map(key).join(',')})`;
    const hit = memo.get(k);
    if (hit !== undefined) return { kind: 'v', j: hit };
    const idx = nodes.length - 1; // v_1 es el tercer nodo
    nodes.push({ idx, op, args, depth: 1 + Math.max(0, ...args.map(depthOf)) });
    memo.set(k, idx);
    // + y * son conmutativas: comparte también a + b con b + a
    if (op === '+' || op === '*') memo.set(`${op}(${[...args].reverse().map(key).join(',')})`, idx);
    return { kind: 'v', j: idx };
  };
  const go = (a: Ast): Operand => {
    switch (a.k) {
      case 'num':
        return { kind: 'c', c: a.v };
      case 'var':
        return { kind: 'v', j: a.i === 1 ? -1 : 0 };
      case 'neg': {
        const x = go(a.a);
        return x.kind === 'c' ? { kind: 'c', c: -x.c } : emit('neg', [x]);
      }
      case 'fn': {
        const x = go(a.a);
        return x.kind === 'c' ? { kind: 'c', c: evalFn(a.f, x.c) } : emit(a.f, [x]);
      }
      case 'bin': {
        const x = go(a.a);
        const y = go(a.b);
        if (x.kind === 'c' && y.kind === 'c') return { kind: 'c', c: evalBin(a.op, x.c, y.c) };
        if (a.op === '^') {
          if (y.kind !== 'c') throw new Error('el exponente debe ser una constante (escribe exp(b*ln(a)) para a^b)');
          return emit('pow', [x, y]);
        }
        return emit(a.op, [x, y]);
      }
    }
  };
  const o = go(ast);
  if (nodes.length - 2 > 16) throw new Error('la traza tiene más de 16 operaciones: usa una expresión más corta');
  // renumera los intermedios por capas de profundidad (orden estable): es otro orden topológico, el que usan
  // Baydin et al. en su tabla (v1 = ln x1, v2 = x1 x2, v3 = sin x2, v4 = v1 + v2, v5 = v4 − v3)
  const inter = nodes.slice(2).sort((p, q) => p.depth - q.depth || p.idx - q.idx);
  const remap = new Map<number, number>([
    [-1, -1],
    [0, 0],
  ]);
  inter.forEach((n, k) => remap.set(n.idx, k + 1));
  const ren = (a: Operand): Operand => (a.kind === 'v' ? { kind: 'v', j: remap.get(a.j)! } : a);
  const renodes: TraceNode[] = [nodes[0], nodes[1], ...inter.map((n) => ({ ...n, idx: remap.get(n.idx)!, args: n.args.map(ren) }))];
  return { nodes: renodes, out: o.kind === 'v' ? remap.get(o.j)! : NaN, constOut: o.kind === 'c' ? o.c : null };
}

function evalFn(f: FnName, x: number): number {
  return { ln: Math.log, exp: Math.exp, sin: Math.sin, cos: Math.cos, tanh: Math.tanh, sqrt: Math.sqrt }[f](x);
}
function evalBin(op: string, a: number, b: number): number {
  return op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : op === '/' ? a / b : a ** b;
}

export const vname = (j: number) => `v_{${j}}`;
const opTex = (o: Operand) => (o.kind === 'v' ? vname(o.j) : texConst(o.c));
export function texConst(c: number): string {
  if (Math.abs(c - Math.PI) < 1e-15) return '\\pi';
  const s = Number.isInteger(c) ? String(c) : String(Number(c.toPrecision(6)));
  return c < 0 ? `(${s})` : s;
}
const FNTEX: Record<FnName, string> = { ln: '\\ln', exp: '\\exp', sin: '\\sin', cos: '\\cos', tanh: '\\tanh', sqrt: '\\sqrt' };

/** definición de la instrucción en LaTeX: v_3 = \sin v_0 */
export function defTex(n: TraceNode): string {
  if (n.op === 'input') return n.idx === -1 ? 'x_1' : 'x_2';
  const [a, b] = n.args;
  switch (n.op) {
    case '+':
      return `${opTex(a)} + ${opTex(b)}`;
    case '-':
      return `${opTex(a)} - ${opTex(b)}`;
    case '*':
      return `${opTex(a)} \\cdot ${opTex(b)}`;
    case '/':
      return `${opTex(a)} / ${opTex(b)}`;
    case 'pow':
      return `${opTex(a)}^{${texConst((b as { c: number }).c)}}`;
    case 'neg':
      return `-${opTex(a)}`;
    case 'sqrt':
      return `\\sqrt{${opTex(a)}}`;
    default:
      return `${FNTEX[n.op]} ${opTex(a)}`;
  }
}

const dotTex = (o: Operand) => (o.kind === 'v' ? `\\dot v_{${o.j}}` : '0');
/** regla de la tangente en LaTeX, en función de las variables de las que depende */
export function tanTex(n: TraceNode): string {
  if (n.op === 'input') return n.idx === -1 ? '\\dot x_1' : '\\dot x_2';
  const [a, b] = n.args;
  const A = opTex(a);
  const dA = dotTex(a);
  switch (n.op) {
    case '+':
      if (b.kind === 'c') return dA;
      if (a.kind === 'c') return dotTex(b);
      return `${dA} + ${dotTex(b)}`;
    case '-':
      if (b.kind === 'c') return dA;
      if (a.kind === 'c') return `-${dotTex(b)}`;
      return `${dA} - ${dotTex(b)}`;
    case '*':
      if (a.kind === 'c') return `${A}\\,${dotTex(b)}`;
      if (b.kind === 'c') return `${opTex(b)}\\,${dA}`;
      if (a.kind === 'v' && b.kind === 'v' && a.j === b.j) return `2${A}\\,${dA}`;
      return `${dA}\\,${opTex(b)} + ${A}\\,${dotTex(b)}`;
    case '/':
      if (b.kind === 'c') return `${dA} / ${opTex(b)}`;
      return `(${a.kind === 'c' ? '0' : dA} - v_{${n.idx}}\\,${dotTex(b)}) / ${opTex(b)}`;
    case 'pow': {
      const p = (b as { c: number }).c;
      if (p === 2) return `2${A}\\,${dA}`;
      return `${texConst(p)}\\,${A}^{${texConst(p - 1)}}\\,${dA}`;
    }
    case 'neg':
      return `-${dA}`;
    case 'ln':
      return `${dA} / ${A}`;
    case 'exp':
      return `v_{${n.idx}}\\,${dA}`;
    case 'sin':
      return `\\cos(${A})\\,${dA}`;
    case 'cos':
      return `-\\sin(${A})\\,${dA}`;
    case 'tanh':
      return `(1 - v_{${n.idx}}^2)\\,${dA}`;
    case 'sqrt':
      return `${dA} / (2 v_{${n.idx}})`;
  }
}

export interface Evaluated {
  val: Map<number, number>;
  tan: Map<number, number>;
}

/** evaluación hacia delante: cada instrucción calcula su valor y su tangente con números duales */
export function runTrace(tr: Trace, x1: number, x2: number, dx1: number, dx2: number): Evaluated {
  const D = new Map<number, Dual>([
    [-1, dual(x1, dx1)],
    [0, dual(x2, dx2)],
  ]);
  const get = (o: Operand): Dual => (o.kind === 'v' ? D.get(o.j)! : dual(o.c, 0));
  for (const n of tr.nodes) {
    if (n.op === 'input') continue;
    const a = get(n.args[0]);
    const b = n.args[1] ? get(n.args[1]) : dual(0);
    let r: Dual;
    switch (n.op) {
      case '+':
        r = dadd(a, b);
        break;
      case '-':
        r = dsub(a, b);
        break;
      case '*':
        r = dmul(a, b);
        break;
      case '/':
        r = ddiv(a, b);
        break;
      case 'pow':
        r = dpowc(a, b.v);
        break;
      case 'neg':
        r = dscale(a, -1);
        break;
      case 'ln':
        r = dlog(a);
        break;
      case 'exp':
        r = dexp(a);
        break;
      case 'sin':
        r = dsin(a);
        break;
      case 'cos':
        r = dcos(a);
        break;
      case 'tanh':
        r = dtanh(a);
        break;
      case 'sqrt':
        r = dsqrt(a);
        break;
    }
    D.set(n.idx, r!);
  }
  const val = new Map<number, number>();
  const tan = new Map<number, number>();
  for (const [k, d] of D) {
    val.set(k, d.v);
    tan.set(k, d.d);
  }
  return { val, tan };
}

/** valor primal de la expresión sin tangentes (para la comprobación por diferencias centradas) */
export function evalOut(tr: Trace, x1: number, x2: number): number {
  if (tr.constOut !== null) return tr.constOut;
  return runTrace(tr, x1, x2, 0, 0).val.get(tr.out)!;
}

/* ------------------------------------------------------------------ */
/* Aplicaciones de R² en R² para el JVP                                */
/* ------------------------------------------------------------------ */

export type MapKey = 'warp' | 'polar' | 'square';
export const MAPS: Record<
  MapKey,
  { label: string; tex: string; F: (x: Dual, y: Dual) => [Dual, Dual]; dom: { x: [number, number]; y: [number, number] }; img: { x: [number, number]; y: [number, number] }; p0: [number, number]; v0: [number, number]; grid: number }
> = {
  warp: {
    label: 'Remolino',
    tex: 'F(x, y) = \\big(x + 0.5\\sin y,\\; y + 0.5\\,x^2 - 0.5\\big)',
    F: (x, y) => [dadd(x, dscale(dsin(y), 0.5)), dadd(y, dadd(dscale(dmul(x, x), 0.5), dual(-0.5)))],
    dom: { x: [-2, 2], y: [-2, 2] },
    img: { x: [-2.6, 2.6], y: [-2.6, 2.6] },
    p0: [0.8, 0.4],
    v0: [0.9, 0.2],
    grid: 0.5,
  },
  polar: {
    label: 'Polares',
    tex: 'F(r, \\theta) = (r\\cos\\theta,\\; r\\sin\\theta)',
    F: (r, t) => [dmul(r, dcos(t)), dmul(r, dsin(t))],
    dom: { x: [0, 2.5], y: [-0.5, 3.4] },
    img: { x: [-2.6, 2.6], y: [-1.2, 2.8] },
    p0: [1.5, 0.8],
    v0: [0.6, 0.5],
    grid: 0.5,
  },
  square: {
    label: 'z ↦ z²',
    tex: 'F(x, y) = (x^2 - y^2,\\; 2xy)',
    F: (x, y) => [dsub(dmul(x, x), dmul(y, y)), dscale(dmul(x, y), 2)],
    dom: { x: [-1.6, 1.6], y: [-1.6, 1.6] },
    img: { x: [-2.6, 2.6], y: [-2.6, 2.6] },
    p0: [0.9, 0.5],
    v0: [0.7, 0.3],
    grid: 0.4,
  },
};

/** F(p) y J(p) v con una sola pasada de duales */
export function pushforward(k: MapKey, p: [number, number], v: [number, number]): { Fp: [number, number]; Jv: [number, number] } {
  const [a, b] = MAPS[k].F(dual(p[0], v[0]), dual(p[1], v[1]));
  return { Fp: [a.v, b.v], Jv: [a.d, b.d] };
}
export function evalMap(k: MapKey, p: [number, number]): [number, number] {
  const [a, b] = MAPS[k].F(dual(p[0]), dual(p[1]));
  return [a.v, b.v];
}
