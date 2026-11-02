/*
  Utilidades de m09-l13 (derivadas numéricas). Sin dependencias del kit para poder probarlas aparte.
  - Aritmética compleja mínima para el paso complejo y para la fórmula integral de Cauchy.
  - Funciones de prueba y fórmulas de diferencias (progresiva, centrada, cuarto orden, paso complejo).
  - Pesos de Fornberg para plantillas arbitrarias y análisis del orden con la tabla de Taylor.
  - Grafo de expresiones con subexpresiones compartidas (hash-consing) para el mapa logístico.
  - Modelo de la verificación de gradientes: una red ReLU diminuta en float64 o float32 emulado.
*/

export const U64 = 2 ** -53; // unidad de redondeo de float64
export const U32 = 2 ** -24; // unidad de redondeo de float32

/* ------------------------------------------------------------------ */
/* Complejos                                                           */
/* ------------------------------------------------------------------ */

export type Cx = [number, number];
export const cx = (re: number, im = 0): Cx => [re, im];
export const cadd = (a: Cx, b: Cx): Cx => [a[0] + b[0], a[1] + b[1]];
export const csub = (a: Cx, b: Cx): Cx => [a[0] - b[0], a[1] - b[1]];
export const cmul = (a: Cx, b: Cx): Cx => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
export const cscale = (a: Cx, s: number): Cx => [a[0] * s, a[1] * s];
export function cdiv(a: Cx, b: Cx): Cx {
  // Smith (1962): evita desbordes intermedios
  if (Math.abs(b[0]) >= Math.abs(b[1])) {
    const r = b[1] / b[0];
    const d = b[0] + b[1] * r;
    return [(a[0] + a[1] * r) / d, (a[1] - a[0] * r) / d];
  }
  const r = b[0] / b[1];
  const d = b[0] * r + b[1];
  return [(a[0] * r + a[1]) / d, (a[1] * r - a[0]) / d];
}
export const cexp = (a: Cx): Cx => {
  const e = Math.exp(a[0]);
  return [e * Math.cos(a[1]), e * Math.sin(a[1])];
};
export const csin = (a: Cx): Cx => [Math.sin(a[0]) * Math.cosh(a[1]), Math.cos(a[0]) * Math.sinh(a[1])];
export const ccos = (a: Cx): Cx => [Math.cos(a[0]) * Math.cosh(a[1]), -Math.sin(a[0]) * Math.sinh(a[1])];
/** raíz principal sin cancelación: la parte pequeña se obtiene dividiendo, nunca restando */
export function csqrt(a: Cx): Cx {
  const [x, y] = a;
  if (x === 0 && y === 0) return [0, 0];
  const r = Math.hypot(x, y);
  if (x >= 0) {
    const t = Math.sqrt((r + x) / 2);
    return [t, y / (2 * t)];
  }
  const t = Math.sqrt((r - x) / 2);
  return [Math.abs(y) / (2 * t), y >= 0 ? t : -t];
}

/**
 * Derivadas f^(k)(x0), k = 0..K, de una función holomorfa en el disco |z − x0| ≤ r, por la fórmula integral de
 * Cauchy f^(k)(x0) = k!/(2π r^k) ∫ f(x0 + r e^{iθ}) e^{−ikθ} dθ con la regla del trapecio de N nodos, que converge
 * geométricamente para integrandos periódicos analíticos. Son los valores de referencia del modelo de error.
 */
