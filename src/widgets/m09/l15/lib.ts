/*
  Utilidades de m09-l15 (diferenciación automática en modo reverse). Sin dependencias del kit.
  - El analizador de expresiones y la construcción de la traza son los de m09-l14 (copiados aquí para que esta
    lección no dependa de los ficheros de otra): x1, x2, + − * / ^, ln, exp, sin, cos, tanh, sqrt, con
    subexpresiones compartidas.
  - La pasada hacia atrás sobre esa traza, con cada contribución v̄_n ∂v_n/∂v_i registrada por separado.
  - Los operadores lineales del banco de la prueba del producto escalar (matmul, correlación 1D y un paso de RK4)
    con sus VJP correctos y con errores típicos.
  - El modelo de memoria de una iteración con checkpoints cada k capas.
*/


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

/* ------------------------------------------------------------------ */
/* Pasada hacia delante y hacia atrás sobre la traza                   */
/* ------------------------------------------------------------------ */

/** valores primales de todas las variables de la traza */
export function primal(tr: Trace, x1: number, x2: number): Map<number, number> {
  const V = new Map<number, number>([
    [-1, x1],
    [0, x2],
  ]);
  const get = (o: Operand) => (o.kind === 'v' ? V.get(o.j)! : o.c);
  for (const n of tr.nodes) {
    if (n.op === 'input') continue;
    const a = get(n.args[0]);
    const b = n.args[1] ? get(n.args[1]) : 0;
    let r: number;
    switch (n.op) {
      case '+':
        r = a + b;
        break;
      case '-':
        r = a - b;
        break;
      case '*':
        r = a * b;
        break;
      case '/':
        r = a / b;
        break;
      case 'pow':
        r = a ** b;
        break;
      case 'neg':
        r = -a;
        break;
      default:
        r = evalFn(n.op, a);
    }
    V.set(n.idx, r);
  }
  return V;
}

/** una contribución v̄_n · ∂v_n/∂v_i que la instrucción n envía a su argumento i */
export interface Contribution {
  from: number; // instrucción que la envía
  to: number; // variable que la recibe
  partialTex: string; // ∂v_n/∂v_i en LaTeX, en función de las variables
  partial: number; // su valor
  value: number; // v̄_n · ∂v_n/∂v_i
}

/** derivadas parciales locales de la instrucción n respecto a cada argumento variable (regla VJP de esa operación) */
export function localPartials(n: TraceNode, V: Map<number, number>): { to: number; tex: string; val: number }[] {
  const [a, b] = n.args;
  const av = a.kind === 'v' ? V.get(a.j)! : a.c;
  const bv = b ? (b.kind === 'v' ? V.get(b.j)! : b.c) : 0;
  const vn = V.get(n.idx)!;
  const A = opTex(a);
  const out: { to: number; tex: string; val: number }[] = [];
  const push = (o: Operand | undefined, tex: string, val: number) => {
    if (o && o.kind === 'v') out.push({ to: o.j, tex, val });
  };
  switch (n.op) {
    case '+':
      push(a, '1', 1);
      push(b, '1', 1);
      break;
    case '-':
      push(a, '1', 1);
      push(b, '-1', -1);
      break;
    case '*':
      push(a, opTex(b), bv);
      push(b, A, av);
      break;
    case '/':
      push(a, `1/${opTex(b)}`, 1 / bv);
      push(b, `-v_{${n.idx}}/${opTex(b)}`, -vn / bv);
      break;
    case 'pow':
      push(a, `${texConst(bv)}\\,${A}^{${texConst(bv - 1)}}`, bv * av ** (bv - 1));
      break;
    case 'neg':
      push(a, '-1', -1);
      break;
    case 'ln':
      push(a, `1/${A}`, 1 / av);
      break;
    case 'exp':
      push(a, `v_{${n.idx}}`, vn);
      break;
    case 'sin':
      push(a, `\\cos ${A}`, Math.cos(av));
      break;
    case 'cos':
      push(a, `-\\sin ${A}`, -Math.sin(av));
      break;
    case 'tanh':
      push(a, `1 - v_{${n.idx}}^2`, 1 - vn * vn);
      break;
    case 'sqrt':
      push(a, `1/(2 v_{${n.idx}})`, 1 / (2 * vn));
      break;
  }
  return out;
}

