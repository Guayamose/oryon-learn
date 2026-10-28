import { svd2, type Mat2, type Vec2 } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/** Número en TeX con decimales fijos (el signo menos de TeX ya es tipográfico). */
export function tn(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return '\\infty';
  return Math.abs(x) < 0.5 * 10 ** -digits ? (0).toFixed(digits) : x.toFixed(digits);
}

/** Matriz en TeX (bmatrix). */
export function texM(m: number[][], digits = 2): string {
  return `\\begin{bmatrix} ${m.map((r) => r.map((v) => tn(v, digits)).join(' & ')).join(' \\\\ ')} \\end{bmatrix}`;
}

/** Par (x, y) para lecturas de texto con el signo menos tipográfico. */
export function pair(v: Vec2, digits = 2): string {
  const f = (x: number) => (Math.abs(x) < 0.5 * 10 ** -digits ? (0).toFixed(digits) : x.toFixed(digits)).replace('-', '−');
  return `(${f(v[0])}, ${f(v[1])})`;
}

/** Número con signo menos tipográfico; notación científica si es muy pequeño o muy grande. */
export function sci(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return '∞';
  const a = Math.abs(x);
  const s = a !== 0 && (a < 1e-2 || a >= 1e4) ? x.toExponential(1).replace('e', '·10^').replace('^+', '^') : x.toFixed(digits);
  return s.replace(/-/g, '−');
}

/** Número con decimales fijos y signo menos tipográfico. */
export function fmtSigned(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  const s = Math.abs(x) < 0.5 * 10 ** -digits ? (0).toFixed(digits) : x.toFixed(digits);
  return s.replace('-', '−');
}

/* ------------------------------------------------------------------ */
/* Álgebra 2×2                                                       */
/* ------------------------------------------------------------------ */

export const det = (m: Mat2) => m[0][0] * m[1][1] - m[0][1] * m[1][0];
export const mv = (m: Mat2, v: Vec2): Vec2 => [m[0][0] * v[0] + m[0][1] * v[1], m[1][0] * v[0] + m[1][1] * v[1]];
export const mm = (a: Mat2, b: Mat2): Mat2 => [
  [a[0][0] * b[0][0] + a[0][1] * b[1][0], a[0][0] * b[0][1] + a[0][1] * b[1][1]],
  [a[1][0] * b[0][0] + a[1][1] * b[1][0], a[1][0] * b[0][1] + a[1][1] * b[1][1]],
];
export const diag = (d1: number, d2: number): Mat2 => [
  [d1, 0],
  [0, d2],
];
/** norma espectral (valor singular mayor) */
export const spec = (m: Mat2) => svd2(m).s[0];
export const col = (m: Mat2, j: 0 | 1): Vec2 => [m[0][j], m[1][j]];

/** Puntos de la elipse c + s·M·(cos φ, sin φ): imagen del círculo unidad por M, escalada por s. */
export function ellipse(M: Mat2, c: Vec2 = [0, 0], s = 1, n = 120): Vec2[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = (2 * Math.PI * i) / n;
    const w = mv(M, [Math.cos(a), Math.sin(a)]);
    return [c[0] + s * w[0], c[1] + s * w[1]] as Vec2;
  });
}

export const circle = (r: number, c: Vec2 = [0, 0], n = 120): Vec2[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = (2 * Math.PI * i) / n;
    return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)] as Vec2;
  });

/** Área con signo de un polígono cerrado (fórmula del cordón de zapato). */
export function signedArea(pts: Vec2[]): number {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    s += p[0] * q[1] - q[0] * p[1];
  }
  return s / 2;
}

/* ------------------------------------------------------------------ */
/* Aplicaciones de R² en R² con su jacobiano analítico                  */
/* ------------------------------------------------------------------ */

export interface PlaneMap {
  f: (p: Vec2) => Vec2;
  J: (p: Vec2) => Mat2;
}

export const polarMap: PlaneMap = {
  f: ([r, t]) => [r * Math.cos(t), r * Math.sin(t)],
  J: ([r, t]) => [
    [Math.cos(t), -r * Math.sin(t)],
    [Math.sin(t), r * Math.cos(t)],
  ],
};

export const squareMap: PlaneMap = {
  f: ([x, y]) => [x * x - y * y, 2 * x * y],
  J: ([x, y]) => [
    [2 * x, -2 * y],
    [2 * y, 2 * x],
  ],
};

export const waveMap = (A: number): PlaneMap => ({
  f: ([x, y]) => [x + A * Math.sin(y), y + A * Math.sin(x)],
  J: ([x, y]) => [
    [1, A * Math.cos(y)],
    [A * Math.cos(x), 1],
  ],
});

export const LAYER_W: Mat2 = [
  [1.4, 0.6],
  [-0.5, 1.2],
];
export const LAYER_B: Vec2 = [0.2, -0.1];

export const layerMap: PlaneMap = {
  f: (p) => {
    const z = mv(LAYER_W, p);
    return [Math.tanh(z[0] + LAYER_B[0]), Math.tanh(z[1] + LAYER_B[1])];
  },
  J: (p) => {
    const z = mv(LAYER_W, p);
    const d1 = 1 - Math.tanh(z[0] + LAYER_B[0]) ** 2;
    const d2 = 1 - Math.tanh(z[1] + LAYER_B[1]) ** 2;
    return mm(diag(d1, d2), LAYER_W);
  },
};

