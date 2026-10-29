/*
  Utilidades compartidas por los interactivos de m04-l17 (leyes de los grandes números).
  Contiene: un marco SVG con ejes lineales o logarítmicos (el kit solo dibuja ejes dentro del plano), generadores de
  marcas, caminos SVG, las distribuciones de la carrera de medias (Bernoulli, exponencial, Pareto, Cauchy), la simulación
  de muchas trayectorias, la función de distribución empírica con su distancia de supremo y los muestreadores de la
  segunda figura. Todo es determinista (semillas) y sin dependencias fuera del kit.
*/
import { createElement as h, useId, type CSSProperties, type ReactNode } from 'react';
import { rng } from '@/widgets/kit';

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

/** Etiqueta de 10^k: «1», «10», «100», «1000», «0.1» y, fuera de ese rango, «10⁵». */
export const pow10Label = (k: number) => (k >= 0 && k <= 3 ? String(10 ** k) : k < 0 && k >= -3 ? String(10 ** k) : `10${supNum(k)}`);

/** Marcas de un eje logarítmico (en unidades de log10) entre lo y hi: mayores en los enteros, menores en 2..9. */
export function logTicks(lo: number, hi: number, minor = true, labelMinor = false): Tick[] {
  const out: Tick[] = [];
  for (let k = Math.floor(lo); k <= Math.ceil(hi); k++) {
    if (k >= lo - 1e-9 && k <= hi + 1e-9) out.push({ v: k, label: pow10Label(k) });
    if (minor)
      for (let m = 2; m <= 9; m++) {
        const v = k + Math.log10(m);
        if (v > lo && v < hi) out.push({ v, minor: true, label: labelMinor && (m === 2 || m === 5) ? String(Number((m * 10 ** k).toPrecision(3))) : undefined });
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

/** Banda entre dos curvas sobre las mismas abscisas. */
export function bandPath(xs: ArrayLike<number>, lo: ArrayLike<number>, hi: ArrayLike<number>, sx: Scale, sy: Scale): string {
  const n = xs.length;
  if (!n) return '';
  let d = '';
  for (let i = 0; i < n; i++) d += `${i ? 'L' : 'M'}${sx(xs[i])},${cy(sy(hi[i]))}`;
  for (let i = n - 1; i >= 0; i--) d += `L${sx(xs[i])},${cy(sy(lo[i]))}`;
  return d + 'Z';
}

/* ------------------------------------------------------------------ */
/* Estadística básica                                                  */
/* ------------------------------------------------------------------ */

/** Cuantil q de un vector ya ordenado (interpolación lineal). */
export function quantileSorted(a: ArrayLike<number>, q: number): number {
  const n = a.length;
  if (!n) return NaN;
  const pos = q * (n - 1);
  const i = Math.floor(pos);
  const f = pos - i;
  return i + 1 < n ? a[i] * (1 - f) + a[i + 1] * f : a[n - 1];
}

/** Pendiente de la recta de mínimos cuadrados de ys sobre xs. */
export function slopeLS(xs: number[], ys: number[]): number {
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
  }
  return sxx > 0 ? sxy / sxx : 0;
}

const clipU = (u: number) => 1e-12 + (1 - 2e-12) * u;

/* ------------------------------------------------------------------ */
/* Carrera de medias: distribuciones y simulación                      */
/* ------------------------------------------------------------------ */

export type DistKey = 'bern' | 'exp' | 'p15' | 'p08' | 'cauchy';

export interface RaceDist {
  key: DistKey;
  label: string;
  /** esperanza (null si no existe o es infinita) */
  mean: number | null;
  meanText: string;
  /** desviación típica (null si la varianza es infinita) */
  sd: number | null;
  varText: string;
  /** pendiente log-log teórica del tamaño típico del error */
  slope: number;
  slopeText: string;
  yDomain: [number, number];
  yLog: boolean;
  draw: (u: number) => number;
}

export const RACE_DISTS: Record<DistKey, RaceDist> = {
  bern: { key: 'bern', label: 'Bernoulli(0.3)', mean: 0.3, meanText: '0.3', sd: Math.sqrt(0.21), varText: '0.21', slope: -0.5, slopeText: '−0.5', yDomain: [0, 1], yLog: false, draw: (u) => (u < 0.3 ? 1 : 0) },
  exp: { key: 'exp', label: 'Exponencial(1)', mean: 1, meanText: '1', sd: 1, varText: '1', slope: -0.5, slopeText: '−0.5', yDomain: [0, 3], yLog: false, draw: (u) => -Math.log(clipU(u)) },
  p15: { key: 'p15', label: 'Pareto α = 1.5', mean: 3, meanText: '3', sd: null, varText: '∞', slope: -1 / 3, slopeText: '−0.33 (= 1/α − 1)', yDomain: [0, 10], yLog: false, draw: (u) => clipU(u) ** (-1 / 1.5) },
  p08: { key: 'p08', label: 'Pareto α = 0.8', mean: null, meanText: '+∞', sd: null, varText: '∞', slope: 0.25, slopeText: '+0.25 (= 1/α − 1)', yDomain: [-0.1, 3.5], yLog: true, draw: (u) => clipU(u) ** (-1 / 0.8) },
  cauchy: { key: 'cauchy', label: 'Cauchy', mean: null, meanText: 'no existe', sd: null, varText: '∞', slope: 0, slopeText: '0', yDomain: [-10, 10], yLog: false, draw: (u) => Math.tan(Math.PI * (clipU(u) - 0.5)) },
};

export const RACE_RUNS = 200;
export const RACE_N = 10000;

/** Valores de n (log-espaciados, 30 por década) en los que se registran las medias. */
export const RACE_CPS: number[] = (() => {
  const s = new Set<number>();
  for (let k = 0; k <= 120; k++) s.add(Math.round(10 ** (k / 30)));
  return [...s].sort((a, b) => a - b);
})();

export interface RaceResult {
  ns: number[];
  logn: number[];
  /** medias acumuladas de cada trayectoria en cada punto de control */
  means: Float64Array[];
  /** cociente max|X_i| / Σ|X_i| de cada trayectoria en cada punto de control */
  share: Float64Array[];
  /** máx de |X̄_m − centro| para m en [ns[c], ns[c+1]) de cada trayectoria (todas las m, no solo los puntos de control) */
  dev: Float64Array[];
  q05: number[];
  q50: number[];
  q95: number[];
  /** mediana de |X̄_n − centro| entre trayectorias */
  medErr: number[];
}

/** Simula RACE_RUNS trayectorias de las medias acumuladas hasta RACE_N. */
export function simulateRace(dist: RaceDist, seed: number): RaceResult {
  const r = rng(seed * 7919 + 13);
  const ns = RACE_CPS;
  const C = ns.length;
  const means: Float64Array[] = [];
  const share: Float64Array[] = [];
  const dev: Float64Array[] = [];
  const center = dist.mean ?? 0;
  for (let run = 0; run < RACE_RUNS; run++) {
    const m = new Float64Array(C);
    const sh = new Float64Array(C);
    const dv = new Float64Array(C);
    let sum = 0;
    let sumAbs = 0;
    let maxAbs = 0;
    let c = 0;
    let cur = 0;
    for (let i = 1; i <= RACE_N; i++) {
      const x = dist.draw(r.uniform());
      sum += x;
      const ax = Math.abs(x);
      sumAbs += ax;
      if (ax > maxAbs) maxAbs = ax;
      if (i === ns[c]) {
        m[c] = sum / i;
        sh[c] = sumAbs > 0 ? maxAbs / sumAbs : 0;
        cur = c;
        c++;
      }
      const d = Math.abs(sum / i - center);
      if (d > dv[cur]) dv[cur] = d;
    }
    means.push(m);
    share.push(sh);
    dev.push(dv);
  }
  const q05: number[] = [];
  const q50: number[] = [];
  const q95: number[] = [];
  const medErr: number[] = [];
  for (let c = 0; c < C; c++) {
    const col = means.map((m) => m[c]).sort((a, b) => a - b);
    q05.push(quantileSorted(col, 0.05));
    q50.push(quantileSorted(col, 0.5));
    q95.push(quantileSorted(col, 0.95));
    const err = means.map((m) => Math.abs(m[c] - center)).sort((a, b) => a - b);
    medErr.push(quantileSorted(err, 0.5));
  }
  return { ns, logn: ns.map(Math.log10), means, share, dev, q05, q50, q95, medErr };
}

/** Pendiente log-log medida del error mediano (n ≥ nMin). */
export function measuredSlope(res: RaceResult, nMin = 30): number {
  const xs: number[] = [];
  const ys: number[] = [];
  res.ns.forEach((n, i) => {
    if (n >= nMin && res.medErr[i] > 0) {
      xs.push(Math.log(n));
      ys.push(Math.log(res.medErr[i]));
    }
  });
  return slopeLS(xs, ys);
}

/* ------------------------------------------------------------------ */
/* Función de distribución empírica                                    */
/* ------------------------------------------------------------------ */

export function erfc(x: number): number {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const r =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))
    );
  return x >= 0 ? r : 2 - r;
}
export const normCdf = (z: number) => 0.5 * erfc(-z / Math.SQRT2);