export interface Sweep {
  V: Map<number, number>;
  /** contribuciones en el orden en que se envían: primero las de la última instrucción */
  contribs: Contribution[];
  /** número de contribuciones enviadas al terminar de procesar cada instrucción, en orden inverso */
  doneAfter: number[];
  /** instrucciones en el orden de la pasada hacia atrás */
  order: number[];
  /** adjuntos finales */
  adj: Map<number, number>;
}

/** pasada hacia atrás completa: recorre la traza al revés y acumula los adjuntos */
export function reverseSweep(tr: Trace, x1: number, x2: number): Sweep {
  const V = primal(tr, x1, x2);
  const adj = new Map<number, number>();
  for (const n of tr.nodes) adj.set(n.idx, 0);
  const contribs: Contribution[] = [];
  const doneAfter: number[] = [];
  const order: number[] = [];
  if (tr.constOut === null) {
    adj.set(tr.out, 1);
    const inter = tr.nodes.filter((n) => n.op !== 'input' && n.idx <= tr.out);
    for (let k = inter.length - 1; k >= 0; k--) {
      const n = inter[k];
      const g = adj.get(n.idx)!;
      for (const p of localPartials(n, V)) {
        const c = g * p.val;
        contribs.push({ from: n.idx, to: p.to, partialTex: p.tex, partial: p.val, value: c });
        adj.set(p.to, adj.get(p.to)! + c);
      }
      order.push(n.idx);
      doneAfter.push(contribs.length);
    }
  }
  return { V, contribs, doneAfter, order, adj };
}

/** gradiente por diferencias centradas (comprobación independiente para las lecturas) */
export function centralGrad(tr: Trace, x1: number, x2: number, h = 1e-6): [number, number] {
  if (tr.constOut !== null) return [0, 0];
  const f = (a: number, b: number) => primal(tr, a, b).get(tr.out)!;
  return [(f(x1 + h, x2) - f(x1 - h, x2)) / (2 * h), (f(x1, x2 + h) - f(x1, x2 - h)) / (2 * h)];
}

/** número de instrucciones que consumen cada variable */
export function consumers(tr: Trace): Map<number, number> {
  const m = new Map<number, number>();
  for (const n of tr.nodes) m.set(n.idx, 0);
  for (const n of tr.nodes) for (const a of n.args) if (a.kind === 'v') m.set(a.j, m.get(a.j)! + 1);
  return m;
}

/* ------------------------------------------------------------------ */
/* Banco de la prueba del producto escalar                             */
/* ------------------------------------------------------------------ */

export type Vec = number[];
export type BugKey = 'none' | 'transpose' | 'two' | 'sign' | 'shift';

export interface LinOp {
  n: number; // dimensión de la entrada
  m: number; // dimensión de la salida
  jvp: (u: Vec) => Vec; // J u, calculado de forma independiente (directamente o con tangentes)
  vjp: (ybar: Vec, bug: BugKey) => Vec; // Jᵀ ȳ, con el error elegido
}

const dot = (a: Vec, b: Vec) => a.reduce((s, x, i) => s + x * b[i], 0);
const roll = (v: Vec) => v.map((_, i) => v[(i + v.length - 1) % v.length]);
const applyBug = (g: Vec, bug: BugKey) => (bug === 'two' ? g.map((x) => 2 * x) : bug === 'sign' ? g.map((x) => -x) : bug === 'shift' ? roll(g) : g);

