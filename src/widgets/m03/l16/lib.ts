/*
  Utilidades compartidas por los interactivos de m03-l16 (EDOs).
  Analizador de expresiones f(t, x) sin eval, integrador Runge-Kutta 4 con paso que se acorta cerca de una explosión,
  soluciones exactas de los problemas de la lección y texto SVG dentro de un <Plot>.
*/
import { createElement, type CSSProperties } from 'react';
import { usePlot, type Vec2 } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/** Número con signo menos tipográfico y sin «−0». */
export function num(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN';
  const r = Number(x.toFixed(digits));
  const s = (Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r).toFixed(digits);
  return s.replace('-', '−');
}

/** Número para LaTeX (con «-» normal, que KaTeX dibuja como menos). */
export function tn(x: number, digits = 2): string {
  const r = Number(x.toFixed(digits));
  return (Object.is(r, -0) ? 0 : r).toFixed(digits);
}

/** Notación científica con signo menos tipográfico: 1.2e-3 → «1.2e−3». */
export function sci(x: number, digits = 1): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN';
  if (x === 0) return '0';
  return x.toExponential(digits).replace('e+', 'e').replace(/-/g, '−');
}

/** Redondeo a centésimas para coordenadas SVG. */
export const px = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Expresiones f(t, x)                                                 */
/* ------------------------------------------------------------------ */

export type Fn2 = (t: number, x: number) => number;
type Node = (t: number, x: number) => number;

/** Potencia con raíces impares reales: (−8)^(1/3) = −2, como espera quien escribe x^(1/3). */
function realPow(b: number, e: number): number {
  if (b >= 0 || Number.isInteger(e)) return Math.pow(b, e);
  for (const q of [3, 5, 7, 9]) {
    const p = e * q;
    if (Math.abs(p - Math.round(p)) < 1e-9) return (Math.round(p) % 2 === 0 ? 1 : -1) * Math.pow(-b, e);
  }
  return NaN;
}

const FUNCS: Record<string, (v: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  exp: Math.exp,
  log: Math.log,
  ln: Math.log,
  sqrt: Math.sqrt,
  abs: Math.abs,
  tanh: Math.tanh,
  atan: Math.atan,
  sign: Math.sign,
  cbrt: Math.cbrt,
};

/**
 * Compila una expresión en t y x (por ejemplo «x*(1-x)», «sin(t) - x/2», «abs(x)^0.5»).
 * Operadores + − * / ^, paréntesis, constantes pi y e, y las funciones sin cos tan exp log sqrt abs tanh atan sign cbrt.
 * Un número seguido de una letra o de un paréntesis se multiplica («2x»). Devuelve un mensaje de error si no la entiende.
 */
export function compileExpr(src: string): { f: Fn2 } | { error: string } {
  const toks: string[] = [];
  const re = /\s*(\d+\.?\d*(?:e[+-]?\d+)?|\.\d+|[A-Za-zπ]+|\*\*|[-+*/^(),])/gy;
  let pos = 0;
  const s = src.replace(/,/g, '.').replace(/−/g, '-').trim();
  if (!s) return { error: 'Escribe una expresión en t y x.' };
  for (;;) {
    re.lastIndex = pos;
    const m = re.exec(s);
    if (!m) break;
    toks.push(m[1] === '**' ? '^' : m[1]);
    pos = re.lastIndex;
  }
  if (s.slice(pos).trim() !== '') return { error: `No entiendo «${s.slice(pos).trim().slice(0, 8)}».` };
  let i = 0;
  const peek = () => toks[i];
  const isNum = (k?: string) => !!k && /^[\d.]/.test(k);
  const isId = (k?: string) => !!k && /^[A-Za-zπ]/.test(k);

  const fail = (m: string): never => {
    throw new Error(m);
  };
  const atom = (): Node => {
    const k = toks[i++];
    if (k === undefined) return fail('La expresión está incompleta.');
    if (isNum(k)) {
      const v = Number(k);
      if (!Number.isFinite(v)) return fail(`Número no válido: ${k}.`);
      return () => v;
    }
    if (k === '(') {
      const e = expr();
      if (toks[i++] !== ')') return fail('Falta cerrar un paréntesis.');
      return e;
    }
    if (isId(k)) {
      const name = k.toLowerCase();
      if (name === 't') return (t) => t;
      if (name === 'x') return (_t, x) => x;
      if (name === 'pi' || name === 'π') return () => Math.PI;
      if (name === 'e') return () => Math.E;
      const fn = FUNCS[name];
      if (!fn) return fail(`Función o símbolo desconocido: «${k}».`);
      if (toks[i++] !== '(') return fail(`Escribe ${k}(…) con paréntesis.`);
      const e = expr();
      if (toks[i++] !== ')') return fail('Falta cerrar un paréntesis.');
      return (t, x) => fn(e(t, x));
    }
    return fail(`No esperaba «${k}».`);
  };
  const power = (): Node => {
    const b = atom();
    if (peek() === '^') {
      i++;
      const e = unary();
      return (t, x) => realPow(b(t, x), e(t, x));
    }
    return b;
  };
  const unary = (): Node => {
    if (peek() === '-') {
      i++;
      const e = unary();
      return (t, x) => -e(t, x);
    }
    if (peek() === '+') {
      i++;
      return unary();
    }
    return power();
  };
  const term = (): Node => {
    let a = unary();
    for (;;) {
      const k = peek();
      if (k === '*' || k === '/') {
        i++;
        const b = unary();
        const l = a;
        a = k === '*' ? (t, x) => l(t, x) * b(t, x) : (t, x) => l(t, x) / b(t, x);
      } else if ((isNum(toks[i - 1]) && (isId(k) || k === '(')) || (toks[i - 1] === ')' && (isId(k) || k === '(' || isNum(k)))) {
        const b = power();
        const l = a;
        a = (t, x) => l(t, x) * b(t, x);
      } else return a;
    }
  };
  const expr = (): Node => {
    let a = term();
    for (;;) {
      const k = peek();
      if (k === '+' || k === '-') {
        i++;
        const b = term();
        const l = a;
        a = k === '+' ? (t, x) => l(t, x) + b(t, x) : (t, x) => l(t, x) - b(t, x);
      } else return a;
    }
  };
  try {
    const e = expr();
    if (i < toks.length) return { error: `No esperaba «${toks[i]}».` };
    return { f: e };
  } catch (err) {
    return { error: (err as Error).message };
  }
}

