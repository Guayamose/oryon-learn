/*
  Utilidades compartidas por los interactivos de m04-l18 (teorema central del límite).
  Contiene: un marco SVG con ejes lineales o logarítmicos (el kit solo dibuja ejes dentro del plano), marcas, caminos SVG,
  la normal estándar (densidad y distribución), una FFT, las distribuciones base de la convolución repetida con la
  distancia de Kolmogorov exacta a la normal, una aritmética compleja mínima, la función característica de las leyes
  usadas, la inversión numérica de funciones características y los muestreadores de las simulaciones.
  Todo es determinista (semillas) y sin dependencias fuera del kit.
*/
import { createElement as h, useId, type CSSProperties, type ReactNode } from 'react';

export { useNarrow, useWidth, r2, num, rng, clamp, range, pct } from '@/widgets/kit';

const p2 = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Estilos comunes de panel                                            */
/* ------------------------------------------------------------------ */

export const panelTitle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ink-2)',
  margin: '0.1rem 0 0.2rem 0.25rem',
  lineHeight: 1.35,
};

export const twoCols = (narrow: boolean, left = 1.25): CSSProperties => ({
  display: 'grid',
  gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : `minmax(0, ${left}fr) minmax(0, 1fr)`,
  gap: '0.6rem 1.1rem',
});

/* ------------------------------------------------------------------ */
/* Escalas, marcas y formato                                           */
/* ------------------------------------------------------------------ */

export type Scale = (v: number) => number;

/** Escala afín de [d0, d1] a [p0, p1]. */
export const scaleOf =
  (d0: number, d1: number, p0: number, p1: number): Scale =>
  (v) =>
    p2(p0 + ((v - d0) / (d1 - d0)) * (p1 - p0));

export interface Tick {
  v: number;
  label?: string;
  minor?: boolean;
}

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
export const supNum = (k: number) =>
  String(Math.abs(k))
    .split('')
    .map((c) => SUP[Number(c)])
    .join('')
    .replace(/^/, k < 0 ? '⁻' : '');

/** Etiqueta de 10^k: «1», «10», «100», «0.1», «0.01» y, fuera de ese rango, «10⁵». */
export const pow10Label = (k: number) => (k >= 0 && k <= 3 ? String(10 ** k) : k < 0 && k >= -3 ? String(10 ** k) : `10${supNum(k)}`);

/** Marcas de un eje logarítmico (en unidades de log10) entre lo y hi: mayores en los enteros, menores en 2..9. */
export function logTicks(lo: number, hi: number, minor = true): Tick[] {
  const out: Tick[] = [];
  for (let k = Math.floor(lo); k <= Math.ceil(hi); k++) {
    if (k >= lo - 1e-9 && k <= hi + 1e-9) out.push({ v: k, label: pow10Label(k) });
    if (minor)
      for (let m = 2; m <= 9; m++) {
        const v = k + Math.log10(m);
        if (v > lo && v < hi) out.push({ v, minor: true });
      }
  }
  return out;
}

const fmtTick = (v: number) => {
  const r = Math.abs(v) < 1e-9 ? 0 : Number(v.toPrecision(6));
  const s = String(r);
  return s.startsWith('-') ? `−${s.slice(1)}` : s;
};