/** producto matriz-vector y = A x con A cuadrada 6×6 (fija, generada con semilla) */
export function matmulOp(A: number[][]): LinOp {
  const n = A.length;
  return {
    n,
    m: n,
    jvp: (u) => A.map((row) => dot(row, u)),
    vjp: (y, bug) => {
      // correcto: Aᵀȳ; la transposición olvidada devuelve A ȳ
      const g = bug === 'transpose' ? A.map((row) => dot(row, y)) : A[0].map((_, j) => A.reduce((s, row, i) => s + row[j] * y[i], 0));
      return applyBug(g, bug);
    },
  };
}

/** correlación 1D «valid»: y_i = Σ_k w_k x_{i+k}, de R^n en R^(n−K+1) */
export function convOp(w: Vec, n: number): LinOp {
  const K = w.length;
  const m = n - K + 1;
  return {
    n,
    m,
    jvp: (u) => Array.from({ length: m }, (_, i) => w.reduce((s, wk, k) => s + wk * u[i + k], 0)),
    vjp: (y, bug) => {
      // correcto: x̄_j = Σ_k w_k ȳ_{j−k}; con el kernel sin voltear se usa w_{K−1−k}
      const g = Array.from({ length: n }, (_, j) => {
        let s = 0;
        for (let k = 0; k < K; k++) {
          const i = j - k;
          if (i >= 0 && i < m) s += (bug === 'transpose' ? w[K - 1 - k] : w[k]) * y[i];
        }
        return s;
      });
      return applyBug(g, bug);
    },
  };
}

/** un paso de RK4 para Lotka-Volterra, de R² en R², linealizado en z */
export function rk4Op(z: [number, number], h: number, th = { a: 1.0, b: 0.4, c: 1.0, d: 0.1 }): LinOp {
  const f = (x: number, y: number): [number, number] => [th.a * x - th.b * x * y, th.d * x * y - th.c * y];
  const J = (x: number, y: number): [[number, number], [number, number]] => [
    [th.a - th.b * y, -th.b * x],
    [th.d * y, th.d * x - th.c],
  ];
  const mv = (M: number[][], v: Vec): Vec => [M[0][0] * v[0] + M[0][1] * v[1], M[1][0] * v[0] + M[1][1] * v[1]];
  const mtv = (M: number[][], v: Vec): Vec => [M[0][0] * v[0] + M[1][0] * v[1], M[0][1] * v[0] + M[1][1] * v[1]];
  const ax = (a: Vec, s: number, b: Vec): Vec => [a[0] + s * b[0], a[1] + s * b[1]];
  // etapas en el punto z
  const y1: Vec = [...z];
  const k1 = f(y1[0], y1[1]);
  const y2 = ax(y1, h / 2, k1);
  const k2 = f(y2[0], y2[1]);
  const y3 = ax(y1, h / 2, k2);
  const k3 = f(y3[0], y3[1]);
  const y4 = ax(y1, h, k3);
  const Js = [J(y1[0], y1[1]), J(y2[0], y2[1]), J(y3[0], y3[1]), J(y4[0], y4[1])];
  return {
    n: 2,
    m: 2,
    // modo forward: tangentes que recorren las etapas en el mismo orden que el paso
    jvp: (u) => {
      const t1 = mv(Js[0], u);
      const t2 = mv(Js[1], ax(u, h / 2, t1));
      const t3 = mv(Js[2], ax(u, h / 2, t2));
      const t4 = mv(Js[3], ax(u, h, t3));
      return [0, 1].map((i) => u[i] + (h / 6) * (t1[i] + 2 * t2[i] + 2 * t3[i] + t4[i]));
    },
    // modo reverse: las mismas etapas al revés; con 'transpose' se usa J en lugar de Jᵀ y con 'shift' el jacobiano de la etapa 1 en todas
    vjp: (yb, bug) => {
      const T = (s: number, v: Vec) => {
        const M = bug === 'shift' ? Js[0] : Js[s];
        return bug === 'transpose' ? mv(M, v) : mtv(M, v);
      };
      let zb: Vec = [...yb];
      let kb1 = yb.map((x) => (h / 6) * x);
      let kb2 = yb.map((x) => (h / 3) * x);
      let kb3 = yb.map((x) => (h / 3) * x);
      const kb4 = yb.map((x) => (h / 6) * x);
      const g4 = T(3, kb4);
      zb = ax(zb, 1, g4);
      kb3 = ax(kb3, h, g4);
      const g3 = T(2, kb3);
      zb = ax(zb, 1, g3);
      kb2 = ax(kb2, h / 2, g3);
      const g2 = T(1, kb2);
      zb = ax(zb, 1, g2);
      kb1 = ax(kb1, h / 2, g2);
      zb = ax(zb, 1, T(0, kb1));
      return bug === 'two' ? zb.map((x) => 2 * x) : bug === 'sign' ? zb.map((x) => -x) : zb;
    },
  };
}

