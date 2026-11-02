import { createElement, type CSSProperties } from 'react';
import { usePlot, r2, type Vec2 } from '@/widgets/kit';

/*
  Utilidades de m09-l08: los buscadores de raíces escalares (los mismos algoritmos que las celdas de la lección,
  traducidos línea a línea), las funciones de prueba de la carrera y pequeñas ayudas de dibujo.
*/

/* ------------------------------------------------------------------ */
/* Buscadores de raíces que registran cada iterado                     */
/* ------------------------------------------------------------------ */

export interface Trace {
  /** iterados x₁, x₂, ... (el punto de partida no cuenta como iterado salvo en Newton y secante, ver `start`) */
  xs: number[];
  /** evaluaciones acumuladas de f (y f', que cuenta como una más) al producir cada iterado */
  evals: number[];
  /** para bisección y Brent: intervalo con cambio de signo tras cada iterado */
  brackets?: [number, number][];
  /** tipo de paso de Brent: 'i' interpolación, 'b' bisección */
  kinds?: ('i' | 'b')[];
  /** motivo de parada si no converge */
  failure?: string;
}

const sgn = (v: number) => (v < 0 || Object.is(v, -0) ? -1 : 1);

/** Bisección con el punto medio a + (b − a)/2 y la prueba de signo sin multiplicar. */
export function bisection(f: (x: number) => number, a: number, b: number, maxIt = 80): Trace {
  let fa = f(a);
  let ev = 2; // f(a) y f(b)
  const xs: number[] = [];
  const evals: number[] = [];
  const brackets: [number, number][] = [];
  for (let k = 0; k < maxIt; k++) {
    const m = a + (b - a) / 2;
    if (m === a || m === b) break; // ya no cabe ningún número de coma flotante entre a y b
    const fm = f(m);
    ev++;
    xs.push(m);
    evals.push(ev);
    if (fm === 0) {
      brackets.push([m, m]);
      break;
    }
    if (fm < 0 === fa < 0) {
      a = m;
      fa = fm;
    } else b = m;
    brackets.push([a, b]);
  }
  return { xs, evals, brackets };
}

/** Newton puro. Cuenta f y f' como dos evaluaciones por iteración. */
export function newton(f: (x: number) => number, df: (x: number) => number, x0: number, maxIt = 60): Trace {
  const xs: number[] = [x0];
  const evals: number[] = [0];
  let x = x0;
  let ev = 0;
  for (let k = 0; k < maxIt; k++) {
    const fx = f(x);
    const d = df(x);
    ev += 2;
    if (fx === 0) break;
    if (d === 0) return { xs, evals, failure: "f'(xₖ) = 0: el paso no está definido" };
    const xn = x - fx / d;
    if (!Number.isFinite(xn) || Math.abs(xn) > 1e150) return { xs, evals, failure: 'los iterados se escapan hacia el infinito' };
    if (xn === x) break;
    x = xn;
    xs.push(x);
    evals.push(ev);
  }
  return { xs, evals };
}

/** Secante desde x0, x1 (sin intervalo: no garantiza nada). */
export function secant(f: (x: number) => number, x0: number, x1: number, maxIt = 80): Trace {
  const xs: number[] = [x0, x1];
  const evals: number[] = [1, 2];
  let f0 = f(x0);
  let f1 = f(x1);
  let ev = 2;
  for (let k = 0; k < maxIt; k++) {
    if (f1 === 0) break;
    if (f1 === f0) return { xs, evals, failure: 'f(xₖ) = f(xₖ₋₁): la secante es horizontal' };
    const x2 = x1 - (f1 * (x1 - x0)) / (f1 - f0);
    if (!Number.isFinite(x2) || Math.abs(x2) > 1e150) return { xs, evals, failure: 'los iterados se escapan hacia el infinito' };
    if (x2 === x1) break;
    x0 = x1;
    f0 = f1;
    x1 = x2;
    f1 = f(x2);
    ev++;
    xs.push(x2);
    evals.push(ev);
  }
  return { xs, evals };
}

/**
 * Brent en la variante de scipy.optimize.brentq (scipy/optimize/Zeros/brentq.c), traducida línea a línea:
 * mantiene un intervalo [xcur, xblk] con cambio de signo, prueba secante o interpolación cuadrática inversa y la
 * acepta solo si el paso es corto respecto al anterior y al de bisección; si no, biseca.
 */