/** Marcas lineales «bonitas» entre lo y hi (unas `target`). */
export function linearTicks(lo: number, hi: number, target = 5): Tick[] {
  const raw = (hi - lo) / target;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  const step = (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * pow;
  const out: Tick[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push({ v: Number(v.toPrecision(10)), label: fmtTick(v) });
  return out;
}

/* ------------------------------------------------------------------ */
/* Marco SVG con ejes                                                  */
/* ------------------------------------------------------------------ */

export interface Margin {
  l: number;
  r: number;
  t: number;
  b: number;
}

export interface FrameProps {
  width: number;
  height: number;
  m: Margin;
  sx: Scale;
  sy: Scale;
  xTicks: Tick[];
  yTicks: Tick[];
  xLabel?: string;
  yLabel?: string;
  ariaLabel: string;
  children?: ReactNode;
}

const TXT: CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' };

/** Marco con rejilla, ejes y marcas; los hijos se recortan al área interior. */
export function Frame({ width, height, m, sx, sy, xTicks, yTicks, xLabel, yLabel, ariaLabel, children }: FrameProps) {
  const id = useId().replace(/:/g, '');
  const x0 = m.l;
  const x1 = width - m.r;
  const y0 = m.t;
  const y1 = height - m.b;
  return h(
    'svg',
    { viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', 'aria-label': ariaLabel, style: { display: 'block', maxWidth: '100%' } },
    h('defs', null, h('clipPath', { id }, h('rect', { x: x0, y: y0, width: Math.max(1, x1 - x0), height: Math.max(1, y1 - y0) }))),
    h(
      'g',
      { 'aria-hidden': true },
      ...xTicks.map((t, i) => h('line', { key: `gx${i}`, x1: sx(t.v), x2: sx(t.v), y1: y0, y2: y1, stroke: 'var(--viz-grid)', strokeWidth: t.minor ? 0.5 : 1, opacity: t.minor ? 0.7 : 1 })),
      ...yTicks.map((t, i) => h('line', { key: `gy${i}`, y1: sy(t.v), y2: sy(t.v), x1: x0, x2: x1, stroke: 'var(--viz-grid)', strokeWidth: t.minor ? 0.5 : 1, opacity: t.minor ? 0.7 : 1 })),
      h('line', { x1: x0, x2: x1, y1: y1, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }),
      h('line', { x1: x0, x2: x0, y1: y0, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }),
      ...xTicks.filter((t) => t.label).map((t, i) => h('text', { key: `tx${i}`, x: sx(t.v), y: y1 + 15, textAnchor: 'middle', style: TXT }, t.label)),
      ...yTicks.filter((t) => t.label).map((t, i) => h('text', { key: `ty${i}`, x: x0 - 6, y: p2(sy(t.v) + 3.8), textAnchor: 'end', style: TXT }, t.label)),
      xLabel ? h('text', { x: p2((x0 + x1) / 2), y: height - 5, textAnchor: 'middle', style: { ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' } }, xLabel) : null,
      yLabel ? h('text', { x: x0, y: 11, textAnchor: 'start', style: { ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' } }, yLabel) : null,
    ),
    h('g', { clipPath: `url(#${id})` }, children),
  );
}

/** Texto SVG con halo del color de fondo, para rótulos sobre curvas. */
export function SvgText({ x, y, children, anchor = 'start', color = 'var(--ink-2)', size = 11, weight = 600 }: { x: number; y: number; children: ReactNode; anchor?: 'start' | 'middle' | 'end'; color?: string; size?: number; weight?: number }) {
  return h(
    'text',
    {
      x: p2(x),
      y: p2(y),
      textAnchor: anchor,
      style: { ...TXT, fontSize: size, fontWeight: weight, fill: color, paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3, strokeLinejoin: 'round', pointerEvents: 'none' },
    },
    children,
  );
}

/* ------------------------------------------------------------------ */
/* Caminos SVG                                                         */
/* ------------------------------------------------------------------ */

const PX_LIM = 5000;
const cy = (y: number) => Math.max(-PX_LIM, Math.min(PX_LIM, y));

/** Polilínea con los puntos ya en coordenadas de datos; salta los no finitos. */
export function linePath(xs: ArrayLike<number>, ys: ArrayLike<number>, sx: Scale, sy: Scale): string {
  let d = '';
  let pen = false;
  for (let i = 0; i < xs.length; i++) {
    const y = ys[i];
    if (!Number.isFinite(y) || !Number.isFinite(xs[i])) {
      pen = false;
      continue;
    }
    d += `${pen ? 'L' : 'M'}${sx(xs[i])},${cy(sy(y))}`;
    pen = true;
  }
  return d;
}

/** Área bajo una curva hasta la línea y = base. */
export function areaPath(xs: ArrayLike<number>, ys: ArrayLike<number>, base: number, sx: Scale, sy: Scale): string {
  const n = xs.length;
  if (!n) return '';
  let d = `M${sx(xs[0])},${sy(base)}`;
  for (let i = 0; i < n; i++) d += `L${sx(xs[i])},${cy(sy(ys[i]))}`;
  return d + `L${sx(xs[n - 1])},${sy(base)}Z`;
}

/* ------------------------------------------------------------------ */
/* Normal estándar                                                     */
/* ------------------------------------------------------------------ */

export const SQ2PI = Math.sqrt(2 * Math.PI);
export const phi = (x: number) => Math.exp(-0.5 * x * x) / SQ2PI;

/** erfc con error relativo inferior a 1.2e-7 (Numerical Recipes, erfcc). */
function erfc(x: number): number {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const r =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))),
    );
  return x >= 0 ? r : 2 - r;
}
/** Función de distribución de la normal estándar. */
export const Phi = (x: number) => 0.5 * erfc(-x / Math.SQRT2);

/** Cuantil de la normal estándar (algoritmo de Acklam, error relativo ~1e-9). */
export function qnorm(p: number): number {
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425;
  if (p < pl) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - pl) return -qnorm(1 - p);
  const q = p - 0.5;
  const r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

/* ------------------------------------------------------------------ */
/* FFT radix-2 y aritmética compleja mínima                            */
/* ------------------------------------------------------------------ */

/** FFT in situ (N potencia de 2). inverse = true calcula la inversa SIN dividir por N. */
export function fft(re: Float64Array, im: Float64Array, inverse = false) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inverse ? 2 : -2) * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    const half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < half; k++) {
        const a = i + k;
        const b = a + half;
        const xr = re[b] * cr - im[b] * ci;
        const xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr;
        im[b] = im[a] - xi;
        re[a] += xr;
        im[a] += xi;
        const nr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = nr;
      }
    }
  }
}