export interface DotTrial {
  a: number; // ⟨ȳ, J u⟩
  b: number; // ⟨Jᵀȳ, u⟩ con el VJP elegido
  rel: number; // |a − b| / max(|a|, |b|)
}

export function dotTrials(op: LinOp, bug: BugKey, trials: number, normal: () => number): DotTrial[] {
  const out: DotTrial[] = [];
  for (let t = 0; t < trials; t++) {
    const u = Array.from({ length: op.n }, normal);
    const y = Array.from({ length: op.m }, normal);
    const a = dot(y, op.jvp(u));
    const b = dot(op.vjp(y, bug), u);
    const den = Math.max(Math.abs(a), Math.abs(b), 1e-300);
    out.push({ a, b, rel: Math.abs(a - b) / den });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Memoria a lo largo de una iteración con checkpoints                  */
/* ------------------------------------------------------------------ */

export type Phase = 'forward' | 'recompute' | 'backward';
export interface MemEvent {
  t0: number; // inicio, en unidades del coste de una capa hacia delante
  t1: number;
  mem: number; // activaciones en memoria durante el tramo
  phase: Phase;
}

/**
 * Modelo explícito: L capas; cada capa cuesta 1 hacia delante y 2 hacia atrás (dos productos por uno).
 * Memoria = activaciones guardadas + la que se está calculando (hacia delante) o + el adjunto en curso (hacia atrás).
 * Se guardan a_0, a_k, a_2k, ... (con k = 1, todas). Hacia atrás, cada tramo [c, c + k] se procesa empezando por el
 * último: se recomputan a_{c+1}, ..., a_{e−1} desde el checkpoint a_c, se retropropaga por las capas e, ..., c + 1
 * liberando cada activación cuando deja de hacer falta y, al final, el propio checkpoint.
 */
export function memoryTimeline(L: number, k: number): { events: MemEvent[]; peak: number; cost: number; recompute: number } {
  const events: MemEvent[] = [];
  const ck: number[] = [];
  for (let j = 0; j < L; j += k) ck.push(j);
  let t = 0;
  let stored = 1; // a_0
  for (let i = 1; i <= L; i++) {
    events.push({ t0: t, t1: t + 1, mem: stored + 1, phase: 'forward' });
    t += 1;
    if (i % k === 0 && i < L) stored += 1;
  }
  let recompute = 0;
  for (let s = ck.length - 1; s >= 0; s--) {
    const c = ck[s];
    const e = Math.min(c + k, L);
    let inSeg = 0;
    for (let i = c + 1; i < e; i++) {
      events.push({ t0: t, t1: t + 1, mem: stored + inSeg + 2, phase: 'recompute' });
      inSeg += 1;
      t += 1;
      recompute += 1;
    }
    for (let i = e; i > c; i--) {
      events.push({ t0: t, t1: t + 2, mem: stored + inSeg + 1, phase: 'backward' });
      t += 2;
      if (i - 1 > c) inSeg -= 1;
      else stored -= 1;
    }
  }
  const peak = Math.max(...events.map((ev) => ev.mem));
  return { events, peak, cost: t, recompute };
}
