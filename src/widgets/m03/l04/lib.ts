/*
  Utilidades compartidas por los interactivos de m03-l04 (Taylor en una variable).
  Aritmética de series de potencias truncadas (exponencial y cociente de series), coeficientes de Taylor de las
  funciones de la lección en un centro arbitrario, evaluación de Horner, restos calculados como colas de la serie
  (sin cancelación) y pequeños componentes SVG.
*/
import { createElement, useCallback, useEffect, useState, type CSSProperties } from 'react';
import { usePlot, type Vec2 } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/** Redondeo a centésimas para coordenadas SVG (evita discrepancias de hidratación). */
export const px = (x: number) => Math.round(x * 100) / 100;

/** Número para LaTeX (con "-" normal, que KaTeX convierte en menos). */
export function tn(x: number, digits = 2): string {
  const r = Number(x.toFixed(digits));
  return (Object.is(r, -0) ? 0 : r).toFixed(digits);
}

/** Notación científica legible con signo menos tipográfico: 1.2 × 10⁻⁸. */
const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
export function sci(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'n/d';
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 1e-3 && a < 1e4) {
    const d = a >= 100 ? 1 : a >= 1 ? 3 : 4;
    return x.toFixed(d).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '').replace('-', '−');
  }
  const e = Math.floor(Math.log10(a));
  let m = a / 10 ** e;
  let ee = e;
  if (Number(m.toFixed(digits - 1)) >= 10) {
    m /= 10;
    ee += 1;
  }
  const sup = String(ee)
    .split('')
    .map((ch) => SUP[ch] ?? ch)
    .join('');
  return `${x < 0 ? '−' : ''}${m.toFixed(digits - 1)} × 10${sup}`;
}

/* ------------------------------------------------------------------ */
/* Series de potencias truncadas                                       */
/* ------------------------------------------------------------------ */

/** exp de una serie: si E = exp(G), E' = G'E, de donde e₀ = exp(g₀) y n·eₙ = Σₖ k·gₖ·eₙ₋ₖ. */
export function seriesExp(g: number[], N: number): number[] {
  const e = new Array(N + 1).fill(0);
  e[0] = Math.exp(g[0]);
  for (let n = 1; n <= N; n++) {
    let s = 0;
    for (let k = 1; k <= n; k++) s += k * (g[k] ?? 0) * e[n - k];
    e[n] = s / n;
  }
  return e;
}

/** Cociente de series p/d con d₀ ≠ 0: qₙ = (pₙ − Σ_{k≥1} dₖ qₙ₋ₖ)/d₀. */
export function seriesDiv(p: number[], d: number[], N: number): number[] {
  const q = new Array(N + 1).fill(0);
  for (let n = 0; n <= N; n++) {
    let s = p[n] ?? 0;
    for (let k = 1; k <= n; k++) s -= (d[k] ?? 0) * q[n - k];
    q[n] = s / d[0];
  }
  return q;
}

/** Horner: Σ cₖ hᵏ con n multiplicaciones y n sumas. */
export function horner(c: number[], h: number, n = c.length - 1): number {
  let y = 0;
  for (let k = Math.min(n, c.length - 1); k >= 0; k--) y = y * h + c[k];
  return y;
}

/* ------------------------------------------------------------------ */
/* Radio de convergencia a partir de los coeficientes                  */
/* ------------------------------------------------------------------ */

/**
 * Ajuste por mínimos cuadrados (con filas normalizadas) de s_{k+1} = α s_k + γ s_{k−1} en la cola k ∈ [lo, hi).
 * Devuelve 1/(mayor módulo de las raíces de t² − αt − γ) y el residuo relativo del ajuste.
 */
