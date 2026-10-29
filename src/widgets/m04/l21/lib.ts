/*
  Utilidades compartidas por los interactivos de m04-l21 (McDiarmid, Efron-Stein y concentración gaussiana).
  Contiene: un marco SVG con ejes lineales o logarítmicos, marcas, caminos e histogramas; los simuladores de las seis
  funciones de diferencias acotadas (con la cota de Efron-Stein estimada a la vez), las trayectorias de la martingala de
  Doob y las funciones de vectores gaussianos. Todo es determinista (semillas) y sin dependencias fuera del kit.
*/
import { createElement as h, useId, type CSSProperties, type ReactNode } from 'react';
import { rng } from '@/widgets/kit';

export { useNarrow, useWidth, num, pct, rng, clamp } from '@/widgets/kit';

export const p2 = (x: number) => Math.round(x * 100) / 100;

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
  (k < 0 ? '⁻' : '') +
  String(Math.abs(k))
    .split('')
    .map((c) => SUP[Number(c)])
    .join('');

/** Etiqueta de 10^k: «1», «10», «100», «1000», «0.1», «0.01» y, fuera de ese rango, «10⁵». */
export const pow10Label = (k: number) => (k >= 0 && k <= 3 ? String(10 ** k) : k < 0 && k >= -2 ? String(Number((10 ** k).toPrecision(1))) : `10${supNum(k)}`);