/* ------------------------------------------------------------------ */
/* Integración numérica                                                */
/* ------------------------------------------------------------------ */

export interface Trajectory {
  pts: Vec2[];
  /** la solución salió de la ventana |x| ≤ bound antes de llegar a tFinal (explosión o fuga) */
  escaped: boolean;
  /** instante en el que se detuvo */
  tStop: number;
}

/** Un paso de Runge-Kutta 4 con h con signo. */
export function rk4Step(f: Fn2, t: number, x: number, h: number): number {
  const k1 = f(t, x);
  const k2 = f(t + h / 2, x + (h / 2) * k1);
  const k3 = f(t + h / 2, x + (h / 2) * k2);
  const k4 = f(t + h, x + h * k3);
  return x + (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
}

/**
 * Integra x' = f(t, x) desde (t0, x0) hasta tFinal (hacia delante o hacia atrás). El paso se acorta cuando |f| es grande
 * respecto de |x|, de modo que una explosión en tiempo finito se recorre con pasos del 5 % hasta superar |x| = bound.
 */
export function integrate(f: Fn2, t0: number, x0: number, tFinal: number, bound = 1e4, dtMax = 0.02, maxSteps = 9000): Trajectory {
  const dir = tFinal >= t0 ? 1 : -1;
  const pts: Vec2[] = [[t0, x0]];
  let t = t0;
  let x = x0;
  let escaped = false;
  for (let n = 0; n < maxSteps && dir * (tFinal - t) > 1e-12; n++) {
    const slope = Math.abs(f(t, x));
    if (!Number.isFinite(slope)) {
      escaped = true;
      break;
    }
    let h = Math.min(dtMax, (0.05 * (1 + Math.abs(x))) / Math.max(slope, 1e-9), dir * (tFinal - t));
    h = Math.max(h, 1e-9);
    const xn = rk4Step(f, t, x, dir * h);
    if (!Number.isFinite(xn) || Math.abs(xn) > bound) {
      escaped = true;
      if (Number.isFinite(xn)) {
        // recorta el último segmento al borde de la ventana
        const edge = Math.sign(xn) * bound;
        const frac = (edge - x) / (xn - x);
        pts.push([t + dir * h * Math.min(1, Math.max(0, frac)), edge]);
      }
      break;
    }
    t += dir * h;
    x = xn;
    pts.push([t, x]);
  }
  return { pts, escaped, tStop: pts[pts.length - 1][0] };
}

/** Solución en ambas direcciones, de tMin a tMax, como una sola polilínea. */
export function solveBoth(f: Fn2, t0: number, x0: number, tMin: number, tMax: number, bound = 1e4) {
  const fwd = integrate(f, t0, x0, tMax, bound);
  const bwd = integrate(f, t0, x0, tMin, bound);
  return { pts: [...bwd.pts.slice(1).reverse(), ...fwd.pts] as Vec2[], fwd, bwd };
}

/** Muestras uniformes de una solución escalar en [0, T] con RK4 de paso fijo (para figuras con muchas curvas). */
export function rk4Grid(f: Fn2, t0: number, x0: number, T: number, n: number): number[] {
  const h = T / n;
  const xs = [x0];
  let x = x0;
  for (let i = 0; i < n; i++) {
    x = rk4Step(f, t0 + i * h, x, h);
    xs.push(x);
  }
  return xs;
}

/* ------------------------------------------------------------------ */
/* Ganchos y SVG                                                       */
/* ------------------------------------------------------------------ */

/** Texto SVG en coordenadas matemáticas dentro de un <Plot> (tinta, no color de serie). */
export function PlotText({
  at,
  children,
  anchor = 'middle',
  offset = [0, 0],
  style,
}: {
  at: Vec2;
  children: string;
  anchor?: 'start' | 'middle' | 'end';
  offset?: Vec2;
  style?: CSSProperties;
}) {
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