function fitOrder2(s: number[], lo: number, hi: number): [number, number] {
  let S11 = 0, S12 = 0, S22 = 0, b1 = 0, b2 = 0;
  const rows: [number, number, number][] = [];
  for (let k = lo; k < hi; k++) {
    const w = 1 / (Math.abs(s[k]) + Math.abs(s[k - 1]) + Math.abs(s[k + 1]) + 1e-300);
    const x1 = s[k] * w, x2 = s[k - 1] * w, y = s[k + 1] * w;
    rows.push([x1, x2, y]);
    S11 += x1 * x1; S12 += x1 * x2; S22 += x2 * x2; b1 += x1 * y; b2 += x2 * y;
  }
  const det = S11 * S22 - S12 * S12;
  if (!(det > 1e-14 * S11 * S22)) return [Infinity, Infinity];
  const al = (b1 * S22 - b2 * S12) / det;
  const ga = (S11 * b2 - S12 * b1) / det;
  let res = 0;
  for (const [x1, x2, y] of rows) res += (y - al * x1 - ga * x2) ** 2;
  const disc = al * al + 4 * ga;
  const root = disc >= 0 ? Math.max(Math.abs((al + Math.sqrt(disc)) / 2), Math.abs((al - Math.sqrt(disc)) / 2)) : Math.sqrt(-ga);
  return [root > 0 ? 1 / root : Infinity, Math.sqrt(res / rows.length)];
}

/** Ajuste de s_{k+1} = λ s_k en la cola (sucesión geométrica). */
function fitOrder1(s: number[], lo: number, hi: number): [number, number] {
  let num = 0, den = 0;
  const rows: [number, number][] = [];
  for (let k = lo; k < hi; k++) {
    const w = 1 / (Math.abs(s[k]) + Math.abs(s[k + 1]) + 1e-300);
    rows.push([s[k] * w, s[k + 1] * w]);
    num += s[k] * w * s[k + 1] * w;
    den += (s[k] * w) ** 2;
  }
  if (den === 0) return [Infinity, Infinity];
  const lam = num / den;
  let res = 0;
  for (const [x, y] of rows) res += (y - lam * x) ** 2;
  return [lam !== 0 ? 1 / Math.abs(lam) : Infinity, Math.sqrt(res / rows.length)];
}

/**
 * Radio de convergencia estimado solo con los coeficientes c₀..c_K. La raíz |c_k|^{−1/k} converge muy despacio
 * (el factor C^{1/k} y las potencias k^p tardan en irse), así que se ajusta la cola: un par de singularidades
 * conjugadas (o una real) a distancia R hace que cₖ siga casi exactamente una recurrencia de orden 2 cuyas raíces
 * tienen módulo 1/R; un punto de ramificación logarítmico da cₖ ∝ w^{−k}/k, y entonces k·cₖ (los coeficientes de
 * f′, con el mismo radio) es geométrica. Se elige el ajuste con menor residuo.
 */
export function radiusFromCoeffs(c: number[]): number {
  const K = c.length - 1;
  const lo = Math.floor(K / 2);
  const d = c.map((v, k) => k * v);
  const a = fitOrder2(c, lo, K);
  const b = fitOrder1(d, lo, K);
  return a[1] <= b[1] ? a[0] : b[0];
}

/* ------------------------------------------------------------------ */
/* Funciones de la lección                                             */
/* ------------------------------------------------------------------ */

export type FnId = 'exp' | 'sin' | 'log1p' | 'runge' | 'flat' | 'tanh' | 'sigmoid';

export const flat = (x: number) => (x === 0 ? 0 : Math.exp(-1 / (x * x)));
export const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

export function fval(id: FnId, x: number): number {
  switch (id) {
    case 'exp':
      return Math.exp(x);
    case 'sin':
      return Math.sin(x);
    case 'log1p':
      return x > -1 ? Math.log1p(x) : NaN;
    case 'runge':
      return 1 / (1 + x * x);
    case 'flat':
      return flat(x);
    case 'tanh':
      return Math.tanh(x);
    case 'sigmoid':
      return sigmoid(x);
  }
}

