/*
  Utilidades compartidas por los interactivos de m06-l23 (no convexidad, puntos de silla y paisajes benignos).
  Texto y ejes SVG en coordenadas matemáticas, montaje solo en cliente, muestreo aleatorio (normal, gamma, chi),
  espectros de matrices tridiagonales por conteo de Sturm, la ley del semicírculo, autovalores de matrices simétricas
  pequeñas (Jacobi), GD y GD perturbado en la silla f_γ, y la factorización simétrica ‖uuᵀ − M‖².
*/
import { createElement, Fragment, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { usePlot, rng, type Vec2 } from '@/widgets/kit';

/** Redondeo a centésimas para atributos SVG (evita avisos de hidratación). */
export const px = (x: number) => Math.round(x * 100) / 100;
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
export const linspace = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => (n === 1 ? a : a + ((b - a) * i) / (n - 1)));

/** Número con signo menos tipográfico. */
export function num(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return '∞';
  const s = x.toFixed(digits);
  return (/^-0(\.0+)?$/.test(s) ? s.slice(1) : s).replace('-', '−');
}
/** Notación científica compacta: 1.2e−8. */
export function sci(x: number, digits = 1): string {
  if (x === 0) return '0';
  if (!Number.isFinite(x)) return '∞';
  return x.toExponential(digits).replace('e+', 'e').replace('e-', 'e−').replace('-', '−');
}

/* ------------------------------------------------------------------ */
/* Montaje en cliente                                                  */
/* ------------------------------------------------------------------ */

export function useMounted(): boolean {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/** Pinta los hijos solo tras montar (cálculos que podrían diferir entre servidor y navegador). */
export function ClientOnly({ children, minHeight = 0 }: { children: ReactNode; minHeight?: number }) {
  const mounted = useMounted();
  return mounted ? createElement(Fragment, null, children) : createElement('div', { style: { minHeight } });
}

/* ------------------------------------------------------------------ */
/* Texto y ejes                                                        */
/* ------------------------------------------------------------------ */

export function PlotText({ at, children, anchor = 'middle', offset = [0, 0], style }: { at: Vec2; children: string; anchor?: 'start' | 'middle' | 'end'; offset?: Vec2; style?: CSSProperties }) {
  const { sx, sy } = usePlot();
  return createElement(
    'text',
    {
      x: px(sx(at[0]) + offset[0]),
      y: px(sy(at[1]) + offset[1]),
      textAnchor: anchor,
      dominantBaseline: 'middle',
      style: {
        fill: 'var(--ink-2)',
        fontFamily: 'var(--font-sans)',
        fontSize: 12,
        fontWeight: 600,
        fontVariantNumeric: 'tabular-nums',
        paintOrder: 'stroke',
        stroke: 'var(--viz-surface)',
        strokeWidth: 3,
        strokeLinejoin: 'round',
        pointerEvents: 'none',
        ...style,
      },
    },
    children,
  );
}

const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };
export const pow10Label = (e: number) => '10' + String(Math.round(e)).split('').map((c) => SUP[c] ?? c).join('');

export interface Tick {
  v: number;
  label: string;
}

export function decadeTicks(lo: number, hi: number, maxCount = 7): Tick[] {
  const k0 = Math.ceil(lo - 1e-9);
  const k1 = Math.floor(hi + 1e-9);
  const every = Math.max(1, Math.ceil((k1 - k0 + 1) / maxCount));
  const out: Tick[] = [];
  for (let k = k0; k <= k1; k += every) out.push({ v: k, label: pow10Label(k) });
  return out;
}