export type Cx = [number, number];
export const cmul = (a: Cx, b: Cx): Cx => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
export const cexp = (a: Cx): Cx => {
  const e = Math.exp(a[0]);
  return [e * Math.cos(a[1]), e * Math.sin(a[1])];
};
/** z^n con n real positivo, por forma polar (módulo y argumento acumulado). */
export const cpow = (a: Cx, n: number): Cx => {
  const r = Math.hypot(a[0], a[1]);
  if (r === 0) return [0, 0];
  const th = Math.atan2(a[1], a[0]) * n;
  const m = r ** n;
  return [m * Math.cos(th), m * Math.sin(th)];
};

/* ------------------------------------------------------------------ */
/* Distribuciones base de la convolución repetida                      */
/* ------------------------------------------------------------------ */

export type BaseKey = 'unif' | 'exp' | 'bern' | 'bimodal' | 'pareto';

interface LatticeSpec {
  /** paso de la red en unidades de X */
  h: number;
  /** tamaño de la FFT */
  N: number;
  /** masas en los índices enteros j (valor j·h) */
  idx: number[];
  mass: number[];
}

export interface MorphBase {
  key: BaseKey;
  label: string;
  /** descripción corta para la lectura */
  mean: number | null;
  sd: number | null;
  /** asimetría γ = E[(X−μ)³]/σ³ (null si no existe) */
  skew: number | null;
  /** ρ/σ³ con ρ = E|X−μ|³ (null si es infinito) */
  rho3: number | null;
  lattice: boolean;
  /** el tercer momento absoluto no es finito: no hay cota de Berry-Esseen */
  heavy: boolean;
  spec: () => LatticeSpec;
}

const BE_C = 0.4748; // Shevtsova (2011), caso iid
export const BERRY_ESSEEN_C = BE_C;

function cellMasses(cdf: (x: number) => number, hh: number, jmin: number, jmax: number): LatticeSpec['mass'] {
  const m: number[] = [];
  for (let j = jmin; j <= jmax; j++) m.push(cdf((j + 0.5) * hh) - cdf((j - 0.5) * hh));
  return m;
}
const seq = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

const UNIF_H = 0.0115;
const EXP_H = 0.04;
const PAR_H = 0.1;

const BIMODAL = [0.38, 0.12, 0, 0, 0.05, 0.1, 0.35];
const bimMean = BIMODAL.reduce((s, p, k) => s + k * p, 0);
const bimVar = BIMODAL.reduce((s, p, k) => s + (k - bimMean) ** 2 * p, 0);
const bimSkew = BIMODAL.reduce((s, p, k) => s + (k - bimMean) ** 3 * p, 0) / bimVar ** 1.5;
const bimRho3 = BIMODAL.reduce((s, p, k) => s + Math.abs(k - bimMean) ** 3 * p, 0) / bimVar ** 1.5;