/** Marcas de un eje logarítmico (en unidades de log10) entre lo y hi. */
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
  if (!(raw > 0)) return [];
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  const step = (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * pow;
  const out: Tick[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push({ v: Number(v.toPrecision(10)), label: fmtTick(v) });
  return out;
}

/** Número compacto con tres cifras significativas como mucho y signo menos tipográfico. */
export function sig(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  if (x === 0) return '0';
  const a = Math.abs(x);
  let s: string;
  if (a >= 1e5 || a < 1e-3) {
    const e = Math.floor(Math.log10(a));
    const m = x / 10 ** e;
    s = `${Number(m.toPrecision(digits))}·10${supNum(e)}`;
  } else s = String(Number(x.toPrecision(digits)));
  return s.replace('-', '−');
}

/** Entero con separador de miles fino: 26 492. */
export const intFmt = (n: number) => (Number.isFinite(n) ? Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : '∞');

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

export const TXT: CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' };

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
/* Caminos SVG y estadísticos                                          */
/* ------------------------------------------------------------------ */

const PX_LIM = 5000;
const cyc = (y: number) => Math.max(-PX_LIM, Math.min(PX_LIM, y));

/** Polilínea en coordenadas de datos; los puntos no finitos cortan el trazo. */
export function linePath(xs: ArrayLike<number>, ys: ArrayLike<number>, sx: Scale, sy: Scale): string {
  let d = '';
  let pen = false;
  for (let i = 0; i < xs.length; i++) {
    const y = ys[i];
    if (!Number.isFinite(y) || !Number.isFinite(xs[i])) {
      pen = false;
      continue;
    }
    d += `${pen ? 'L' : 'M'}${sx(xs[i])},${cyc(sy(y))}`;
    pen = true;
  }
  return d;
}

/** Banda entre dos curvas sobre las mismas abscisas. */
export function bandPath(xs: ArrayLike<number>, lo: ArrayLike<number>, hi: ArrayLike<number>, sx: Scale, sy: Scale): string {
  const n = xs.length;
  if (!n) return '';
  let d = '';
  for (let i = 0; i < n; i++) d += `${i ? 'L' : 'M'}${sx(xs[i])},${cyc(sy(hi[i]))}`;
  for (let i = n - 1; i >= 0; i--) d += `L${sx(xs[i])},${cyc(sy(lo[i]))}`;
  return d + 'Z';
}

/** Cuantil q de un vector ya ordenado (interpolación lineal). */
export function quantileSorted(a: ArrayLike<number>, q: number): number {
  const n = a.length;
  if (!n) return NaN;
  const pos = q * (n - 1);
  const i = Math.floor(pos);
  const f = pos - i;
  return i + 1 < n ? a[i] * (1 - f) + a[i + 1] * f : a[n - 1];
}

export function meanSd(a: ArrayLike<number>): [number, number] {
  const n = a.length;
  let s = 0;
  for (let i = 0; i < n; i++) s += a[i];
  const m = s / n;
  let v = 0;
  for (let i = 0; i < n; i++) v += (a[i] - m) ** 2;
  return [m, Math.sqrt(v / Math.max(1, n - 1))];
}

export interface Hist {
  edges: number[];
  counts: number[];
  outside: number;
}

/**
 * Histograma de `vals` en [lo, hi]. Si los datos son enteros y caben pocos enteros en la ventana, usa una barra por
 * entero (centrada en él) para no dibujar huecos artificiales.
 */
export function histogram(vals: ArrayLike<number>, lo: number, hi: number, bins: number, integer = false): Hist {
  let edges: number[];
  if (integer && hi - lo <= 2.2 * bins) {
    const a = Math.ceil(lo - 0.5);
    const b = Math.floor(hi + 0.5);
    edges = [];
    const step = Math.max(1, Math.ceil((b - a) / bins));
    for (let v = a - 0.5; v <= b + 0.5 + 1e-9; v += step) edges.push(v);
  } else {
    edges = Array.from({ length: bins + 1 }, (_, i) => lo + ((hi - lo) * i) / bins);
  }
  const k = edges.length - 1;
  const counts = new Array(k).fill(0);
  const w = edges[1] - edges[0];
  let outside = 0;
  for (let i = 0; i < vals.length; i++) {
    const j = Math.floor((vals[i] - edges[0]) / w);
    if (j >= 0 && j < k) counts[j]++;
    else outside++;
  }
  return { edges, counts, outside };
}

/* ------------------------------------------------------------------ */
/* Interactivo 1: funciones de diferencias acotadas                    */
/* ------------------------------------------------------------------ */

export type FKey = 'bins' | 'mean' | 'ks' | 'max' | 'lis' | 'distinct';

export interface FInfo {
  key: FKey;
  label: string;
  /** fórmula en TeX */
  tex: string;
  /** constante de diferencias acotadas en función de n */
  c: (n: number) => number;
  cTex: string;
  /** rango posible de f en función de n */
  range: (n: number) => [number, number];
  integer: boolean;
  /** comentario que aparece bajo las lecturas */
  note: string;
}

export const FUNCS: FInfo[] = [
  {
    key: 'bins',
    label: 'Cajas vacías (n bolas, n cajas)',
    tex: String.raw`Z = \#\{\text{cajas vacías}\}`,
    c: () => 1,
    cTex: 'c_i = 1',
    range: (n) => [0, n - 1],
    integer: true,
    note: 'Mover una bola vacía como mucho una caja y llena como mucho otra: $c_i = 1$. La cota de McDiarmid queda a un factor 2 de la anchura real: aquí el peor caso no está lejos del típico, y Efron-Stein apenas la mejora, porque remuestrear una bola cambia $Z$ casi la mitad de las veces.',
  },
  {
    key: 'mean',
    label: 'Media de uniformes',
    tex: String.raw`\bar X_n = \tfrac1n \textstyle\sum_i X_i`,
    c: (n) => 1 / n,
    cTex: 'c_i = 1/n',
    range: () => [0, 1],
    integer: false,
    note: 'Con $c_i = 1/n$ McDiarmid es exactamente Hoeffding. Efron-Stein es una igualdad para sumas: su cota coincide con la varianza.',
  },
  {
    key: 'ks',
    label: 'Supremo empírico (KS)',
    tex: String.raw`D_n = \sup_t \abs{F_n(t) - t}`,
    c: (n) => 1 / n,
    cTex: 'c_i = 1/n',
    range: () => [0, 1],
    integer: false,
    note: 'Un supremo sobre infinitos $t$, y aun así cambiar un punto mueve $F_n$ como mucho $1/n$ en cada $t$. Es el paso clave de las cotas de generalización uniformes.',
  },
  {
    key: 'max',
    label: 'Máximo de uniformes',
    tex: String.raw`M_n = \max_i X_i`,
    c: () => 1,
    cTex: 'c_i = 1',
    range: () => [0, 1],
    integer: false,
    note: 'Cambiar la coordenada que es el máximo puede mover $M_n$ casi 1, pero eso casi nunca pasa. McDiarmid paga el peor caso y su escala crece como $\\sqrt n$ mientras la real cae como $1/n$. Efron-Stein mira el caso típico.',
  },
  {
    key: 'lis',
    label: 'Subsecuencia creciente',
    tex: String.raw`L_n = \operatorname{LIS}(X_1, \dots, X_n)`,
    c: () => 1,
    cTex: 'c_i = 1',
    range: (n) => [1, n],
    integer: true,
    note: 'Cambiar un valor alarga o acorta la subsecuencia como mucho en 1. McDiarmid da fluctuaciones de orden $\\sqrt n$, Efron-Stein de orden $n^{1/4}$ y la verdad es $n^{1/6}$ (Baik, Deift y Johansson).',
  },
  {
    key: 'distinct',
    label: 'Vocabulario de un texto (Zipf)',
    tex: String.raw`V_n = \#\{X_1, \dots, X_n\}`,
    c: () => 1,
    cTex: 'c_i = 1',
    range: (n) => [1, n],
    integer: true,
    note: 'El tamaño del vocabulario observado: cambiar una palabra quita como mucho un tipo y añade como mucho otro: $c_i = 1$. Cambiar una palabra frecuente no altera nada, pero con esta ley de Zipf abundan las palabras que aparecen una sola vez y el vocabulario cambia en casi la mitad de los remuestreos: las tres escalas casi coinciden y McDiarmid acierta.',
  },
];

export const NS = [10, 20, 50, 100, 200, 500, 1000];
export const REPS = 1000;

/* vocabulario Zipf con exponente 1.1 sobre 20 000 tipos (tabla acumulada) */
const ZIPF_V = 20000;
let ZIPF_CDF: Float64Array | null = null;
function zipfCdf(): Float64Array {
  if (ZIPF_CDF) return ZIPF_CDF;
  const c = new Float64Array(ZIPF_V);
  let s = 0;
  for (let k = 1; k <= ZIPF_V; k++) {
    s += k ** -1.1;
    c[k - 1] = s;
  }
  for (let k = 0; k < ZIPF_V; k++) c[k] /= s;
  ZIPF_CDF = c;
  return c;
}
function zipfDraw(u: number, cdf: Float64Array): number {
  let lo = 0;
  let hi = cdf.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cdf[mid] < u) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Longitud de la subsecuencia creciente más larga (ordenación por paciencia, O(n log n)). */
export function lisLength(x: ArrayLike<number>, tails: Float64Array): number {
  let len = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i];
    let lo = 0;
    let hi = len;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (tails[mid] < v) lo = mid + 1;
      else hi = mid;
    }
    tails[lo] = v;
    if (lo === len) len++;
  }
  return len;
}