let FACT: number[] = [1];
export function fact(k: number): number {
  while (FACT.length <= k) FACT = [...FACT, FACT[FACT.length - 1] * FACT.length];
  return FACT[k];
}

/** Coeficientes c₀..c_N de la serie de Taylor de f en a: f(a + h) ≈ Σ cₖ hᵏ. */
export function taylorCoeffs(id: FnId, a: number, N: number): number[] {
  const c = new Array(N + 1).fill(0);
  switch (id) {
    case 'exp': {
      const ea = Math.exp(a);
      for (let k = 0; k <= N; k++) c[k] = ea / fact(k);
      return c;
    }
    case 'sin':
      for (let k = 0; k <= N; k++) c[k] = Math.sin(a + (k * Math.PI) / 2) / fact(k);
      return c;
    case 'log1p': {
      c[0] = Math.log1p(a);
      const u = 1 + a;
      for (let k = 1; k <= N; k++) c[k] = ((k % 2 === 1 ? 1 : -1) / k) * u ** -k;
      return c;
    }
    case 'runge': {
      // 1/(1 + x²) = Im 1/(x − i); en a, cₖ = (−1)ᵏ Im (a − i)^{−(k+1)} = (−1)ᵏ ρ^{−(k+1)} sen((k + 1)β)
      const rho = Math.hypot(a, 1);
      const beta = Math.atan2(1, a);
      for (let k = 0; k <= N; k++) c[k] = (k % 2 === 0 ? 1 : -1) * rho ** -(k + 1) * Math.sin((k + 1) * beta);
      return c;
    }
    case 'flat': {
      if (a === 0) return c; // todas las derivadas en 0 son nulas
      // G(h) = −1/(a + h)² = −(1/a²) Σ (k + 1)(−h/a)ᵏ
      const g = new Array(N + 1).fill(0).map((_, k) => (-(k + 1) * (k % 2 === 0 ? 1 : -1)) / a ** (k + 2));
      return seriesExp(g, N);
    }
    case 'tanh': {
      // tanh = (E − 1)/(E + 1) con E = e^{2a} e^{2h}
      const e2a = Math.exp(2 * a);
      const E = new Array(N + 1).fill(0).map((_, k) => (e2a * 2 ** k) / fact(k));
      const p = [...E];
      p[0] -= 1;
      const d = [...E];
      d[0] += 1;
      return seriesDiv(p, d, N);
    }
    case 'sigmoid': {
      // σ = 1/(1 + e^{−a} e^{−h})
      const ema = Math.exp(-a);
      const d = new Array(N + 1).fill(0).map((_, k) => (ema * (k % 2 === 0 ? 1 : -1)) / fact(k));
      d[0] += 1;
      return seriesDiv([1], d, N);
    }
  }
}

/* ------------------------------------------------------------------ */
/* Restos en 0 como colas de la serie (sin cancelación)                */
/* ------------------------------------------------------------------ */

/** Resto Rₙ(x) = f(x) − Tₙ(x) del desarrollo en 0. Se suma la cola de la serie cuando converge deprisa. */
export function remainderAt0(id: 'exp' | 'sin' | 'log1p', n: number, x: number): number {
  if (x === 0) return 0;
  if (id === 'exp' || id === 'sin') {
    let s = 0;
    let term = 1;
    for (let k = 1; k <= n; k++) term *= x / k; // xⁿ/n!
    for (let k = n + 1; k <= n + 400; k++) {
      term *= x / k;
      const t = id === 'exp' ? term : k % 2 === 1 ? ((k - 1) / 2) % 2 === 0 ? term : -term : 0;
      s += t;
      if (Math.abs(term) < 1e-30 * Math.max(1e-300, Math.abs(s)) && k > Math.abs(x)) break;
    }
    return s;
  }
  // log1p
  if (x > -0.9 && x < 0.9) {
    let s = 0;
    let p = x ** n;
    for (let k = n + 1; k <= n + 3000; k++) {
      p *= x;
      const t = ((k % 2 === 1 ? 1 : -1) * p) / k;
      s += t;
      if (Math.abs(t) < 1e-22 * Math.abs(s)) break;
    }
    return s;
  }
  const c = taylorCoeffs('log1p', 0, n);
  return Math.log1p(x) - horner(c, x);
}