const BERN_P = 0.05;
const bernSd = Math.sqrt(BERN_P * (1 - BERN_P));

export const MORPH_BASES: Record<BaseKey, MorphBase> = {
  unif: {
    key: 'unif',
    label: 'Uniforme(0, 1)',
    mean: 0.5,
    sd: Math.sqrt(1 / 12),
    skew: 0,
    rho3: 1 / 32 / (1 / 12) ** 1.5,
    lattice: false,
    heavy: false,
    spec: () => {
      const jmax = Math.ceil(1 / UNIF_H);
      return { h: UNIF_H, N: 16384, idx: seq(0, jmax), mass: cellMasses((x) => Math.min(1, Math.max(0, x)), UNIF_H, 0, jmax) };
    },
  },
  exp: {
    key: 'exp',
    label: 'Exponencial(1)',
    mean: 1,
    sd: 1,
    skew: 2,
    rho3: 12 / Math.E - 2, // E|X−1|³ para X ~ Exp(1) (≈ 2.4146)
    lattice: false,
    heavy: false,
    spec: () => {
      const jmax = Math.ceil(40 / EXP_H);
      return { h: EXP_H, N: 16384, idx: seq(0, jmax), mass: cellMasses((x) => (x <= 0 ? 0 : 1 - Math.exp(-x)), EXP_H, 0, jmax) };
    },
  },
  bern: {
    key: 'bern',
    label: 'Bernoulli(0.05)',
    mean: BERN_P,
    sd: bernSd,
    skew: (1 - 2 * BERN_P) / bernSd,
    rho3: ((1 - BERN_P) ** 2 + BERN_P ** 2) / bernSd,
    lattice: true,
    heavy: false,
    spec: () => ({ h: 1, N: 2048, idx: [0, 1], mass: [1 - BERN_P, BERN_P] }),
  },
  bimodal: {
    key: 'bimodal',
    label: 'Bimodal discreta',
    mean: bimMean,
    sd: Math.sqrt(bimVar),
    skew: bimSkew,
    rho3: bimRho3,
    lattice: true,
    heavy: false,
    spec: () => ({ h: 1, N: 4096, idx: seq(0, 6), mass: BIMODAL.slice() }),
  },
  pareto: {
    key: 'pareto',
    label: 'Pareto α = 1.5',
    mean: 3,
    sd: null,
    skew: null,
    rho3: null,
    lattice: false,
    heavy: true,
    spec: () => {
      const jmax = Math.ceil(3200 / PAR_H);
      const mass = cellMasses((x) => (x <= 1 ? 0 : 1 - x ** -1.5), PAR_H, 10, jmax);
      const tot = mass.reduce((a, b) => a + b, 0);
      return { h: PAR_H, N: 65536, idx: seq(10, jmax), mass: mass.map((m) => m / tot) };
    },
  },
};
interface Prepared {
  spec: LatticeSpec;
  fre: Float64Array;
  fim: Float64Array;
  /** media y desviación típica de la red (en unidades de X), tras centrar */
  shift: number;
  meanIdx: number;
  sdL: number;
  /** posiciones centradas de la red */
  idxC: number[];
}
const PREP = new Map<BaseKey, Prepared>();

function prepare(base: MorphBase): Prepared {
  const hit = PREP.get(base.key);
  if (hit) return hit;
  const spec = base.spec();
  const { N, idx, mass, h: hh } = spec;
  let m1 = 0;
  for (let i = 0; i < idx.length; i++) m1 += idx[i] * mass[i];
  const shift = Math.round(m1);
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  let mean = 0;
  let v = 0;
  for (let i = 0; i < idx.length; i++) {
    const j = idx[i] - shift;
    re[((j % N) + N) % N] += mass[i];
    mean += j * mass[i];
  }
  for (let i = 0; i < idx.length; i++) v += (idx[i] - shift - mean) ** 2 * mass[i];
  fft(re, im, false);
  const out: Prepared = { spec, fre: re, fim: im, shift, meanIdx: mean, sdL: Math.sqrt(v) * hh, idxC: idx.map((j) => j - shift) };
  PREP.set(base.key, out);
  return out;
}