export function niceTicks(lo: number, hi: number, count = 5, fmt?: (v: number) => string): Tick[] {
  const span = hi - lo || 1;
  const raw = span / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  const step = (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * pow;
  const out: Tick[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) {
    const r = Math.abs(v) < 1e-12 ? 0 : Number(v.toPrecision(6));
    out.push({ v: r, label: fmt ? fmt(r) : String(r).replace('-', '−') });
  }
  return out;
}

/** Rejilla, ejes y marcas propias dentro de un <Plot axes={false} grid={false}>. */
export function AxesGrid({ xTicks, yTicks, xLabel, yLabel }: { xTicks: Tick[]; yTicks: Tick[]; xLabel?: string; yLabel?: string }) {
  const { sx, sy, xDomain, yDomain, overlay } = usePlot();
  const x0 = px(sx(xDomain[0]));
  const x1 = px(sx(xDomain[1]));
  const y0 = px(sy(yDomain[0]));
  const y1 = px(sy(yDomain[1]));
  const lab = (key: string, left: number, top: number, text: string, tx: string, bold = false) =>
    createElement(
      'div',
      {
        key,
        style: {
          position: 'absolute',
          left: px(left),
          top: px(top),
          transform: tx,
          whiteSpace: 'nowrap',
          fontFamily: 'var(--font-sans)',
          fontSize: 11,
          fontWeight: bold ? 600 : 400,
          fontVariantNumeric: 'tabular-nums',
          color: 'var(--viz-text)',
          pointerEvents: 'none',
        } as CSSProperties,
      },
      text,
    );
  const lines = createElement(
    'g',
    { 'aria-hidden': 'true' },
    ...yTicks.map((t) => createElement('line', { key: `y${t.v}`, x1: x0, x2: x1, y1: px(sy(t.v)), y2: px(sy(t.v)), stroke: 'var(--viz-grid)', strokeWidth: 1 })),
    ...xTicks.map((t) => createElement('line', { key: `x${t.v}`, x1: px(sx(t.v)), x2: px(sx(t.v)), y1: y0, y2: y1, stroke: 'var(--viz-grid)', strokeWidth: 1 })),
    createElement('line', { key: 'ax', x1: x0, x2: x1, y1: y0, y2: y0, stroke: 'var(--viz-axis)', strokeWidth: 1.5 }),
    createElement('line', { key: 'ay', x1: x0, x2: x0, y1: y0, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.5 }),
  );
  const labels = overlay
    ? createPortal(
        createElement(
          'div',
          { 'aria-hidden': 'true' },
          ...yTicks.map((t) => lab(`ty${t.v}`, x0 - 6, sy(t.v), t.label, 'translate(-100%, -50%)')),
          ...xTicks.map((t) => lab(`tx${t.v}`, sx(t.v), y0 + 4, t.label, 'translate(-50%, 0)')),
          xLabel ? lab('xl', x1, y0 + 19, xLabel, 'translate(-100%, 0)', true) : null,
          yLabel ? lab('yl', x0 + 6, y1 + 2, yLabel, 'translate(0, 0)', true) : null,
        ),
        overlay,
      )
    : null;
  return createElement(Fragment, null, lines, labels);
}

/* ------------------------------------------------------------------ */
/* Muestreo                                                            */
/* ------------------------------------------------------------------ */

export type Rng = ReturnType<typeof rng>;

/** Gamma(k, 1) por Marsaglia y Tsang (con el truco de potencia para k < 1). */
export function gammaSample(R: Rng, k: number): number {
  if (k < 1) return gammaSample(R, k + 1) * Math.pow(R.uniform() || 1e-12, 1 / k);
  const d = k - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x = 0;
    let v = 0;
    do {
      x = R.normal();
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = R.uniform();
    if (u < 1 - 0.0331 * x ** 4) return d * v;
    if (Math.log(u || 1e-300) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}
/** χ con k grados de libertad. */
export const chiSample = (R: Rng, k: number) => Math.sqrt(2 * gammaSample(R, k / 2));

/** Punto uniforme en la bola de radio r de R^d. */
export function ballSample(R: Rng, d: number, r: number): number[] {
  const z = Array.from({ length: d }, () => R.normal());
  const nz = Math.hypot(...z) || 1;
  const s = (r * Math.pow(R.uniform(), 1 / d)) / nz;
  return z.map((v) => v * s);
}

/* ------------------------------------------------------------------ */
/* Matrices aleatorias                                                 */
/* ------------------------------------------------------------------ */

/**
 * Matriz GOE n×n en forma tridiagonal (Dumitriu y Edelman, β = 1), reescalada para que su espectro llene el
 * semicírculo de radio 2 cuando n crece. Devuelve la diagonal a y la subdiagonal b.
 */
export function goeTridiag(R: Rng, n: number): { a: number[]; b: number[] } {
  const s = Math.sqrt(2 / n);
  const a = Array.from({ length: n }, () => s * R.normal());
  const b = Array.from({ length: n - 1 }, (_, i) => (s * chiSample(R, n - 1 - i)) / Math.SQRT2);
  return { a, b };
}

/** Número de autovalores de la tridiagonal (a, b) menores que σ: pivotes negativos de T − σI (ley de inercia). */
export function sturmCount(a: number[], b: number[], sigma: number): number {
  let cnt = 0;
  let d = 1;
  for (let i = 0; i < a.length; i++) {
    d = a[i] - sigma - (i > 0 ? (b[i - 1] * b[i - 1]) / d : 0);
    if (d === 0) d = 1e-300;
    if (d < 0) cnt++;
  }
  return cnt;
}

/** Función de distribución del semicírculo de radio 2. */
export function semicircleCdf(x: number): number {
  if (x <= -2) return 0;
  if (x >= 2) return 1;
  return 0.5 + (x * Math.sqrt(4 - x * x) / 4 + Math.asin(x / 2)) / Math.PI;
}
export const semicirclePdf = (x: number) => (Math.abs(x) >= 2 ? 0 : Math.sqrt(4 - x * x) / (2 * Math.PI));

/* ------------------------------------------------------------------ */
/* Autovalores de una simétrica pequeña (Jacobi cíclico)               */
/* ------------------------------------------------------------------ */

export function eigSymValues(A0: number[][]): number[] {
  const n = A0.length;
  const A = A0.map((r) => r.slice());
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += A[i][j] * A[i][j];
    if (off < 1e-30) break;
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(A[p][q]) < 1e-300) continue;
        const th = (A[q][q] - A[p][p]) / (2 * A[p][q]);
        const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k++) {
          const akp = A[k][p];
          const akq = A[k][q];
          A[k][p] = c * akp - s * akq;
          A[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < n; k++) {
          const apk = A[p][k];
          const aqk = A[q][k];
          A[p][k] = c * apk - s * aqk;
          A[q][k] = s * apk + c * aqk;
        }
      }
    }
  }
  return A.map((r, i) => r[i]).sort((x, y) => x - y);
}