/** Estadístico de Kolmogórov-Smirnov de una muestra ya ordenada frente a la uniforme. */
function ksSorted(s: Float64Array): number {
  const n = s.length;
  let d = 0;
  for (let i = 0; i < n; i++) {
    const a = (i + 1) / n - s[i];
    const b = s[i] - i / n;
    if (a > d) d = a;
    if (b > d) d = b;
  }
  return d;
}

export interface BDSim {
  key: string;
  vals: Float64Array;
  /** cota de Efron-Stein estimada: v = ½ Σᵢ E(f − f⁽ⁱ⁾)² */
  es: number;
}

/**
 * Simula REPS veces la función elegida con n variables y estima a la vez la cota de Efron-Stein. Para la media, el
 * máximo, las cajas y el vocabulario se calcula f⁽ⁱ⁾ para todos los i en O(n); para la subsecuencia creciente y KS se
 * reemplazan K coordenadas al azar por réplica.
 */
export function simulateBD(fk: FKey, n: number, seed: number): BDSim {
  const g = rng(seed * 1009 + n * 17 + FUNCS.findIndex((f) => f.key === fk) * 100003);
  const vals = new Float64Array(REPS);
  let esSum = 0; // suma de (f − f⁽ⁱ⁾)² ya escalada para que es = esSum / REPS
  const x = new Float64Array(n);
  if (fk === 'mean') {
    for (let r = 0; r < REPS; r++) {
      let s = 0;
      for (let i = 0; i < n; i++) s += x[i] = g.uniform();
      vals[r] = s / n;
      let e = 0;
      for (let i = 0; i < n; i++) e += ((x[i] - g.uniform()) / n) ** 2;
      esSum += e / 2;
    }
  } else if (fk === 'max') {
    for (let r = 0; r < REPS; r++) {
      let m1 = -1;
      let m2 = -1;
      let arg = -1;
      for (let i = 0; i < n; i++) {
        const v = (x[i] = g.uniform());
        if (v > m1) {
          m2 = m1;
          m1 = v;
          arg = i;
        } else if (v > m2) m2 = v;
      }
      vals[r] = m1;
      let e = 0;
      for (let i = 0; i < n; i++) {
        const rest = i === arg ? Math.max(0, m2) : m1;
        const fi = Math.max(rest, g.uniform());
        e += (m1 - fi) ** 2;
      }
      esSum += e / 2;
    }
  } else if (fk === 'bins') {
    const cnt = new Int32Array(n);
    const b = new Int32Array(n);
    for (let r = 0; r < REPS; r++) {
      cnt.fill(0);
      for (let i = 0; i < n; i++) cnt[(b[i] = Math.floor(g.uniform() * n))]++;
      let empty = 0;
      for (let j = 0; j < n; j++) if (cnt[j] === 0) empty++;
      vals[r] = empty;
      let e = 0;
      for (let i = 0; i < n; i++) {
        const j = Math.floor(g.uniform() * n);
        const a = cnt[b[i]] === 1 ? 1 : 0; // quitar la bola i vacía su caja
        const cj = j === b[i] ? cnt[j] - 1 : cnt[j];
        const bb = cj === 0 ? 1 : 0; // ponerla en j llena una caja vacía
        e += (a - bb) ** 2;
      }
      esSum += e / 2;
    }
  } else if (fk === 'distinct') {
    const cdf = zipfCdf();
    const cnt = new Int32Array(ZIPF_V);
    const w = new Int32Array(n);
    for (let r = 0; r < REPS; r++) {
      let d = 0;
      for (let i = 0; i < n; i++) {
        const v = (w[i] = zipfDraw(g.uniform(), cdf));
        if (cnt[v]++ === 0) d++;
      }
      vals[r] = d;
      let e = 0;
      for (let i = 0; i < n; i++) {
        const v = zipfDraw(g.uniform(), cdf);
        const a = cnt[w[i]] === 1 ? 1 : 0;
        const cv = v === w[i] ? cnt[v] - 1 : cnt[v];
        const bb = cv === 0 ? 1 : 0;
        e += (a - bb) ** 2;
      }
      esSum += e / 2;
      for (let i = 0; i < n; i++) cnt[w[i]] = 0;
    }
  } else if (fk === 'lis') {
    const K = 3;
    const tails = new Float64Array(n);
    for (let r = 0; r < REPS; r++) {
      for (let i = 0; i < n; i++) x[i] = g.uniform();
      const f = lisLength(x, tails);
      vals[r] = f;
      let e = 0;
      for (let k = 0; k < K; k++) {
        const i = Math.floor(g.uniform() * n);
        const old = x[i];
        x[i] = g.uniform();
        e += (f - lisLength(x, tails)) ** 2;
        x[i] = old;
      }
      esSum += ((n / K) * e) / 2;
    }
  } else {
    // ks
    const K = 2;
    const s = new Float64Array(n);
    for (let r = 0; r < REPS; r++) {
      for (let i = 0; i < n; i++) x[i] = g.uniform();
      s.set(x);
      s.sort();
      const f = ksSorted(s);
      vals[r] = f;
      let e = 0;
      for (let k = 0; k < K; k++) {
        const i = Math.floor(g.uniform() * n);
        const old = x[i];
        x[i] = g.uniform();
        s.set(x);
        s.sort();
        e += (f - ksSorted(s)) ** 2;
        x[i] = old;
      }
      esSum += ((n / K) * e) / 2;
    }
  }
  return { key: `${fk}-${n}-${seed}`, vals, es: esSum / REPS };
}