export interface SumLaw {
  /** abscisas estandarizadas z (solo la ventana |z| ≤ 5) */
  z: Float64Array;
  /** densidad de S_n estandarizada en cada z (masa/anchura de celda) */
  dens: Float64Array;
  /** F_n(z) y F_n(z−) (límite por la izquierda), por celdas */
  cdf: Float64Array;
  /** anchura de la celda en unidades de z */
  dz: number;
  /** distancia de Kolmogorov a la normal estándar */
  ks: number;
  /** escala y centro usados para estandarizar (para Pareto, robustos) */
  robust: boolean;
}

/**
 * Ley exacta (salvo discretización) de la suma de n copias, estandarizada: convolución repetida por FFT.
 * Para bases con varianza se usa la media y la desviación típica; para Pareto, la mediana y el rango intercuartílico
 * (no hay σ), de modo que la distancia a N(0,1) mide solo la forma.
 */
export function sumLaw(base: MorphBase, n: number): SumLaw {
  const P = prepare(base);
  const { N, h: hh } = P.spec;
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  for (let k = 0; k < N; k++) {
    const a = P.fre[k];
    const b = P.fim[k];
    const r = Math.hypot(a, b);
    if (r === 0) continue;
    const th = Math.atan2(b, a) * n;
    const m = r ** n;
    re[k] = m * Math.cos(th);
    im[k] = m * Math.sin(th);
  }
  fft(re, im, true);
  // densidad en la red, reordenada de −N/2 a N/2−1
  const q = new Float64Array(N);
  let tot = 0;
  for (let k = 0; k < N; k++) {
    const j = k >= N / 2 ? k - N : k;
    const v = Math.max(0, re[k] / N);
    q[j + N / 2] = v;
    tot += v;
  }
  for (let k = 0; k < N; k++) q[k] /= tot;
  const cdf = new Float64Array(N);
  let c = 0;
  for (let k = 0; k < N; k++) {
    c += q[k];
    cdf[k] = c;
  }
  let center: number;
  let scale: number;
  const robust = base.heavy;
  if (!robust) {
    center = n * P.meanIdx * hh;
    scale = P.sdL * Math.sqrt(n);
  } else {
    const qt = (p: number) => {
      let k = 0;
      while (k < N - 1 && cdf[k] < p) k++;
      const lo = k > 0 ? cdf[k - 1] : 0;
      const f = cdf[k] > lo ? (p - lo) / (cdf[k] - lo) : 0;
      return (k - N / 2 - 0.5 + f) * hh; // interpolación dentro de la celda
    };
    center = qt(0.5);
    scale = (qt(0.75) - qt(0.25)) / 1.3489795;
  }
  const dz = hh / scale;
  // Kolmogorov sobre todo el soporte
  let ks = 0;
  const lat = base.lattice;
  const zOf = (k: number) => ((k - N / 2) * hh - center) / scale;
  for (let k = 0; k < N; k++) {
    if (!lat) {
      const d = Math.abs(cdf[k] - Phi(zOf(k) + dz / 2));
      if (d > ks) ks = d;
    } else {
      const g = Phi(zOf(k));
      const d1 = Math.abs(cdf[k] - g);
      const d2 = Math.abs(cdf[k] - q[k] - g);
      if (d1 > ks) ks = d1;
      if (d2 > ks) ks = d2;
    }
  }
  // ventana |z| ≤ 5
  const k0 = Math.max(0, Math.floor((center - 5 * scale) / hh) + N / 2 - 1);
  const k1 = Math.min(N - 1, Math.ceil((center + 5 * scale) / hh) + N / 2 + 1);
  const L = k1 - k0 + 1;
  const z = new Float64Array(L);
  const dens = new Float64Array(L);
  const cd = new Float64Array(L);
  for (let i = 0; i < L; i++) {
    const k = k0 + i;
    z[i] = zOf(k);
    dens[i] = q[k] / dz;
    cd[i] = cdf[k];
  }
  return { z, dens, cdf: cd, dz, ks, robust };
}

/** Valores de n de los interactivos de convolución. */
export const MORPH_NS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 150, 200, 300, 400];

/* ------------------------------------------------------------------ */
/* Funciones características de las leyes estandarizadas               */
/* ------------------------------------------------------------------ */

export type CfKey = 'unif' | 'exp' | 'bern' | 'laplace' | 't3' | 'cauchy';