/**
 * Preimagen aproximada de q cerca de a0 por Newton amortiguado (con mínimos cuadrados regularizados
 * si el jacobiano es casi singular). Sirve para arrastrar f(a) en la vista de la imagen.
 */
export function pullBack(map: PlaneMap, a0: Vec2, q: Vec2, box: [[number, number], [number, number]]): Vec2 {
  let a: Vec2 = [a0[0], a0[1]];
  for (let it = 0; it < 12; it++) {
    const r = map.f(a);
    const e: Vec2 = [q[0] - r[0], q[1] - r[1]];
    if (Math.hypot(e[0], e[1]) < 1e-7) break;
    const J = map.J(a);
    // (JᵀJ + λI)⁻¹ Jᵀ e
    const lam = 1e-3;
    const jtj: Mat2 = [
      [J[0][0] ** 2 + J[1][0] ** 2 + lam, J[0][0] * J[0][1] + J[1][0] * J[1][1]],
      [J[0][0] * J[0][1] + J[1][0] * J[1][1], J[0][1] ** 2 + J[1][1] ** 2 + lam],
    ];
    const g: Vec2 = [J[0][0] * e[0] + J[1][0] * e[1], J[0][1] * e[0] + J[1][1] * e[1]];
    const d = det(jtj);
    let s: Vec2 = [(jtj[1][1] * g[0] - jtj[0][1] * g[1]) / d, (-jtj[1][0] * g[0] + jtj[0][0] * g[1]) / d];
    const ns = Math.hypot(s[0], s[1]);
    const maxStep = 0.35 * Math.max(box[0][1] - box[0][0], box[1][1] - box[1][0]) * 0.25;
    if (ns > maxStep) s = [(s[0] * maxStep) / ns, (s[1] * maxStep) / ns];
    a = [Math.min(box[0][1], Math.max(box[0][0], a[0] + s[0])), Math.min(box[1][1], Math.max(box[1][0], a[1] + s[1]))];
  }
  return a;
}

/* ------------------------------------------------------------------ */
/* Red 2 → 2 → 2: y = W₂ tanh(W₁x + b₁)                                */
/* ------------------------------------------------------------------ */

export function mlpJacobian(W1: Mat2, b1: Vec2, W2: Mat2, x: Vec2): Mat2 {
  const z = mv(W1, x);
  const d1 = 1 - Math.tanh(z[0] + b1[0]) ** 2;
  const d2 = 1 - Math.tanh(z[1] + b1[1]) ** 2;
  return mm(mm(W2, diag(d1, d2)), W1);
}

/**
 * Constante de Lipschitz exacta (en norma 2) de x ↦ W₂ tanh(W₁x + b₁) + b₂.
 * Si W₁ es invertible, los factores tanh'(z) recorren todo (0, 1]², y como D ↦ ‖W₂DW₁‖ es convexa,
 * el supremo está en un vértice del cuadrado: D = I, diag(1, 0) o diag(0, 1).
 * Si W₁ es singular, z recorre una recta (o un punto) y se maximiza a lo largo de ella.
 */
export function mlpLipschitz(W1: Mat2, b1: Vec2, W2: Mat2): { L: number; where: 'I' | 'e1' | 'e2' | 'recta' } {
  if (Math.abs(det(W1)) > 1e-9) {
    const c = [spec(mm(W2, W1)), spec(mm(mm(W2, diag(1, 0)), W1)), spec(mm(mm(W2, diag(0, 1)), W1))];
    const k = c.indexOf(Math.max(...c));
    return { L: c[k], where: (['I', 'e1', 'e2'] as const)[k] };
  }
  // rango ≤ 1: z = W₁x + b₁ recorre b₁ + span(columna no nula de W₁)
  const c0 = col(W1, 0);
  const c1 = col(W1, 1);
  const dir = Math.hypot(...c0) >= Math.hypot(...c1) ? c0 : c1;
  let L = 0;
  for (let i = 0; i <= 4000; i++) {
    const s = -40 + (80 * i) / 4000;
    const z: Vec2 = [b1[0] + s * dir[0], b1[1] + s * dir[1]];
    const D = diag(1 - Math.tanh(z[0]) ** 2, 1 - Math.tanh(z[1]) ** 2);
    L = Math.max(L, spec(mm(mm(W2, D), W1)));
  }
  return { L, where: 'recta' };
}

/** Interpola una rampa de colores (hex) en u ∈ [0, 1]. */
export function rampColor(ramp: string[], u: number): string {
  const t = Math.min(1, Math.max(0, u)) * (ramp.length - 1);
  const k = Math.min(ramp.length - 2, Math.floor(t));
  const f = t - k;
  const p = (h: string) => {
    const s = h.replace('#', '');
    return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
  };
  const a = p(ramp[k]);
  const b = p(ramp[k + 1]);
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * f)}, ${Math.round(a[1] + (b[1] - a[1]) * f)}, ${Math.round(a[2] + (b[2] - a[2]) * f)})`;
}
