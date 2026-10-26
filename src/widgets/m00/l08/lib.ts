import { createElement, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { usePlot, rng, type Vec2 } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Utilidades comunes                                                  */
/* ------------------------------------------------------------------ */

/** redondeo a centésimas para coordenadas SVG (evita diferencias de hidratación) */
export const r2 = (x: number) => Math.round(x * 100) / 100;

/** signo menos tipográfico */
export const minus = (s: string) => s.replace(/-/g, '−');

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
/** 10 elevado a un entero, con superíndices: 10⁻⁷ */
export const pow10 = (e: number) => `10${String(e).split('').map((c) => SUP[c] ?? c).join('')}`;

/** notación científica legible: 1.3·10⁻⁶, con el signo menos tipográfico */
export function sci(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return Number.isNaN(x) ? 'NaN' : x > 0 ? '∞' : '−∞';
  if (x === 0) return '0';
  const ax = Math.abs(x);
  if (ax >= 1e-3 && ax < 1e4) return minus(String(Number(x.toPrecision(digits + 1))));
  const e = Math.floor(Math.log10(ax));
  let m = x / 10 ** e;
  if (Math.abs(Number(m.toFixed(digits))) >= 10) {
    m /= 10;
    return `${minus(m.toFixed(digits))}·${pow10(e + 1)}`;
  }
  const ms = Number(m.toFixed(digits));
  return `${minus(String(ms))}·${pow10(e)}`;
}

/** valor de un float para mostrarlo dentro de un array (estilo repr compacto) */
export function fval(x: number): string {
  if (Number.isNaN(x)) return 'nan';
  if (!Number.isFinite(x)) return x > 0 ? 'inf' : '−inf';
  if (x === 0) return Object.is(x, -0) ? '−0.' : '0.';
  const ax = Math.abs(x);
  if (Number.isInteger(x) && ax < 1e6) return minus(`${x}.`);
  if (ax >= 1e-3 && ax < 1e6) return minus(String(Number(x.toPrecision(4))));
  const [m, e] = x.toExponential(1).split('e');
  return minus(`${m}e${Number(e)}`);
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

/** Ancho en píxeles de un elemento, con ResizeObserver (el kit no exporta este gancho). */
export function useElementWidth<T extends HTMLElement = HTMLDivElement>(initial = 600) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(initial);
  useLayoutEffect(() => {
    if (!ref.current) return;
    setW(Math.round(ref.current.getBoundingClientRect().width) || initial);
    const ro = new ResizeObserver((e) => {
      const nw = Math.round(e[0].contentRect.width);
      if (nw > 0) setW(nw);
    });
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, [initial]);
  return [ref, w] as const;
}

/** Texto SVG en coordenadas matemáticas dentro de un <Plot>. */
export function PlotText({ at, children, anchor = 'middle', offset = [0, 0], style }: { at: Vec2; children: string; anchor?: 'start' | 'middle' | 'end'; offset?: Vec2; style?: CSSProperties }) {
  const { sx, sy } = usePlot();
  return createElement(
    'text',
    {
      x: r2(sx(at[0]) + offset[0]),
      y: r2(sy(at[1]) + offset[1]),
      textAnchor: anchor,
      dominantBaseline: 'middle',
      style: {
        fill: 'var(--ink-2)',
        fontFamily: 'var(--font-sans)',
        fontSize: 11.5,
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

/* ------------------------------------------------------------------ */
/* Interactivo 1: casos reales para la zona de aceptación              */
/* ------------------------------------------------------------------ */

export type CaseKind = 'r' | 'b';
export interface ZoneCase {
  id: string;
  /** etiqueta corta junto al punto */
  short: string;
  label: string;
  /** valor deseado (referencia exacta, calculada con aritmética racional o mpmath sobre los datos en float64) */
  d: number;
  /** error con signo: obtenido − deseado */
  e: number;
  kind: CaseKind;
}

const META: { id: string; short: string; label: string; kind: CaseKind }[] = [
  { id: 'sum', short: 'suma', label: 'np.sum de 10⁴ uniformes en [0, 1)', kind: 'r' },
  { id: 'dot', short: 'dot', label: 'producto escalar de dos normales, n = 1000', kind: 'r' },
  { id: 'lse', short: 'lse', label: 'logsumexp estable de 100 valores', kind: 'r' },
  { id: 'pmin', short: 'p mín', label: 'softmax estable: la probabilidad más pequeña (≈ 9·10⁻⁸)', kind: 'r' },
  { id: 'sinpi', short: 'sin π', label: 'sin(π), que debería valer 0', kind: 'r' },
  { id: 'cmean', short: 'media 0', label: 'media de 1000 datos ya centrados (debería valer 0)', kind: 'r' },
  { id: 'var', short: 'var', label: 'varianza con ddof=1 de 1000 datos', kind: 'r' },
  { id: 'explog', short: 'exp∘log', label: 'exp(log(10⁻¹⁰))', kind: 'r' },
  { id: 'ddof', short: 'ddof', label: 'bug: varianza con ddof=0 en vez de ddof=1 (n = 1000)', kind: 'b' },
  { id: 'pdf', short: 'densidad', label: 'bug: densidad de N(0, 1) en x = 6 sin el factor 1/√(2π)', kind: 'b' },
  { id: 'axis', short: 'axis', label: 'bug: softmax de una matriz 4×4 normalizado con axis=0', kind: 'b' },
  { id: 'off1', short: 'salta 1.º', label: 'bug: media que se salta el primer elemento (n = 1000)', kind: 'b' },
  { id: 'last', short: 'salta último', label: 'bug: suma de las 10⁴ uniformes sin el último término', kind: 'b' },
];

/** valores calculados con NumPy 2.5 (float32 y float64) frente a la referencia exacta; ver el guion de la lección */
const RAW: Record<'float32' | 'float64', [number, number][]> = {
  float32: [
    [4994.1066006080855, -0.00015529558550042566],
    [15.910845565293982, -1.7161118535113928e-6],
    [7.654048590725038, -1.4788446200952876e-7],
    [8.96115412011521e-8, -8.784440828127293e-15],
    [0, -8.742277657347586e-8],
    [0, 7.20977766377473e-7],
    [3.680195223618467, -1.3046355995527392e-7],
    [1e-10, 6.378518832752364e-17],
    [3.680195223618467, -0.003680359650571674],
    [6.075882849823285e-9, 9.154097982208912e-9],
    [0.17922203905183282, -0.0959643191774508],
    [10.005023725621404, 0.0002653521373847667],
    [4994.1066006080855, -0.022127951835500426],
  ],
  float64: [
    [4994.1066006080855, 0],
    [15.910845565293982, 7.105427357601002e-15],
    [7.654048590725038, 0],
    [8.96115412011521e-8, 0],
    [0, 1.2246467991473532e-16],
    [0, -1.0942358130705543e-15],
    [3.680195223618467, 0],
    [1e-10, -3.877409121342317e-26],
    [3.680195223618467, -0.0036801952236182878],
    [6.075882849823285e-9, 9.154096894889344e-9],
    [0.17922203905183282, -0.09596431090128328],
    [10.005023725621404, 0.00026504190687326457],
    [4994.1066006080855, -0.02193655512382975],
  ],
};

export const ZONE_CASES: Record<'float32' | 'float64', ZoneCase[]> = {
  float32: META.map((m, i) => ({ ...m, d: RAW.float32[i][0], e: RAW.float32[i][1] })),
  float64: META.map((m, i) => ({ ...m, d: RAW.float64[i][0], e: RAW.float64[i][1] })),
};

/** la condición de np.isclose / assert_allclose: |a − d| ≤ atol + rtol·|d| */
export const accepts = (d: number, e: number, rtol: number, atol: number) => Math.abs(e) <= atol + rtol * Math.abs(d);

/* ------------------------------------------------------------------ */
/* Interactivo 2: un Hypothesis en miniatura                           */
/* ------------------------------------------------------------------ */

export type PropId = 'softmax' | 'normalize';

export interface PropSpec {
  id: PropId;
  label: string;
  code: string;
  /** devuelve si la propiedad se cumple y una lectura de lo que se ha calculado */
  check: (x: number[]) => { ok: boolean; reading: string };
  /** ¿falla para el array de un solo elemento [v]? (para el mapa de la recta real) */
  fails1: (v: number) => boolean;
}

function softmaxNaive(x: number[]) {
  const e = x.map(Math.exp);
  let s = 0;
  for (const v of e) s += v;
  return e.map((v) => v / s);
}

/** norma como la calcula np.linalg.norm para un vector 1-D: sqrt(dot(x, x)), que se desborda y se anula */
function normNumpy(x: number[]) {
  let s = 0;
  for (const v of x) s += v * v;
  return Math.sqrt(s);
}

export const PROPS: Record<PropId, PropSpec> = {
  softmax: {
    id: 'softmax',
    label: 'softmax sin restar el máximo',
    code: 'p = np.exp(x) / np.exp(x).sum()\nassert np.isfinite(p).all() and np.isclose(p.sum(), 1)',
    check: (x) => {
      const p = softmaxNaive(x);
      let s = 0;
      for (const v of p) s += v;
      const ok = p.every(Number.isFinite) && Math.abs(s - 1) <= 1e-8 + 1e-5;
      return { ok, reading: `p.sum() = ${Number.isFinite(s) ? Number(s.toPrecision(6)) : fval(s)}` };
    },
    fails1: (v) => !PROPS.softmax.check([v]).ok,
  },
  normalize: {
    id: 'normalize',
    label: 'normalizar un vector: x / ‖x‖',
    code: 'y = x / np.linalg.norm(x)\nassert np.isclose(np.linalg.norm(y), 1)',
    check: (x) => {
      const n = normNumpy(x);
      const y = x.map((v) => v / n);
      const ny = normNumpy(y);
      const ok = Number.isFinite(ny) && Math.abs(ny - 1) <= 1e-8 + 1e-5;
      return { ok, reading: `‖y‖ = ${Number.isFinite(ny) ? Number(ny.toPrecision(6)) : fval(ny)}` };
    },
    fails1: (v) => !PROPS.normalize.check([v]).ok,
  },
};

/** Un valor «a lo Hypothesis»: mezcla de valores corrientes, enteros, extremos y casos especiales. */
function drawFloat(u: () => number): number {
  const r = u();
  const sign = u() < 0.5 ? -1 : 1;
  if (r < 0.3) return Math.round((u() * 20 - 10) * 100) / 100; // corrientes
  if (r < 0.48) return sign * Math.floor(u() * 100); // enteros pequeños
  if (r < 0.58) return 0; // el cero, siempre sospechoso
  if (r < 0.8) return sign * Number((10 ** (u() * 6)).toPrecision(3)); // hasta 10⁶
  if (r < 0.92) return sign * Number((10 ** (u() * 308)).toPrecision(3)); // cualquier exponente
  return sign * Number((10 ** (-u() * 320)).toPrecision(3)); // diminutos y subnormales
}

export interface GenStep {
  phase: 'gen';
  x: number[];
  ok: boolean;
  reading: string;
  index: number;
}
export interface ShrinkStep {
  phase: 'shrink';
  x: number[];
  ok: boolean;
  reading: string;
  /** ¿se acepta el candidato? (sigue fallando) */
  accepted: boolean;
  what: string;
  /** mejor contraejemplo tras este intento */
  best: number[];
}
export type HStep = GenStep | ShrinkStep;

/** Genera ejemplos hasta el primer fallo (o maxExamples) y después reduce el contraejemplo. */
export function runHypothesis(prop: PropSpec, seed: number, maxExamples = 60): { steps: HStep[]; firstFail: number[] | null; minimal: number[] | null; examples: number } {
  const g = rng(seed);
  const u = () => g.uniform();
  const steps: HStep[] = [];
  let fail: number[] | null = null;
  let examples = 0;
  for (let i = 0; i < maxExamples && !fail; i++) {
    const len = 1 + Math.floor(u() * 5);
    // los primeros ejemplos son pequeños y sencillos, como en Hypothesis
    const x = Array.from({ length: len }, () => (i < 4 ? Math.round((u() * 6 - 3) * 10) / 10 : drawFloat(u)));
    const c = prop.check(x);
    examples++;
    steps.push({ phase: 'gen', x, ok: c.ok, reading: c.reading, index: i });
    if (!c.ok) fail = x;
  }
  if (!fail) return { steps, firstFail: null, minimal: null, examples };

  let best = [...fail];
  const tryCand = (cand: number[], what: string) => {
    const c = prop.check(cand);
    const accepted = !c.ok;
    if (accepted) best = cand;
    steps.push({ phase: 'shrink', x: cand, ok: c.ok, reading: c.reading, accepted, what, best: [...best] });
    return accepted;
  };

  let progress = true;
  let guard = 0;
  while (progress && guard++ < 6) {
    progress = false;
    // 1. borrar elementos
    for (let i = 0; i < best.length && best.length > 1; ) {
      const cand = best.filter((_, j) => j !== i);
      if (tryCand(cand, `borrar x[${i}]`)) progress = true;
      else i++;
    }
    // 2. simplificar cada valor
    for (let i = 0; i < best.length; i++) {
      const v = best[i];
      if (v === 0) continue;
      const set = (w: number) => best.map((y, j) => (j === i ? w : y));
      if (tryCand(set(0), `x[${i}] → 0`)) {
        progress = true;
        continue;
      }
      let cur = v;
      if (cur < 0 && tryCand(set(-cur), `x[${i}] → ${fval(-cur)} (cambiar el signo)`)) {
        progress = true;
        cur = -cur;
      }
      const s = Math.sign(cur);
      let a = Math.abs(cur);
      if (!Number.isInteger(a) && a >= 1 && a < 2 ** 53) {
        if (tryCand(set(s * Math.floor(a)), `x[${i}] → ${fval(s * Math.floor(a))} (quitar decimales)`)) {
          progress = true;
          a = Math.floor(a);
        }
      }
      if (a >= 2) {
        // 2a. bisección en el exponente: la menor potencia de 2 que sigue fallando
        let eHi = Math.ceil(Math.log2(a));
        let eLo = 0;
        if (2 ** eHi > a) {
          // 2^eHi no es el valor actual: comprobamos que sigue fallando antes de usarlo como cota
          eHi = Math.floor(Math.log2(a));
        }
        let hiVal = a;
        while (eHi - eLo > 1) {
          const mid = Math.floor((eLo + eHi) / 2);
          if (tryCand(set(s * 2 ** mid), `x[${i}] → ${fval(s * 2 ** mid)}`)) {
            eHi = mid;
            hiVal = 2 ** mid;
            progress = true;
          } else eLo = mid;
        }
        // 2b. bisección entera entre 2^eLo (pasa) y hiVal (falla)
        let lo = 2 ** eLo;
        let hi = hiVal;
        while (hi - lo > 1 && Number.isInteger(hi)) {
          const mid = Math.floor((lo + hi) / 2);
          if (tryCand(set(s * mid), `x[${i}] → ${fval(s * mid)}`)) {
            hi = mid;
            progress = true;
          } else lo = mid;
        }
      }
    }
  }
  return { steps, firstFail: fail, minimal: best, examples };
}

/* ------------------------------------------------------------------ */
/* Interactivo 3: caza de bugs                                         */
/* ------------------------------------------------------------------ */

export type TestKind = 'ref' | 'meta' | 'prop' | 'closed';
export const TEST_KINDS: TestKind[] = ['ref', 'meta', 'prop', 'closed'];
export const TEST_LABEL: Record<TestKind, string> = { ref: 'Referencia', meta: 'Metamórfico', prop: 'Propiedad', closed: 'Caso cerrado' };

export type HuntId = 'softmax' | 'linear' | 'returns' | 'mse' | 'std';

export interface TestOutcome {
  /** ¿pasa la implementación correcta? (si no, el test da una falsa alarma) */
  passOk: boolean;
  /** ¿pasa la implementación con el bug? (si pasa, el test no lo ve) */
  passBug: boolean;
  errOk: number;
  errBug: number;
  tol: number;
  /** qué se compara, en una línea */
  what: string;
}

export interface HuntCase {
  id: HuntId;
  title: string;
  bug: string;
  code: Record<TestKind, string>;
}

const F = Math.fround;

/** suma secuencial en float32, como un bucle o np.cumsum(x, dtype=np.float32)[-1] */
function sum32(x: ArrayLike<number>) {
  let s = 0;
  for (let i = 0; i < x.length; i++) s = F(s + x[i]);
  return s;
}

/** máximo error |a − d| y si pasa |a − d| ≤ atol + rtol·|d| en todos los elementos */
function compare(a: number[], d: number[], rtol: number, atol: number) {
  let err = 0;
  let pass = a.length === d.length;
  for (let i = 0; i < Math.min(a.length, d.length); i++) {
    const e = Math.abs(a[i] - d[i]);
    if (!(e <= atol + rtol * Math.abs(d[i]))) pass = false;
    err = Math.max(err, Number.isNaN(e) ? Infinity : e);
  }
  return { pass, err };
}

const normal = (g: ReturnType<typeof rng>) => g.normal();

/* --- 1. softmax por filas; bug: normaliza por columnas (axis=0) --- */
function softmax32(X: number[][], axis: 0 | 1) {
  const n = X.length;
  const m = X[0].length;
  const out = X.map((r) => r.map(() => 0));
  const lines = axis === 1 ? n : m;
  const len = axis === 1 ? m : n;
  for (let l = 0; l < lines; l++) {
    const get = (k: number) => (axis === 1 ? X[l][k] : X[k][l]);
    let mx = -Infinity;
    for (let k = 0; k < len; k++) mx = Math.max(mx, get(k));
    const e: number[] = [];
    for (let k = 0; k < len; k++) e.push(F(Math.exp(F(get(k) - mx))));
    const s = sum32(e);
    for (let k = 0; k < len; k++) {
      const v = F(e[k] / s);
      if (axis === 1) out[l][k] = v;
      else out[k][l] = v;
    }
  }
  return out;
}
function softmax64(X: number[][]) {
  return X.map((r) => {
    const e = r.map(Math.exp);
    const s = e.reduce((a, b) => a + b, 0);
    return e.map((v) => v / s);
  });
}

/* --- 2. capa lineal y = x Wᵀ + b; bug: x W + b --- */
function linear32(x: number[][], W: number[][], b: number[], transpose: boolean) {
  return x.map((row) =>
    W.map((_, j) => {
      let s = 0;
      for (let k = 0; k < row.length; k++) s = F(s + F(row[k] * (transpose ? W[j][k] : W[k][j])));
      return F(s + b[j]);
    }),
  );
}

/* --- 3. retornos descontados G_t = Σ_k γ^k r_{t+k}; bug: se salta r_t --- */
function returns32(r: number[], gamma: number, offByOne: boolean) {
  const T = r.length;
  const G = new Array(T).fill(0);
  if (!offByOne) {
    let acc = 0;
    for (let t = T - 1; t >= 0; t--) {
      acc = F(r[t] + F(gamma * acc));
      G[t] = acc;
    }
  } else {
    // G[t] = r[t+1] + γ G[t+1], con G[T−1] = 0
    for (let t = T - 2; t >= 0; t--) G[t] = F(r[t + 1] + F(gamma * G[t + 1]));
  }
  return G;
}
function returns64(r: number[], gamma: number) {
  return r.map((_, t) => {
    let s = 0;
    for (let k = 0; t + k < r.length; k++) s += gamma ** k * r[t + k];
    return s;
  });
}

/* --- 4. MSE entre ŷ de forma (n, 1) e y de forma (n,); bug: difusión a (n, n) --- */
function mse32(yhat: number[], y: number[], broadcast: boolean) {
  const n = y.length;
  if (!broadcast) {
    let s = 0;
    for (let i = 0; i < n; i++) {
      const d = F(yhat[i] - y[i]);
      s = F(s + F(d * d));
    }
    return F(s / n);
  }
  let s = 0;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const d = F(yhat[i] - y[j]);
      s = F(s + F(d * d));
    }
  return F(s / (n * n));
}

/* --- 5. desviación típica muestral (ddof=1) en float32; bug: ddof=0 --- */
function std32(x: Float32Array | number[], ddof: number) {
  const n = x.length;
  const m = F(sum32(x) / n);
  let q = 0;
  for (let i = 0; i < n; i++) {
    const d = F(x[i] - m);
    q = F(q + F(d * d));
  }
  return F(Math.sqrt(F(q / (n - ddof))));
}
function std64(x: Float32Array | number[]) {
  const n = x.length;
  let s = 0;
  for (let i = 0; i < n; i++) s += x[i];
  const m = s / n;
  let q = 0;
  for (let i = 0; i < n; i++) q += (x[i] - m) ** 2;
  return Math.sqrt(q / (n - 1));
}

export const HUNT_CASES: HuntCase[] = [
  {
    id: 'softmax',
    title: 'softmax por filas',
    bug: 'normaliza por columnas (axis=0)',
    code: {
      ref: 'assert_allclose(softmax(X), softmax_bucles(X), rtol)',
      meta: 'c = rng.normal(size=(4, 1))\nassert_allclose(softmax(X + c), softmax(X), rtol)',
      prop: 'P = softmax(X)\nassert (P >= 0).all()\nassert_allclose(P.sum(axis=1), 1, rtol)',
      closed: 'assert_allclose(softmax(np.zeros((4, 4))), 0.25, rtol)',
    },
  },
  {
    id: 'linear',
    title: 'capa lineal x Wᵀ + b',
    bug: 'falta la traspuesta: x W + b',
    code: {
      ref: 'assert_allclose(lineal(x, W, b), lineal_bucles(x, W, b), rtol)',
      meta: 'assert_allclose(lineal(x1 + x2, W, b),\n                lineal(x1, W, b) + lineal(x2, W, b) - b, rtol)',
      prop: 'y = lineal(x, W, b)\nassert y.shape == (5, 3) and np.isfinite(y).all()',
      closed: 'assert_allclose(lineal(x, np.eye(3), 0), x, rtol)',
    },
  },
  {
    id: 'returns',
    title: 'retornos descontados',
    bug: 'desplazado uno: se salta la recompensa rₜ',
    code: {
      ref: 'assert_allclose(retornos(r, 0.9), retornos_bucles(r, 0.9), rtol)',
      meta: 'assert_allclose(retornos(2 * r + s, 0.9),\n                2 * retornos(r, 0.9) + retornos(s, 0.9), rtol)',
      prop: 'G = retornos(r, 0.9)\nassert (np.abs(G) <= np.abs(r).max() / (1 - 0.9) + 1e-6).all()',
      closed: 'assert_allclose(retornos(r, 0.0), r, rtol)   # γ = 0: G = r',
    },
  },
  {
    id: 'mse',
    title: 'error cuadrático medio',
    bug: 'ŷ con forma (n, 1) e y con forma (n,): difunde a (n, n)',
    code: {
      ref: 'assert_allclose(mse(yhat, y), mse_bucles(yhat, y), rtol)',
      meta: 'p = rng.permutation(n)\nassert_allclose(mse(yhat[p], y[p]), mse(yhat, y), rtol)',
      prop: 'assert mse(yhat, y) >= 0\nassert_allclose(mse(y[:, None], y), 0, atol=rtol)',
      closed: 'assert_allclose(mse(y[:, None] + 1, y), 1.0, rtol)',
    },
  },
  {
    id: 'std',
    title: 'desviación típica, n = 2·10⁵, float32',
    bug: 'divide entre n en vez de n − 1 (ddof=0)',
    code: {
      ref: 'assert_allclose(std(x), np.std(x.astype(np.float64), ddof=1), rtol)',
      meta: 'assert_allclose(std(3 * x - 7), 3 * std(x), rtol)',
      prop: 'assert std(x) >= 0\nassert std(np.full(7, 4.2, np.float32)) <= rtol * 4.2',
      closed: 'assert_allclose(std(np.array([1., 2., 3.], np.float32)), 1.0, rtol)',
    },
  },
];

interface HuntData {
  X: number[][];
  C: number[];
  x5: number[][];
  x5b: number[][];
  W: number[][];
  b: number[];
  r: number[];
  r2: number[];
  y: number[];
  yhat: number[];
  perm: number[];
  big: Float32Array;
}

export function makeHuntData(seed: number): HuntData {
  const g = rng(1000 + seed * 7919);
  const nrm = () => F(normal(g));
  const X = Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => F(2 * normal(g))));
  const C = Array.from({ length: 4 }, () => F(3 * normal(g)));
  const x5 = Array.from({ length: 5 }, () => Array.from({ length: 3 }, nrm));
  const x5b = Array.from({ length: 5 }, () => Array.from({ length: 3 }, nrm));
  const W = Array.from({ length: 3 }, () => Array.from({ length: 3 }, nrm));
  const b = Array.from({ length: 3 }, nrm);
  const r = Array.from({ length: 12 }, nrm);
  const r2v = Array.from({ length: 12 }, nrm);
  const y = Array.from({ length: 6 }, nrm);
  const yhat = y.map((v) => F(v + 0.3 * normal(g)));
  const perm = [...Array(6).keys()];
  for (let i = 5; i > 0; i--) {
    const j = Math.floor(g.uniform() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  const big = new Float32Array(200_000);
  for (let i = 0; i < big.length; i++) big[i] = 10 + 2 * normal(g);
  return { X, C, x5, x5b, W, b, r, r2: r2v, y, yhat, perm, big };
}

const flat = (A: number[][]) => A.flat();

/** Ejecuta un tipo de test sobre la implementación correcta y sobre la que tiene el bug. */
export function runHunt(id: HuntId, kind: TestKind, D: HuntData, rtol: number, cache: Map<string, number>): TestOutcome {
  const run = (bug: boolean): { pass: boolean; err: number; tol: number; what: string } => {
    switch (id) {
      case 'softmax': {
        const f = (X: number[][]) => softmax32(X, bug ? 0 : 1);
        if (kind === 'ref') return { ...compare(flat(f(D.X)), flat(softmax64(D.X)), rtol, rtol), tol: rtol, what: 'máx |softmax − referencia|' };
        if (kind === 'meta') return { ...compare(flat(f(D.X.map((r, i) => r.map((v) => F(v + D.C[i]))))), flat(f(D.X)), rtol, rtol), tol: rtol, what: 'máx |softmax(X + c) − softmax(X)|' };
        if (kind === 'prop') {
          const P = f(D.X);
          const sums = P.map((r) => r.reduce((a, b) => a + b, 0));
          const c = compare(sums, sums.map(() => 1), rtol, rtol);
          return { pass: c.pass && P.flat().every((v) => v >= 0), err: c.err, tol: rtol, what: 'máx |suma de una fila − 1|' };
        }
        const Z = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
        return { ...compare(flat(f(Z)), new Array(16).fill(0.25), rtol, rtol), tol: rtol, what: 'máx |softmax(0) − 1/4|' };
      }
      case 'linear': {
        const f = (x: number[][], W: number[][], b: number[]) => linear32(x, W, b, !bug);
        const ref = D.x5.map((row) => D.W.map((wj, j) => wj.reduce((s, w, k) => s + w * row[k], 0) + D.b[j]));
        if (kind === 'ref') return { ...compare(flat(f(D.x5, D.W, D.b)), flat(ref), rtol, rtol), tol: rtol, what: 'máx |lineal − referencia|' };
        if (kind === 'meta') {
          const sum = D.x5.map((r, i) => r.map((v, k) => F(v + D.x5b[i][k])));
          const lhs = flat(f(sum, D.W, D.b));
          const y1 = f(D.x5, D.W, D.b);
          const y2 = f(D.x5b, D.W, D.b);
          const rhs = y1.flatMap((r, i) => r.map((v, j) => v + y2[i][j] - D.b[j]));
          return { ...compare(lhs, rhs, rtol, rtol), tol: rtol, what: 'máx |f(x₁ + x₂) − f(x₁) − f(x₂) + b|' };
        }
        if (kind === 'prop') {
          const y = f(D.x5, D.W, D.b);
          return { pass: y.length === 5 && y[0].length === 3 && y.flat().every(Number.isFinite), err: 0, tol: rtol, what: 'forma (5, 3) y valores finitos' };
        }
        const I = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
        return { ...compare(flat(f(D.x5, I, [0, 0, 0])), flat(D.x5), rtol, rtol), tol: rtol, what: 'máx |lineal(x, I, 0) − x|' };
      }
      case 'returns': {
        const f = (r: number[], g: number) => returns32(r, g, bug);
        if (kind === 'ref') return { ...compare(f(D.r, 0.9), returns64(D.r, 0.9), rtol, rtol), tol: rtol, what: 'máx |G − referencia|' };
        if (kind === 'meta') {
          const comb = D.r.map((v, i) => F(F(2 * v) + D.r2[i]));
          const a = f(D.r, 0.9);
          const b2 = f(D.r2, 0.9);
          return { ...compare(f(comb, 0.9), a.map((v, i) => 2 * v + b2[i]), rtol, rtol), tol: rtol, what: 'máx |G(2r + s) − 2G(r) − G(s)|' };
        }
        if (kind === 'prop') {
          const G = f(D.r, 0.9);
          const bound = Math.max(...D.r.map(Math.abs)) / (1 - 0.9) + 1e-6;
          const worst = Math.max(...G.map(Math.abs));
          return { pass: worst <= bound, err: worst, tol: bound, what: 'máx |G_t| frente a máx |r| / (1 − γ)' };
        }
        return { ...compare(f(D.r, 0), D.r, rtol, rtol), tol: rtol, what: 'máx |G − r| con γ = 0' };
      }
      case 'mse': {
        const f = (yh: number[], y: number[]) => mse32(yh, y, bug);
        const ref = D.yhat.reduce((s, v, i) => s + (v - D.y[i]) ** 2, 0) / D.y.length;
        if (kind === 'ref') return { ...compare([f(D.yhat, D.y)], [ref], rtol, rtol), tol: rtol, what: '|mse − referencia|' };
        if (kind === 'meta') {
          const yh = D.perm.map((p) => D.yhat[p]);
          const yy = D.perm.map((p) => D.y[p]);
          return { ...compare([f(yh, yy)], [f(D.yhat, D.y)], rtol, rtol), tol: rtol, what: '|mse(permutado) − mse|' };
        }
        if (kind === 'prop') {
          const v = f(D.y, D.y);
          return { pass: f(D.yhat, D.y) >= 0 && Math.abs(v) <= rtol, err: Math.abs(v), tol: rtol, what: '|mse(y, y)|, que debe ser 0' };
        }
        return { ...compare([f(D.y.map((v) => F(v + 1)), D.y)], [1], rtol, rtol), tol: rtol, what: '|mse(y + 1, y) − 1|' };
      }
      case 'std': {
        const ddof = bug ? 0 : 1;
        const key = (k: string) => `${k}:${ddof}`;
        const memo = (k: string, fn: () => number) => {
          const kk = key(k);
          if (!cache.has(kk)) cache.set(kk, fn());
          return cache.get(kk)!;
        };
        if (kind === 'ref') {
          const s = memo('base', () => std32(D.big, ddof));
          const ref = memo('ref64', () => std64(D.big));
          return { ...compare([s], [ref], rtol, rtol), tol: rtol, what: '|std − referencia en float64|' };
        }
        if (kind === 'meta') {
          const s = memo('base', () => std32(D.big, ddof));
          const s2 = memo('affine', () => std32(D.big.map((v) => F(F(3 * v) - 7)), ddof));
          return { ...compare([s2], [3 * s], rtol, rtol), tol: rtol, what: '|std(3x − 7) − 3 std(x)|' };
        }
        if (kind === 'prop') {
          const s = memo('base', () => std32(D.big, ddof));
          const c = std32(new Array(7).fill(F(4.2)), ddof);
          return { pass: s >= 0 && c <= rtol * 4.2, err: Math.abs(c), tol: rtol * 4.2, what: 'std ≥ 0 y std(constante) ≈ 0' };
        }
        return { ...compare([std32([1, 2, 3], ddof)], [1], rtol, rtol), tol: rtol, what: '|std([1, 2, 3]) − 1|' };
      }
    }
  };
  const ok = run(false);
  const bg = run(true);
  return { passOk: ok.pass, passBug: bg.pass, errOk: ok.err, errBug: bg.err, tol: ok.tol, what: ok.what };
}