export function cauchyDerivs(fc: (z: Cx) => Cx, x0: number, K: number, r = 0.25, N = 96): number[] {
  const out: number[] = [];
  const vals: Cx[] = [];
  for (let j = 0; j < N; j++) {
    const t = (2 * Math.PI * j) / N;
    vals.push(fc([x0 + r * Math.cos(t), r * Math.sin(t)]));
  }
  let fact = 1;
  for (let k = 0; k <= K; k++) {
    if (k > 0) fact *= k;
    let s = 0;
    for (let j = 0; j < N; j++) {
      const t = (2 * Math.PI * j * k) / N;
      // parte real de f(z_j) e^{−ikθ_j}
      s += vals[j][0] * Math.cos(t) + vals[j][1] * Math.sin(t);
    }
    out.push((fact * s) / (N * r ** k));
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Funciones de prueba de la curva en V                                */
/* ------------------------------------------------------------------ */

export interface TestFn {
  key: 'exp' | 'st' | 'off';
  label: string;
  tex: string;
  x0: number;
  f: (x: number) => number;
  fc: (z: Cx) => Cx;
  /** f'(x0) exacta (fórmula cerrada) */
  d1: number;
  /** |f|, |f''|, |f'''|, |f^(5)| en x0 para el modelo de error */
  abs: { f: number; d2: number; d3: number; d5: number };
}

function stReal(x: number) {
  const s = Math.sin(x);
  const c = Math.cos(x);
  return Math.exp(x) / Math.sqrt(s * s * s + c * c * c);
}
function stCx(z: Cx): Cx {
  const s = csin(z);
  const c = ccos(z);
  const g = cadd(cmul(cmul(s, s), s), cmul(cmul(c, c), c));
  return cdiv(cexp(z), csqrt(g));
}
function stD1(x: number) {
  const s = Math.sin(x);
  const c = Math.cos(x);
  const g = s ** 3 + c ** 3;
  const gp = 3 * s * s * c - 3 * c * c * s;
  return (Math.exp(x) / Math.sqrt(g)) * (1 - gp / (2 * g));
}

export const TEST_FNS: TestFn[] = (() => {
  const e = Math.E;
  const st = cauchyDerivs(stCx, 1.5, 5);
  return [
    {
      key: 'exp',
      label: 'eˣ en x = 1',
      tex: 'f(x) = e^x,\\ x_0 = 1',
      x0: 1,
      f: Math.exp,
      fc: cexp,
      d1: e,
      abs: { f: e, d2: e, d3: e, d5: e },
    },
    {
      key: 'st',
      label: 'eˣ / √(sin³x + cos³x) en x = 1.5',
      tex: 'f(x) = \\dfrac{e^x}{\\sqrt{\\sin^3 x + \\cos^3 x}},\\ x_0 = 1.5',
      x0: 1.5,
      f: stReal,
      fc: stCx,
      d1: stD1(1.5),
      abs: { f: Math.abs(st[0]), d2: Math.abs(st[2]), d3: Math.abs(st[3]), d5: Math.abs(st[5]) },
    },
    {
      key: 'off',
      label: '10⁶ + sin x en x = 1',
      tex: 'f(x) = 10^6 + \\sin x,\\ x_0 = 1',
      x0: 1,
      f: (x) => 1e6 + Math.sin(x),
      fc: (z) => cadd([1e6, 0], csin(z)),
      d1: Math.cos(1),
      abs: { f: 1e6 + Math.sin(1), d2: Math.sin(1), d3: Math.cos(1), d5: Math.cos(1) },
    },
  ];
})();

export type MethodKey = 'fwd' | 'cen' | 'c4' | 'cs';
export const METHOD_INFO: Record<MethodKey, { label: string; color: string; order: number }> = {
  fwd: { label: 'Progresiva', color: 'var(--viz-2)', order: 1 },
  cen: { label: 'Centrada', color: 'var(--viz-3)', order: 2 },
  c4: { label: 'Cuarto orden', color: 'var(--viz-7)', order: 4 },
  cs: { label: 'Paso complejo', color: 'var(--viz-1)', order: 2 },
};

export function approx(m: MethodKey, F: TestFn, h: number): number {
  const { f, x0 } = F;
  switch (m) {
    case 'fwd':
      return (f(x0 + h) - f(x0)) / h;
    case 'cen':
      return (f(x0 + h) - f(x0 - h)) / (2 * h);
    case 'c4':
      return (-f(x0 + 2 * h) + 8 * f(x0 + h) - 8 * f(x0 - h) + f(x0 - 2 * h)) / (12 * h);
    case 'cs':
      return F.fc([x0, h])[1] / h;
  }
}

/** error relativo; los ceros exactos se devuelven como 0 */
export const relErr = (m: MethodKey, F: TestFn, h: number) => Math.abs(approx(m, F, h) - F.d1) / Math.abs(F.d1);

/** modelo de cota: truncamiento (primer término de Taylor) + redondeo con ε_f = u, en relativo */
export function modelErr(m: MethodKey, F: TestFn, h: number, u = U64): number {
  const a = F.abs;
  const d = Math.abs(F.d1);
  switch (m) {
    case 'fwd':
      return ((a.d2 * h) / 2 + (2 * u * a.f) / h) / d;
    case 'cen':
      return ((a.d3 * h * h) / 6 + (u * a.f) / h) / d;
    case 'c4':
      return ((a.d5 * h ** 4) / 30 + (1.5 * u * a.f) / h) / d;
    case 'cs':
      return ((a.d3 * h * h) / 6) / d + u;
  }
}

/** paso óptimo del modelo */
export function modelStep(m: MethodKey, F: TestFn, u = U64): number {
  const a = F.abs;
  switch (m) {
    case 'fwd':
      return 2 * Math.sqrt((u * a.f) / a.d2);
    case 'cen':
      return Math.cbrt((3 * u * a.f) / a.d3);
    case 'c4':
      return ((11.25 * u * a.f) / a.d5) ** 0.2;
    case 'cs':
      return NaN;
  }
}

/* ------------------------------------------------------------------ */
/* Plantillas: pesos de Fornberg y orden                               */
/* ------------------------------------------------------------------ */

/**
 * Pesos de diferencias finitas en nodos arbitrarios (algoritmo de Fornberg).
 * Devuelve C con C[j][k] = peso del nodo j para la derivada k-ésima en z, k = 0..m.
 */
export function fornberg(z: number, xs: number[], m: number): number[][] {
  const n = xs.length - 1;
  const C = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  let c1 = 1;
  let c4 = xs[0] - z;
  C[0][0] = 1;
  for (let i = 1; i <= n; i++) {
    const mn = Math.min(i, m);
    let c2 = 1;
    const c5 = c4;
    c4 = xs[i] - z;
    for (let j = 0; j < i; j++) {
      const c3 = xs[i] - xs[j];
      c2 *= c3;
      if (j === i - 1) {
        for (let k = mn; k >= 1; k--) C[i][k] = (c1 * (k * C[i - 1][k - 1] - c5 * C[i - 1][k])) / c2;
        C[i][0] = (-c1 * c5 * C[i - 1][0]) / c2;
      }
      for (let k = mn; k >= 1; k--) C[j][k] = (c4 * C[j][k] - k * C[j][k - 1]) / c3;
      C[j][0] = (c4 * C[j][0]) / c3;
    }
    c1 = c2;
  }
  return C;
}

const factorial = (k: number) => {
  let f = 1;
  for (let i = 2; i <= k; i++) f *= i;
  return f;
};

export interface StencilInfo {
  weights: number[];
  /** orden de precisión p: error ≈ C h^p f^(m+p) */
  order: number;
  /** constante del término principal del error, C */
  constant: number;
  /** derivada que aparece en el término principal */
  leadDeriv: number;
  /** suma de |w_j|: amplificación del redondeo */
  amp: number;
}

/** pesos para la derivada m en 0 con nodos s_j (en unidades de h) y término principal del error */
export function analyzeStencil(s: number[], m: number): StencilInfo | null {
  const n = s.length;
  if (n < m + 1) return null;
  const sorted = [...s].sort((a, b) => a - b);
  for (let i = 1; i < n; i++) if (Math.abs(sorted[i] - sorted[i - 1]) < 1e-9) return null;
  const w = fornberg(0, s, m).map((row) => row[m]);
  const scale = Math.max(1, ...s.map((v) => Math.abs(v)));
  for (let k = m + 1; k <= n + 4; k++) {
    let mu = 0;
    for (let j = 0; j < n; j++) mu += (w[j] * s[j] ** k) / factorial(k);
    // tolerancia relativa al tamaño de los sumandos
    let mag = 0;
    for (let j = 0; j < n; j++) mag += Math.abs((w[j] * s[j] ** k) / factorial(k));
    if (Math.abs(mu) > 1e-9 * Math.max(mag, 1e-300) && Math.abs(mu) > 1e-13 * scale ** k) {
      return { weights: w, order: k - m, constant: mu, leadDeriv: k, amp: w.reduce((a, b) => a + Math.abs(b), 0) };
    }
  }
  return { weights: w, order: NaN, constant: 0, leadDeriv: NaN, amp: w.reduce((a, b) => a + Math.abs(b), 0) };
}

/* ------------------------------------------------------------------ */
/* Grafo de expresiones: el mapa logístico                             */
/* ------------------------------------------------------------------ */

export type Op = 'x' | 'c' | 'add' | 'sub' | 'mul' | 'neg';
export interface ENode {
  id: number;
  op: Op;
  val: number;
  kids: number[];
  /** iteración k en la que se creó el nodo (1 para x) */
  level: number;
}

export class ExprGraph {
  nodes: ENode[] = [];
  private map = new Map<string, number>();
  level = 1;
  L: number[] = [];
  D: number[] = [];
  private dmemo = new Map<number, number>();

  raw(op: Op, kids: number[], val = 0): number {
    const key = `${op}|${val}|${kids.join(',')}`;
    const hit = this.map.get(key);
    if (hit !== undefined) return hit;
    const id = this.nodes.length;
    this.nodes.push({ id, op, val, kids, level: this.level });
    this.map.set(key, id);
    return id;
  }
  c(v: number) {
    return this.raw('c', [], v);
  }
  isC(id: number, v?: number) {
    const n = this.nodes[id];
    return n.op === 'c' && (v === undefined || n.val === v);
  }
  /** construcción con las simplificaciones triviales que hace cualquier sistema simbólico (0 y 1) */
  mk(op: Op, a: number, b?: number): number {
    const N = this.nodes;
    if (op === 'neg') {
      if (N[a].op === 'c') return this.c(-N[a].val);
      if (N[a].op === 'neg') return N[a].kids[0];
      return this.raw('neg', [a]);
    }
    const bb = b as number;
    if (op === 'mul') {
      if (this.isC(a, 0) || this.isC(bb, 0)) return this.c(0);
      if (this.isC(a, 1)) return bb;
      if (this.isC(bb, 1)) return a;
      if (this.isC(a, -1)) return this.mk('neg', bb);
      if (this.isC(bb, -1)) return this.mk('neg', a);
      if (N[a].op === 'c' && N[bb].op === 'c') return this.c(N[a].val * N[bb].val);
    }
    if (op === 'add') {
      if (this.isC(a, 0)) return bb;
      if (this.isC(bb, 0)) return a;
      if (N[a].op === 'c' && N[bb].op === 'c') return this.c(N[a].val + N[bb].val);
    }
    if (op === 'sub') {
      if (this.isC(bb, 0)) return a;
      if (this.isC(a, 0)) return this.mk('neg', bb);
      if (N[a].op === 'c' && N[bb].op === 'c') return this.c(N[a].val - N[bb].val);
    }
    return this.raw(op, [a, bb]);
  }
  /** derivada simbólica respecto a x con las reglas de siempre (memoizada sobre el grafo) */
  diff(id: number): number {
    const hit = this.dmemo.get(id);
    if (hit !== undefined) return hit;
    const n = this.nodes[id];
    let r: number;
    switch (n.op) {
      case 'x':
        r = this.c(1);
        break;
      case 'c':
        r = this.c(0);
        break;
      case 'neg':
        r = this.mk('neg', this.diff(n.kids[0]));
        break;
      case 'add':
        r = this.mk('add', this.diff(n.kids[0]), this.diff(n.kids[1]));
        break;
      case 'sub':
        r = this.mk('sub', this.diff(n.kids[0]), this.diff(n.kids[1]));
        break;
      case 'mul': {
        const [a, b] = n.kids;
        r = this.mk('add', this.mk('mul', this.diff(a), b), this.mk('mul', a, this.diff(b)));
        break;
      }
    }
    this.dmemo.set(id, r!);
    return r!;
  }
  /** tamaño del árbol (cada aparición cuenta) */
  treeSize(id: number, memo = new Map<number, number>()): number {
    const hit = memo.get(id);
    if (hit !== undefined) return hit;
    const s = 1 + this.nodes[id].kids.reduce((acc, k) => acc + this.treeSize(k, memo), 0);
    memo.set(id, s);
    return s;
  }
  /** nodos distintos alcanzables desde las raíces (el grafo con subexpresiones compartidas) */
  reachable(roots: number[]): number[] {
    const seen = new Set<number>();
    const st = [...roots];
    while (st.length) {
      const v = st.pop()!;
      if (seen.has(v)) continue;
      seen.add(v);
      for (const k of this.nodes[v].kids) st.push(k);
    }
    return [...seen].sort((a, b) => a - b);
  }
}

/** l_1 = x, l_{k+1} = 4 l_k (1 − l_k), y sus derivadas, hasta n = nMax */
export function buildLogistic(nMax: number): ExprGraph {
  const g = new ExprGraph();
  g.level = 1;
  const x = g.raw('x', []);
  g.L.push(x);
  g.D.push(g.diff(x));
  for (let k = 2; k <= nMax; k++) {
    g.level = k;
    const l = g.L[k - 2];
    const next = g.mk('mul', g.mk('mul', g.c(4), l), g.mk('sub', g.c(1), l));
    g.L.push(next);
    g.D.push(g.diff(next));
  }
  return g;
}

/** número de apariciones de cada nodo en el árbol desplegado de root (programación dinámica sobre el grafo) */
export function occurrences(g: ExprGraph, root: number): Map<number, number> {
  const order = g.reachable([root]).sort((a, b) => b - a); // los hijos tienen id menor: orden topológico inverso
  const occ = new Map<number, number>();
  occ.set(root, 1);
  for (const v of order) {
    const o = occ.get(v) ?? 0;
    for (const k of g.nodes[v].kids) occ.set(k, (occ.get(k) ?? 0) + o);
  }
  return occ;
}

/* ------------------------------------------------------------------ */
/* Verificación de gradientes: red ReLU diminuta                       */
/* ------------------------------------------------------------------ */

export type Precision = 'f64' | 'f32';
export type Bug = 'none' | 'sign' | 'factor2' | 'reg' | 'kink';

export interface GCData {
  X: [number, number][];
  y: number[];
  theta0: number[];
}
export const GC_NAMES = ['W₁₁', 'W₁₂', 'W₂₁', 'W₂₂', 'W₃₁', 'W₃₂', 'b₁', 'b₂', 'b₃', 'v₁', 'v₂', 'v₃', 'c'];
export const GC_LAMBDA = 1e-4;
export const GC_N = 16;

/**
 * Datos (16 ejemplos con dos características normales estándar) y punto de evaluación. `normal` viene de rng(seed).
 */
export function makeGCData(normal: () => number): GCData {
  const X: [number, number][] = [];
  const y: number[] = [];
  for (let i = 0; i < GC_N; i++) {
    const a = normal();
    const b = normal();
    X.push([a, b]);
    y.push(Math.sin(a) + 0.5 * b + 0.1 * normal());
  }
  const theta0: number[] = [];
  // W (3×2), b, v, c
  for (let k = 0; k < 6; k++) theta0.push(normal());
  for (let k = 0; k < 3; k++) theta0.push(0.3 * normal());
  for (let k = 0; k < 3; k++) theta0.push(normal());
  theta0.push(0.1 * normal());
  return { X, y, theta0 };
}

/** pone en 0 exacto la preactivación de la neurona 1 en el ejemplo 0 (eligiendo b₁): el punto cae en el pliegue */
export function kinkTheta(d: GCData): number[] {
  const t = [...d.theta0];
  const [x1, x2] = d.X[0];
  t[6] = -(t[0] * x1 + t[1] * x2);
  return t;
}

/** pérdida en la precisión pedida: en float32 se redondea tras cada operación (Math.fround) */
export function gcLoss(d: GCData, t: number[], p: Precision): number {
  const R = p === 'f32' ? Math.fround : (v: number) => v;
  let s = R(0);
  for (let i = 0; i < GC_N; i++) {
    const [x1, x2] = d.X[i];
    let out = R(t[12]);
    for (let k = 0; k < 3; k++) {
      const z = R(R(R(R(t[2 * k]) * R(x1)) + R(R(t[2 * k + 1]) * R(x2))) + R(t[6 + k]));
      const a = z > 0 ? z : 0;
      out = R(out + R(R(t[9 + k]) * a));
    }
    const r = R(out - R(d.y[i]));
    s = R(s + R(r * r));
  }
  let reg = R(0);
  for (let j = 0; j < 6; j++) reg = R(reg + R(R(t[j]) * R(t[j])));
  return R(R(s / GC_N) + R(R(GC_LAMBDA / 2) * reg));
}

/** gradiente analítico (float64) con el fallo elegido */
export function gcGrad(d: GCData, t: number[], bug: Bug): number[] {
  const g = new Array(13).fill(0);
  const two = bug === 'factor2' ? 1 : 2;
  for (let i = 0; i < GC_N; i++) {
    const [x1, x2] = d.X[i];
    const z = [0, 1, 2].map((k) => t[2 * k] * x1 + t[2 * k + 1] * x2 + t[6 + k]);
    const a = z.map((v) => (v > 0 ? v : 0));
    const out = t[12] + t[9] * a[0] + t[10] * a[1] + t[11] * a[2];
    const dr = (two * (out - d.y[i])) / GC_N;
    for (let k = 0; k < 3; k++) {
      const da = dr * t[9 + k];
      const dz = z[k] > 0 ? da : 0; // convenio de PyTorch: relu'(0) = 0
      g[2 * k] += dz * x1;
      g[2 * k + 1] += dz * x2;
      g[6 + k] += dz;
      g[9 + k] += dr * a[k];
    }
    g[12] += dr;
  }
  if (bug !== 'reg') for (let j = 0; j < 6; j++) g[j] += GC_LAMBDA * t[j];
  if (bug === 'sign') g[3] = -g[3];
  return g;
}

/** gradiente por diferencias centradas, componente a componente (2n evaluaciones) */
export function gcNumGrad(d: GCData, t: number[], h: number, p: Precision): number[] {
  const g: number[] = [];
  const R = p === 'f32' ? Math.fround : (v: number) => v;
  for (let j = 0; j < t.length; j++) {
    const tp = [...t];
    const tm = [...t];
    tp[j] = R(t[j] + h);
    tm[j] = R(t[j] - h);
    // el paso real es el que se puede representar: (t + h) − (t − h)
    g.push((gcLoss(d, tp, p) - gcLoss(d, tm, p)) / (tp[j] - tm[j]));
  }
  return g;
}

/* ------------------------------------------------------------------ */
/* Función de prueba del constructor de plantillas                     */
/* ------------------------------------------------------------------ */

/** g(x) = e^{sin x} en x0 = 0.6: entera, con todas sus derivadas no nulas en x0 */
export const STENCIL_X0 = 0.6;
export const stencilF = (x: number) => Math.exp(Math.sin(x));
export const stencilFc = (z: Cx): Cx => cexp(csin(z));
/** g^(k)(x0), k = 0..12, por Cauchy en el círculo de radio 1 (g es entera) */
export const STENCIL_DERIVS = cauchyDerivs(stencilFc, STENCIL_X0, 12, 1, 128);

/** aproximación de la plantilla con paso h: h^(−m) Σ w_j g(x0 + s_j h) */
export function stencilApprox(s: number[], w: number[], m: number, h: number): number {
  let acc = 0;
  for (let j = 0; j < s.length; j++) acc += w[j] * stencilF(STENCIL_X0 + s[j] * h);
  return acc / h ** m;
}

/** fracción a/b que aproxima v (fracciones continuas); null si no hay una con denominador razonable */
export function toFrac(v: number, maxDen = 100000): [number, number] | null {
  if (Number.isInteger(v)) return [v, 1];
  const sgn = v < 0 ? -1 : 1;
  let x = Math.abs(v);
  let [h0, h1, k0, k1] = [0, 1, 1, 0];
  for (let it = 0; it < 30; it++) {
    const a = Math.floor(x);
    [h0, h1] = [h1, a * h1 + h0];
    [k0, k1] = [k1, a * k1 + k0];
    if (k1 > maxDen) return null;
    if (Math.abs(h1 / k1 - Math.abs(v)) <= 1e-10 * Math.max(1, Math.abs(v))) return [sgn * h1, k1];
    const frac = x - a;
    if (frac < 1e-14) break;
    x = 1 / frac;
  }
  return Math.abs(h1 / k1 - Math.abs(v)) <= 1e-10 * Math.max(1, Math.abs(v)) ? [sgn * h1, k1] : null;
}