/* ------------------------------------------------------------------ */
/* Interactivo 2: martingala de Doob                                   */
/* ------------------------------------------------------------------ */

export type DoobKey = 'bins' | 'max' | 'mean';
export const DOOB_N = 30;
export const DOOB_P = 100;

/** E[máx(a, Y)] con Y el máximo de r uniformes independientes (Y = 0 si r = 0). */
export const emaxWith = (a: number, r: number) => a ** (r + 1) + (r / (r + 1)) * (1 - a ** (r + 1));

export interface DoobSim {
  /** z[p][k] = E[f | X₁..X_k] para la trayectoria p, k = 0..n */
  z: Float64Array[];
  /** extremos del rango condicional [A_k, B_k] de Z_k dado F_{k−1}, para cada trayectoria y k = 1..n */
  lo: Float64Array[];
  hi: Float64Array[];
  /** valores revelados x[p][k−1] (caja de la bola k, o el valor de X_k) */
  x: Float64Array[];
}

export function simulateDoob(key: DoobKey, seed: number): DoobSim {
  const n = DOOB_N;
  const g = rng(seed * 7717 + (key === 'bins' ? 0 : key === 'max' ? 1 : 2) * 99991);
  const z: Float64Array[] = [];
  const lo: Float64Array[] = [];
  const hi: Float64Array[] = [];
  const xs: Float64Array[] = [];
  const q = 1 - 1 / n;
  for (let p = 0; p < DOOB_P; p++) {
    const zp = new Float64Array(n + 1);
    const lp = new Float64Array(n + 1);
    const hp = new Float64Array(n + 1);
    const xp = new Float64Array(n);
    if (key === 'bins') {
      const occ = new Uint8Array(n);
      let o = 0;
      zp[0] = n * q ** n;
      for (let k = 1; k <= n; k++) {
        const r = n - k;
        lp[k] = (n - o - 1) * q ** r;
        hp[k] = (n - o) * q ** r;
        const j = Math.floor(g.uniform() * n);
        xp[k - 1] = j;
        if (!occ[j]) {
          occ[j] = 1;
          o++;
        }
        zp[k] = (n - o) * q ** r;
      }
    } else if (key === 'max') {
      let m = 0;
      zp[0] = n / (n + 1);
      for (let k = 1; k <= n; k++) {
        const r = n - k;
        lp[k] = emaxWith(m, r);
        hp[k] = 1;
        const v = g.uniform();
        xp[k - 1] = v;
        m = Math.max(m, v);
        zp[k] = emaxWith(m, r);
      }
    } else {
      let s = 0;
      zp[0] = 0.5;
      for (let k = 1; k <= n; k++) {
        const r = n - k;
        lp[k] = (s + r / 2) / n;
        hp[k] = (s + 1 + r / 2) / n;
        const v = g.uniform();
        xp[k - 1] = v;
        s += v;
        zp[k] = (s + r / 2) / n;
      }
    }
    z.push(zp);
    lo.push(lp);
    hi.push(hp);
    xs.push(xp);
  }
  return { z, lo, hi, x: xs };
}