/* ------------------------------------------------------------------ */
/* La silla f_γ(x, y) = ‖x‖² − γ y² + y⁴/4 (x: coordenadas estables)    */
/* ------------------------------------------------------------------ */

export interface SaddleRun {
  /** coordenada horizontal del dibujo: signo de x₁ por ‖x‖ */
  s: number[];
  y: number[];
  f: number[];
  gn: number[];
  /** iteraciones en las que se perturbó */
  kicks: number[];
  /** primera iteración con |y| ≥ √γ, o null */
  escape: number | null;
}

export const saddleF = (xs2: number, y: number, gam: number) => xs2 - gam * y * y + (y * y * y * y) / 4;

/**
 * GD (radius = 0) o GD perturbado (Jin et al., 2017) en dimensión d = dim(x) + 1, desde x = (x0, 0, ..., 0), y = y0.
 * Perturba con un punto uniforme de la bola de radio `radius` cuando ‖∇f‖ ≤ gThresh y han pasado tWait pasos.
 */
export function runSaddle(opts: { d: number; x0: number; y0: number; gam: number; eta: number; radius: number; gThresh: number; tWait: number; K: number; seed: number }): SaddleRun {
  const { d, x0, y0, gam, eta, radius, gThresh, tWait, K, seed } = opts;
  const R = rng(seed);
  const x = new Array(d - 1).fill(0);
  x[0] = x0;
  let y = y0;
  let last = -1e9;
  const out: SaddleRun = { s: [], y: [], f: [], gn: [], kicks: [], escape: null };
  const thr = Math.sqrt(gam);
  for (let k = 0; k <= K; k++) {
    let xs2 = 0;
    for (const v of x) xs2 += v * v;
    let gy = -2 * gam * y + y * y * y;
    let gn = Math.sqrt(4 * xs2 + gy * gy);
    if (radius > 0 && gn <= gThresh && k - last >= tWait) {
      const z = ballSample(R, d, radius);
      for (let i = 0; i < d - 1; i++) x[i] += z[i];
      y += z[d - 1];
      last = k;
      out.kicks.push(k);
      xs2 = 0;
      for (const v of x) xs2 += v * v;
      gy = -2 * gam * y + y * y * y;
      gn = Math.sqrt(4 * xs2 + gy * gy);
    }
    out.s.push((x[0] < 0 ? -1 : 1) * Math.sqrt(xs2));
    out.y.push(y);
    out.f.push(saddleF(xs2, y, gam));
    out.gn.push(gn);
    if (out.escape === null && Math.abs(y) >= thr) out.escape = k;
    for (let i = 0; i < d - 1; i++) x[i] -= eta * 2 * x[i];
    y -= eta * gy;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Factorización simétrica de rango uno en R²                          */
/* ------------------------------------------------------------------ */

export interface Sym2 {
  a: number;
  b: number;
  c: number; // M = [[a, b], [b, c]]
}
export function symFromEig(l1: number, l2: number, th: number): Sym2 {
  const cs = Math.cos(th);
  const sn = Math.sin(th);
  return { a: l1 * cs * cs + l2 * sn * sn, b: (l1 - l2) * cs * sn, c: l1 * sn * sn + l2 * cs * cs };
}
export const factF = (M: Sym2, u: number, v: number) => {
  const r = u * u + v * v;
  return r * r - 2 * (M.a * u * u + 2 * M.b * u * v + M.c * v * v) + M.a * M.a + 2 * M.b * M.b + M.c * M.c;
};
export const factGrad = (M: Sym2, u: number, v: number): Vec2 => {
  const r = u * u + v * v;
  return [4 * r * u - 4 * (M.a * u + M.b * v), 4 * r * v - 4 * (M.b * u + M.c * v)];
};
/** Autovalores del hessiano 4‖u‖²I + 8uuᵀ − 4M, de menor a mayor. */
export function factHessEig(M: Sym2, u: number, v: number): [number, number] {
  const r = u * u + v * v;
  const h11 = 4 * r + 8 * u * u - 4 * M.a;
  const h12 = 8 * u * v - 4 * M.b;
  const h22 = 4 * r + 8 * v * v - 4 * M.c;
  const m = (h11 + h22) / 2;
  const q = Math.hypot((h11 - h22) / 2, h12);
  return [m - q, m + q];
}