/* ------------------------------------------------------------------ */
/* Animación por pasos con paso inicial                                */
/* ------------------------------------------------------------------ */

/**
 * Como useStepper del kit, pero con un paso inicial arbitrario (el del kit solo admite 0 o el último).
 * Devuelve un objeto con la misma forma, válido para <Player>.
 */
export function useStepperFrom(total: number, initial: number, interval = 500) {
  const [step, setStep] = useState(initial);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setStep((s) => {
        if (s >= total - 1) {
          setPlaying(false);
          return s;
        }
        return s + 1;
      });
    }, interval / speed);
    return () => window.clearInterval(id);
  }, [playing, interval, speed, total]);
  const reset = useCallback(() => {
    setPlaying(false);
    setStep(0);
  }, []);
  return { step, setStep, playing, setPlaying, speed, setSpeed, total, reset };
}

/* ------------------------------------------------------------------ */
/* Componentes SVG                                                     */
/* ------------------------------------------------------------------ */

/** Texto SVG en coordenadas matemáticas dentro de un <Plot>. */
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
        fontSize: 11.5,
        fontWeight: 500,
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

/** Aspa (singularidad) en coordenadas matemáticas. */
export function Cross({ at, size = 6, color = 'var(--viz-8)' }: { at: Vec2; size?: number; color?: string }) {
  const { sx, sy } = usePlot();
  const x = px(sx(at[0]));
  const y = px(sy(at[1]));
  return createElement(
    'g',
    { stroke: color, strokeWidth: 2.5, strokeLinecap: 'round' },
    createElement('line', { x1: x - size, y1: y - size, x2: x + size, y2: y + size }),
    createElement('line', { x1: x - size, y1: y + size, x2: x + size, y2: y - size }),
  );
}

/** Banda vertical [a, b] que ocupa toda la altura del gráfico. */
export function VBand({ a, b, color = 'var(--ink-3)', opacity = 0.12 }: { a: number; b: number; color?: string; opacity?: number }) {
  const { sx, sy, yDomain } = usePlot();
  const x1 = px(sx(Math.min(a, b)));
  const x2 = px(sx(Math.max(a, b)));
  const y1 = px(sy(yDomain[1]));
  const y2 = px(sy(yDomain[0]));
  return createElement('rect', { x: x1, y: y1, width: Math.max(0, px(x2 - x1)), height: Math.max(0, px(y2 - y1)), fill: color, opacity });
}

/** Rejilla horizontal de un eje log₁₀ con etiquetas 1, 10⁻⁵, 10⁻¹⁰... dentro del área (el Plot recorta los márgenes). */
export function LogGrid({ levels = [0, -5, -10, -15] }: { levels?: number[] }) {
  const { sx, sy, xDomain } = usePlot();
  const sup = (e: number) =>
    String(e)
      .split('')
      .map((ch) => SUP[ch] ?? ch)
      .join('');
  return createElement(
    'g',
    null,
    ...levels.map((lv) =>
      createElement(
        'g',
        { key: lv },
        createElement('line', { x1: px(sx(xDomain[0])), x2: px(sx(xDomain[1])), y1: px(sy(lv)), y2: px(sy(lv)), stroke: 'var(--grid)', strokeWidth: 1 }),
        createElement(PlotText, { at: [xDomain[0], lv], anchor: 'start', offset: [4, -8], style: { fontSize: 10.5, fill: 'var(--ink-3)' }, children: lv === 0 ? '1' : `10${sup(lv)}` }),
      ),
    ),
  );
}

/** Rótulo de una gráfica (encima del lienzo). */
export const panelTitle: CSSProperties = { font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.25rem 0.25rem' };