/** Cuantil de la normal estándar (algoritmo de Acklam, error relativo < 1.2e-9). */
export function normInv(p: number): number {
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425;
  if (p < pl) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - pl) {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  const q = p - 0.5;
  const r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

export type CKey = 'normal' | 'exp' | 'cauchy' | 'bimodal';

export interface ContDist {
  key: CKey;
  label: string;
  F: (x: number) => number;
  Q: (u: number) => number;
  xDomain: [number, number];
}

const bimodalF = (x: number) => 0.5 * normCdf((x + 1.5) / 0.6) + 0.5 * normCdf((x - 1.5) / 0.8);
function bimodalQ(u: number): number {
  let lo = -9;
  let hi = 9;
  for (let i = 0; i < 48; i++) {
    const mid = (lo + hi) / 2;
    if (bimodalF(mid) < u) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export const CONT_DISTS: Record<CKey, ContDist> = {
  normal: { key: 'normal', label: 'Normal(0, 1)', F: normCdf, Q: (u) => normInv(clipU(u)), xDomain: [-3.5, 3.5] },
  exp: { key: 'exp', label: 'Exponencial(1)', F: (x) => (x <= 0 ? 0 : 1 - Math.exp(-x)), Q: (u) => -Math.log(1 - clipU(u)), xDomain: [-0.3, 6] },
  cauchy: { key: 'cauchy', label: 'Cauchy', F: (x) => 0.5 + Math.atan(x) / Math.PI, Q: (u) => Math.tan(Math.PI * (clipU(u) - 0.5)), xDomain: [-8, 8] },
  bimodal: { key: 'bimodal', label: 'Mezcla bimodal', F: bimodalF, Q: (u) => bimodalQ(clipU(u)), xDomain: [-3.6, 4] },
};

/** n uniformes reproducibles. */
export function uniforms(n: number, seed: number): Float64Array {
  const r = rng(seed);
  const a = new Float64Array(n);
  for (let i = 0; i < n; i++) a[i] = r.uniform();
  return a;
}

/**
 * Distancia de Kolmogorov-Smirnov D_n = sup_x |F_n(x) − F(x)| de una muestra continua, a partir de los uniformes
 * U_i = F(X_i) ordenados. Devuelve también dónde se alcanza (índice ordenado y lado).
 */
export function ksFromSortedU(u: ArrayLike<number>): { d: number; at: number; above: boolean } {
  const n = u.length;
  let d = 0;
  let at = 0;
  let above = true;
  for (let i = 0; i < n; i++) {
    const up = (i + 1) / n - u[i]; // F_n − F justo en X_(i)
    const dn = u[i] - i / n; // F − F_n justo antes de X_(i)
    if (up > d) {
      d = up;
      at = i;
      above = true;
    }
    if (dn > d) {
      d = dn;
      at = i;
      above = false;
    }
  }
  return { d, at, above };
}

/** D_n de `reps` muestras uniformes independientes de tamaño n, ordenado de menor a mayor. */
export function ksReplicas(n: number, reps: number, seed: number): Float64Array {
  const r = rng(seed * 104729 + n);
  const out = new Float64Array(reps);
  const buf = new Float64Array(n);
  for (let k = 0; k < reps; k++) {
    for (let i = 0; i < n; i++) buf[i] = r.uniform();
    buf.sort();
    out[k] = ksFromSortedU(buf).d;
  }
  out.sort();
  return out;
}

/** Semianchura de la banda DKW: sqrt(ln(2/δ) / (2n)). */
export const dkwEps = (n: number, delta: number) => Math.sqrt(Math.log(2 / delta) / (2 * n));

/* ------------------------------------------------------------------ */
/* San Petersburgo                                                     */
/* ------------------------------------------------------------------ */

export const SP_MAX_K = 40;

/** Una partida: K = nº de lanzamientos hasta la primera cara (P(K = k) = 2^-k); el premio es 2^K. */
export function simulateSP(players: number, games: number, seed: number): Uint8Array[] {
  const r = rng(seed * 6007 + 5);
  const out: Uint8Array[] = [];
  for (let p = 0; p < players; p++) {
    const ks = new Uint8Array(games);
    for (let i = 0; i < games; i++) ks[i] = Math.min(SP_MAX_K, Math.floor(-Math.log2(clipU(r.uniform()))) + 1);
    out.push(ks);
  }
  return out;
}

/** Puntos de control log-espaciados hasta N (20 por década). */
export function spCheckpoints(games: number): number[] {
  const s = new Set<number>();
  const top = Math.log10(games);
  for (let k = 0; k <= Math.round(top * 20); k++) s.add(Math.min(games, Math.round(10 ** (k / 20))));
  s.add(games);
  return [...s].sort((a, b) => a - b);
}