export function brent(f: (x: number) => number, a: number, b: number, xtol = 2e-12, rtol = 4 * 2.220446049250313e-16, maxIt = 400): Trace {
  let xpre = a;
  let xcur = b;
  let fpre = f(xpre);
  let fcur = f(xcur);
  let ev = 2;
  let xblk = 0;
  let fblk = 0;
  let spre = 0;
  let scur = 0;
  const xs: number[] = [];
  const evals: number[] = [];
  const brackets: [number, number][] = [];
  const kinds: ('i' | 'b')[] = [];
  if (fpre === 0 || fcur === 0) return { xs: [fpre === 0 ? xpre : xcur], evals: [ev], brackets: [[a, b]], kinds: ['b'] };
  for (let i = 0; i < maxIt; i++) {
    if (fpre !== 0 && fcur !== 0 && sgn(fpre) !== sgn(fcur)) {
      xblk = xpre;
      fblk = fpre;
      spre = scur = xcur - xpre;
    }
    if (Math.abs(fblk) < Math.abs(fcur)) {
      xpre = xcur;
      xcur = xblk;
      xblk = xpre;
      fpre = fcur;
      fcur = fblk;
      fblk = fpre;
    }
    const delta = (xtol + rtol * Math.abs(xcur)) / 2;
    const sbis = (xblk - xcur) / 2;
    if (fcur === 0 || Math.abs(sbis) < delta) break;
    let kind: 'i' | 'b' = 'b';
    if (Math.abs(spre) > delta && Math.abs(fcur) < Math.abs(fpre)) {
      let stry: number;
      if (xpre === xblk) {
        stry = (-fcur * (xcur - xpre)) / (fcur - fpre); // secante
      } else {
        const dpre = (fpre - fcur) / (xpre - xcur);
        const dblk = (fblk - fcur) / (xblk - xcur);
        stry = (-fcur * (fblk * dblk - fpre * dpre)) / (dblk * dpre * (fblk - fpre)); // interpolación cuadrática inversa
      }
      if (2 * Math.abs(stry) < Math.min(Math.abs(spre), 3 * Math.abs(sbis) - delta)) {
        spre = scur;
        scur = stry;
        kind = 'i';
      } else {
        spre = sbis;
        scur = sbis;
      }
    } else {
      spre = sbis;
      scur = sbis;
    }
    xpre = xcur;
    fpre = fcur;
    if (Math.abs(scur) > delta) xcur += scur;
    else xcur += sbis > 0 ? delta : -delta;
    fcur = f(xcur);
    ev++;
    xs.push(xcur);
    evals.push(ev);
    kinds.push(kind);
    // intervalo con cambio de signo tras este paso: [xcur, xpre] si cambian de signo, si no [xcur, xblk]
    const other = fcur !== 0 && sgn(fpre) !== sgn(fcur) ? xpre : xblk;
    brackets.push([Math.min(xcur, other), Math.max(xcur, other)]);
  }
  return { xs, evals, brackets, kinds };
}

/** Raíz de referencia: bisección hasta que no queda ningún número de coma flotante en medio. */
export function refRoot(f: (x: number) => number, a: number, b: number): number {
  const t = bisection(f, a, b, 2000);
  return t.xs[t.xs.length - 1];
}

/** Cifras decimales correctas (error relativo a max(|x*|, 1)), con tope en 16. */
export function digits(x: number, root: number): number {
  const e = Math.abs(x - root) / Math.max(Math.abs(root), 1);
  if (e === 0) return 16;
  return Math.min(16, -Math.log10(e));
}

/**
 * Orden empírico q_k = log(e_{k+1}/e_k) / log(e_k/e_{k−1}) con los tríos de errores en la ventana [lo, hi]
 * (por encima del ruido de redondeo y ya cerca de la raíz). Devuelve la mediana o null si no hay tríos.
 */
export function empiricalOrder(xs: number[], root: number, lo = 1e-13, hi = 1e-1): number | null {
  const e = xs.map((x) => Math.abs(x - root) / Math.max(Math.abs(root), 1));
  const qs: number[] = [];
  for (let k = 1; k + 1 < e.length; k++) {
    if (e[k - 1] < hi && e[k + 1] > lo && e[k] > 0 && e[k - 1] > 0 && e[k] !== e[k - 1]) {
      const q = Math.log(e[k + 1] / e[k]) / Math.log(e[k] / e[k - 1]);
      if (Number.isFinite(q)) qs.push(q);
    }
  }
  if (!qs.length) return null;
  qs.sort((p, q) => p - q);
  return qs[Math.floor(qs.length / 2)];
}

/* ------------------------------------------------------------------ */
/* Funciones de la carrera                                             */
/* ------------------------------------------------------------------ */

export type RaceKey = 'cubic' | 'cos' | 'kepler' | 'atan' | 'cycle' | 'triple';