/* ------------------------------------------------------------------ */
/* Interactivo 3: funciones de vectores gaussianos                     */
/* ------------------------------------------------------------------ */

export type GKey = 'norm' | 'max' | 'orth' | 'med' | 'sq' | 'l1';

export interface GInfo {
  key: GKey;
  label: string;
  short: string;
  color: string;
  /** constante de Lipschitz respecto de la norma euclídea (Infinity si no es Lipschitz) */
  lip: (d: number) => number;
  lipTex: string;
}

export const GFUNCS: GInfo[] = [
  { key: 'norm', label: 'Norma $\\norm{\\vb{z}}_2$', short: '‖z‖₂', color: 'var(--viz-1)', lip: () => 1, lipTex: 'L = 1' },
  { key: 'max', label: 'Coordenada máxima $\\max_i z_i$', short: 'máx zᵢ', color: 'var(--viz-2)', lip: () => 1, lipTex: 'L = 1' },
  { key: 'orth', label: 'Distancia al ortante positivo', short: 'dist. al ortante', color: 'var(--viz-3)', lip: () => 1, lipTex: 'L = 1' },
  { key: 'med', label: 'Mediana de las coordenadas', short: 'mediana', color: 'var(--viz-7)', lip: () => 1, lipTex: 'L = 1' },
  { key: 'l1', label: 'Norma $\\norm{\\vb{z}}_1$ (Lipschitz en $\\ell_1$, no en $\\ell_2$)', short: '‖z‖₁', color: 'var(--viz-4)', lip: (d) => Math.sqrt(d), lipTex: 'L = \\sqrt d' },
  { key: 'sq', label: 'Norma al cuadrado $\\norm{\\vb{z}}_2^2$ (no Lipschitz)', short: '‖z‖₂²', color: 'var(--viz-8)', lip: () => Infinity, lipTex: 'L = \\infty' },
];