export interface CfLaw {
  key: CfKey;
  label: string;
  /** función característica de (X − μ)/σ (o de X si no hay varianza) en s */
  phi: (s: number) => Cx;
  skew: number | null;
  /** exponente k del primer término de Taylor que no es el cuadrático (3 si γ ≠ 0, 4 si simétrica) */
  note: string;
}

const sinc = (x: number) => (Math.abs(x) < 1e-8 ? 1 : Math.sin(x) / x);

export const CF_LAWS: Record<CfKey, CfLaw> = {
  unif: {
    key: 'unif',
    label: 'Uniforme',
    phi: (s) => [sinc(Math.sqrt(3) * s), 0],
    skew: 0,
    note: 'simétrica: el primer término tras la parábola es de orden 4',
  },
  exp: {
    key: 'exp',
    label: 'Exponencial',
    // (E − 1) estandarizada: e^{−is}/(1 − is)
    phi: (s) => {
      const d = 1 + s * s;
      const a = 1 / d; // 1/(1 − is) = (1 + is)/(1 + s²)
      const q: Cx = [a, s * a];
      return cmul([Math.cos(-s), Math.sin(-s)], q);
    },
    skew: 2,
    note: 'asimétrica (γ = 2): el término cúbico es imaginario',
  },
  bern: {
    key: 'bern',
    label: 'Bernoulli(0.05)',
    // (B − p)/σ: e^{−ips/σ}(1 − p + p e^{is/σ})
    phi: (s) => {
      const p = BERN_P;
      const sg = bernSd;
      const u = s / sg;
      const a: Cx = [Math.cos(-p * u), Math.sin(-p * u)];
      const b: Cx = [1 - p + p * Math.cos(u), p * Math.sin(u)];
      return cmul(a, b);
    },
    skew: (1 - 2 * BERN_P) / bernSd,
    note: 'muy asimétrica (γ ≈ 4.13) y de red: φ es periódica, no tiende a 0',
  },
  laplace: {
    key: 'laplace',
    label: 'Laplace',
    // Laplace(0, 1/√2) estandarizada: 1/(1 + s²/2)
    phi: (s) => [1 / (1 + (s * s) / 2), 0],
    skew: 0,
    note: 'simétrica, con colas exponenciales',
  },
  t3: {
    key: 't3',
    label: 't de Student (3 g. l.)',
    // t3 tiene φ(t) = (1 + √3|t|) e^{−√3|t|}; t3/√3 (varianza 1) tiene φ(s) = (1 + |s|) e^{−|s|}
    phi: (s) => {
      const a = Math.abs(s);
      return [(1 + a) * Math.exp(-a), 0];
    },
    skew: 0,
    // (1 + |s|)e^{−|s|} = 1 − s²/2 + |s|³/3 + O(s⁴): término cúbico real y no derivable (E|X|³ = ∞)
    note: 'varianza finita pero E|X|³ = ∞: el término cúbico es |t|³/3, con valor absoluto',
  },
  cauchy: {
    key: 'cauchy',
    label: 'Cauchy',
    phi: (s) => [Math.exp(-Math.abs(s)), 0],
    skew: null,
    note: 'sin varianza: φ(t) = e^{−|t|}, no derivable en 0',
  },
};

/** φ(t/√n)^n de la ley estandarizada. Para Cauchy no hay σ y se usa la misma escala √n (por eso no converge). */
export function cfSum(law: CfLaw, n: number, t: number): Cx {
  const s = t / Math.sqrt(n);
  const z = law.phi(s);
  return cpow(z, n);
}

/* ------------------------------------------------------------------ */
/* Inversión numérica de funciones características                     */
/* ------------------------------------------------------------------ */

/**
 * Densidad f(x) = (1/π) ∫₀^T Re[e^{−itx} φ(t)] dt (regla del trapecio) y distribución
 * F(x) = 1/2 − (1/π) ∫₀^T Im[e^{−itx} φ(t)]/t dt, válida si la ley no tiene átomo en x.
 * phi(t) debe devolver la función característica; T debe ser tal que |φ| sea despreciable más allá.
 */