export interface RacePreset {
  label: string;
  tex: string;
  f: (x: number) => number;
  df: (x: number) => number;
  a: number;
  b: number;
  x0: number;
  view: [number, number];
  note: string;
}

export const RACE: Record<RaceKey, RacePreset> = {
  cubic: {
    label: 'x³ − 2x − 5 (la de Newton)',
    tex: String.raw`f(x) = x^3 - 2x - 5`,
    f: (x) => x * x * x - 2 * x - 5,
    df: (x) => 3 * x * x - 2,
    a: 2,
    b: 3,
    x0: 2.5,
    view: [1.6, 3.2],
    note: 'Raíz simple y función suave: Newton duplica las cifras en cada paso y la secante las multiplica por 1.6.',
  },
  cos: {
    label: 'cos x − x',
    tex: String.raw`f(x) = \cos x - x`,
    f: (x) => Math.cos(x) - x,
    df: (x) => -Math.sin(x) - 1,
    a: 0,
    b: 1,
    x0: 0.5,
    view: [-0.2, 1.3],
    note: 'El caso fácil: todos convergen; la diferencia es cuántas evaluaciones gastan.',
  },
  kepler: {
    label: 'Kepler: E − 0.9 sen E − 0.3',
    tex: String.raw`f(E) = E - 0.9\sin E - 0.3`,
    f: (x) => x - 0.9 * Math.sin(x) - 0.3,
    df: (x) => 1 - 0.9 * Math.cos(x),
    a: 0,
    b: Math.PI,
    x0: 0.3,
    view: [-0.3, 3.4],
    note: "Newton desde E₀ = M empieza donde f' ≈ 0.14: el primer paso se pasa de largo y tarda en entrar en su régimen cuadrático.",
  },
  atan: {
    label: 'arctan x',
    tex: String.raw`f(x) = \arctan x`,
    f: (x) => Math.atan(x),
    df: (x) => 1 / (1 + x * x),
    a: -2.2,
    b: 6.1,
    x0: 2,
    view: [-6, 7],
    note: 'Desde |x₀| > 1.39 cada tangente lanza a Newton más lejos al otro lado: diverge. Brent no puede salir del intervalo.',
  },
  cycle: {
    label: 'x³ − 2x + 2 (ciclo)',
    tex: String.raw`f(x) = x^3 - 2x + 2`,
    f: (x) => x * x * x - 2 * x + 2,
    df: (x) => 3 * x * x - 2,
    a: -3,
    b: 2,
    x0: 0,
    view: [-3.2, 2.2],
    note: 'Desde x₀ = 0 Newton salta a 1 y vuelve a 0 para siempre: un 2-ciclo atractor.',
  },
  triple: {
    label: '(x − 1)³ (raíz triple)',
    tex: String.raw`f(x) = (x - 1)^3`,
    f: (x) => (x - 1) ** 3,
    df: (x) => 3 * (x - 1) ** 2,
    a: 0,
    b: 3,
    x0: 2,
    view: [-0.2, 3.2],
    note: 'Raíz triple: Newton y la secante caen a orden 1, y Brent, con sus pasos de interpolación cortos pero lentos, gasta unas tres veces más evaluaciones que la bisección.',
  },
};

/* ------------------------------------------------------------------ */
/* Dibujo                                                              */
/* ------------------------------------------------------------------ */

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

/** Formato con signo menos tipográfico y notación científica corta para valores extremos. */
export function sci(x: number, digitsN = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : '·';
  const a = Math.abs(x);
  let s: string;
  if (a !== 0 && (a < 1e-3 || a >= 1e5)) {
    const [m, e] = x.toExponential(digitsN - 1).split('e');
    s = `${m}·10${sup(Number(e))}`;
  } else s = Number(x.toPrecision(Math.max(digitsN, 3))).toString();
  return s.replace(/-/g, '−');
}

const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };
/** Exponente entero en superíndices Unicode: −10 → ⁻¹⁰. */
export function sup(n: number): string {
  return String(n)
    .split('')
    .map((c) => SUP[c] ?? c)
    .join('');
}

/** Resuelve un color CSS (variables, oklch...) a RGB dibujándolo en un canvas de 1×1. */
export function cssToRgb(color: string): [number, number, number] {
  if (typeof document === 'undefined') return [128, 128, 128];
  const c = document.createElement('canvas');
  c.width = c.height = 1;
  const g = c.getContext('2d');
  if (!g) return [128, 128, 128];
  g.fillStyle = '#808080';
  g.fillStyle = color;
  g.fillRect(0, 0, 1, 1);
  const d = g.getImageData(0, 0, 1, 1).data;
  return [d[0], d[1], d[2]];
}