export const DIMS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000];
export const GREPS = 400;

export interface GSim {
  seed: number;
  /** vals[f][di] = valores de la función f en las GREPS réplicas de dimensión DIMS[di] */
  vals: Record<GKey, Float64Array[]>;
  mean: Record<GKey, number[]>;
  sd: Record<GKey, number[]>;
}

export function simulateGauss(seed: number): GSim {
  const g = rng(seed * 4241 + 7);
  const keys: GKey[] = ['norm', 'max', 'orth', 'med', 'sq', 'l1'];
  const vals = {} as Record<GKey, Float64Array[]>;
  for (const k of keys) vals[k] = [];
  const buf = new Float64Array(DIMS[DIMS.length - 1]);
  for (const d of DIMS) {
    const out = {} as Record<GKey, Float64Array>;
    for (const k of keys) out[k] = new Float64Array(GREPS);
    const view = buf.subarray(0, d);
    for (let r = 0; r < GREPS; r++) {
      let sq = 0;
      let neg = 0;
      let l1 = 0;
      let mx = -Infinity;
      for (let i = 0; i < d; i++) {
        const v = g.normal();
        view[i] = v;
        sq += v * v;
        l1 += Math.abs(v);
        if (v < 0) neg += v * v;
        if (v > mx) mx = v;
      }
      out.norm[r] = Math.sqrt(sq);
      out.sq[r] = sq;
      out.l1[r] = l1;
      out.orth[r] = Math.sqrt(neg);
      out.max[r] = mx;
      view.sort();
      out.med[r] = d % 2 ? view[(d - 1) / 2] : 0.5 * (view[d / 2 - 1] + view[d / 2]);
    }
    for (const k of keys) vals[k].push(out[k]);
  }
  const mean = {} as Record<GKey, number[]>;
  const sd = {} as Record<GKey, number[]>;
  for (const k of keys) {
    mean[k] = [];
    sd[k] = [];
    for (const a of vals[k]) {
      const [m, s] = meanSd(a);
      mean[k].push(m);
      sd[k].push(s);
    }
  }
  return { seed, vals, mean, sd };
}

export const normPdf = (z: number) => Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