export function invertCf(phiFn: (t: number) => Cx, xs: ArrayLike<number>, T: number, steps: number, mean = 0): { f: Float64Array; F: Float64Array } {
  const dt = T / steps;
  const tr = new Float64Array(steps + 1);
  const ti = new Float64Array(steps + 1);
  for (let k = 0; k <= steps; k++) {
    const v = phiFn(k * dt);
    tr[k] = v[0];
    ti[k] = v[1];
  }
  const f = new Float64Array(xs.length);
  const F = new Float64Array(xs.length);
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i];
    let sf = 0;
    let sF = 0;
    for (let k = 0; k <= steps; k++) {
      const t = k * dt;
      const c = Math.cos(t * x);
      const s = Math.sin(t * x);
      const re = tr[k] * c + ti[k] * s; // Re[e^{−itx}φ] con e^{−itx} = c − i s
      const imv = ti[k] * c - tr[k] * s;
      const w = k === 0 || k === steps ? 0.5 : 1;
      sf += w * re;
      sF += k > 0 ? w * (imv / t) : 0.5 * (mean - x); // en t = 0 el integrando de F vale (μ − x)
    }
    f[i] = (sf * dt) / Math.PI;
    F[i] = 0.5 - (sF * dt) / Math.PI;
  }
  return { f, F };
}

/* ------------------------------------------------------------------ */
/* Muestreo                                                            */
/* ------------------------------------------------------------------ */

/** Gamma(shape ≥ 1, escala 1) por Marsaglia-Tsang con un generador {uniform, normal}. */
export function gammaSample(shape: number, r: { uniform: () => number; normal: () => number }): number {
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x: number;
    let v: number;
    do {
      x = r.normal();
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = r.uniform();
    if (u < 1 - 0.0331 * x ** 4) return d * v;
    if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}

/** Funciones de la ley estable simétrica (índice α, escala c: φ = e^{−c|t|^α}). */
export function gammaFn(x: number): number {
  // Lanczos
  if (x < 0.5) return Math.PI / (Math.sin(Math.PI * x) * gammaFn(1 - x));
  const g = 7;
  const co = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  x -= 1;
  let a = co[0];
  const t = x + g + 0.5;
  for (let i = 1; i < g + 2; i++) a += co[i] / (x + i);
  return Math.sqrt(2 * Math.PI) * t ** (x + 0.5) * Math.exp(-t) * a;
}

/** Escala c(α) de la ley estable límite de sumas de variables ±Pareto(α) normalizadas por n^{1/α}. */
export function paretoStableScale(alpha: number): number {
  if (Math.abs(alpha - 1) < 1e-6) return Math.PI / 2;
  return gammaFn(1 - alpha) * Math.cos((Math.PI * alpha) / 2);
}

/** Densidad de la ley estable simétrica con φ(t) = e^{−c|t|^α}, por cuadratura de (1/π)∫₀^∞ cos(tx)e^{−c t^α}dt (dos tramos: cerca de 0 con t = u^{2/α}). */
export function stableDensity(alpha: number, c: number, xs: ArrayLike<number>): Float64Array {
  const T = Math.min(400, (60 / c) ** (1 / alpha));
  const NU = 400;
  const du = 1 / NU;
  const steps = T > 1 ? Math.ceil((T - 1) / 0.04) : 0;
  const dt = steps > 0 ? (T - 1) / steps : 0;
  const k = 2 / alpha;
  const out = new Float64Array(xs.length);
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i];
    let s = 0;
    for (let j = 1; j <= NU; j++) {
      const u = j * du;
      const w = j === NU ? 0.5 : 1;
      s += w * Math.cos(u ** k * x) * Math.exp(-c * u * u) * k * u ** (k - 1) * du;
    }
    if (k === 1) s += 0.5 * du; // extremo u = 0 del integrando (solo cuando α = 2, no se usa)
    for (let j = 0; j <= steps; j++) {
      const t = 1 + j * dt;
      const w = j === 0 || j === steps ? 0.5 : 1;
      s += w * Math.cos(t * x) * Math.exp(-c * t ** alpha) * dt;
    }
    out[i] = s / Math.PI;
  }
  return out;
}

/** Constante C de la cola P(|X| > x) ~ C x^{−α} de la ley estable simétrica con φ = e^{−c|t|^α}. */
export const stableTailConst = (alpha: number, c: number) => (2 * c * gammaFn(alpha) * Math.sin((Math.PI * alpha) / 2)) / Math.PI;
