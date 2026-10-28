import { createElement, type CSSProperties } from 'react';
import { usePlot, r2, rng, type Vec2 } from '@/widgets/kit';

/*
  Utilidades compartidas por los interactivos de m03-l11 (integrales múltiples y cambio de variables):
  funciones especiales (Gamma, error), cuadratura de Gauss-Legendre, texto y celdas dentro de un <Plot>,
  y el catálogo de transformaciones 2D del interactivo de empuje de densidades.
*/

/* ------------------------------------------------------------------ */
/* Funciones especiales                                                */
/* ------------------------------------------------------------------ */

const LANCZOS = [
  0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012,
  9.9843695780195716e-6, 1.5056327351493116e-7,
];

/** log Γ(x) para x > 0 (aproximación de Lanczos, error relativo ~1e-15). */
export function lgamma(x: number): number {
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
  const z = x - 1;
  let a = LANCZOS[0];
  const t = z + 7.5;
  for (let i = 1; i < 9; i++) a += LANCZOS[i] / (z + i);
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(a);
}

export const gamma = (x: number) => Math.exp(lgamma(x));

/** log del volumen de la bola unidad de ℝⁿ: (n/2) ln π − ln Γ(n/2 + 1). */
export const logBallVolume = (n: number) => r9((n / 2) * Math.log(Math.PI) - lgamma(n / 2 + 1));
export const ballVolume = (n: number) => r9(Math.exp(logBallVolume(n)));

/** Redondea a 9 cifras significativas: servidor y navegador pueden diferir en el último bit de exp/log/pow y eso rompe la hidratación. */
export function r9(v: number): number {
  return Number.isFinite(v) && v !== 0 ? Number(v.toPrecision(9)) : v;
}

/** Función error por su serie de Maclaurin (precisión de doble para |x| ≤ 6; fuera, ±1). */
export function erf(x: number): number {
  const ax = Math.abs(x);
  if (ax > 6) return Math.sign(x);
  // erf(x) = 2/√π · e^{−x²} Σ_{k≥0} 2^k x^{2k+1} / (1·3·5···(2k+1))
  let term = ax;
  let sum = ax;
  for (let k = 1; k < 200; k++) {
    term *= (2 * ax * ax) / (2 * k + 1);
    sum += term;
    if (term < 1e-17 * sum) break;
  }
  return Math.sign(x) * ((2 / Math.sqrt(Math.PI)) * Math.exp(-ax * ax) * sum);
}

/* ------------------------------------------------------------------ */
/* Cuadratura de Gauss-Legendre en [a, b]                              */
/* ------------------------------------------------------------------ */

const glCache = new Map<number, { x: number[]; w: number[] }>();

/** Nodos y pesos de Gauss-Legendre de n puntos en [-1, 1] (Newton sobre los ceros de P_n). */
export function gaussLegendre(n: number) {
  const hit = glCache.get(n);
  if (hit) return hit;
  const x: number[] = [];
  const w: number[] = [];
  for (let i = 0; i < n; i++) {
    let z = Math.cos((Math.PI * (i + 0.75)) / (n + 0.5));
    let dp = 1;
    for (let it = 0; it < 60; it++) {
      let p0 = 1;
      let p1 = z;
      for (let k = 2; k <= n; k++) {
        const p2 = ((2 * k - 1) * z * p1 - (k - 1) * p0) / k;
        p0 = p1;
        p1 = p2;
      }
      dp = (n * (z * p1 - p0)) / (z * z - 1);
      const dz = p1 / dp;
      z -= dz;
      if (Math.abs(dz) < 1e-15) break;
    }
    x.push(z);
    w.push(2 / ((1 - z * z) * dp * dp));
  }
  const out = { x, w };
  glCache.set(n, out);
  return out;
}

/** ∫_a^b f con Gauss-Legendre de n nodos. */
export function integrate(f: (t: number) => number, a: number, b: number, n = 24): number {
  const { x, w } = gaussLegendre(n);
  const h = (b - a) / 2;
  const m = (a + b) / 2;
  let s = 0;
  for (let i = 0; i < n; i++) s += w[i] * f(m + h * x[i]);
  return s * h;
}

/* ------------------------------------------------------------------ */
/* SVG dentro de un Plot                                               */
/* ------------------------------------------------------------------ */

/** Texto SVG en coordenadas matemáticas dentro de un <Plot> (tinta, no color de serie). */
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

/**
 * Celdas de un mapa de calor sobre una rejilla regular, dibujadas como una sola trayectoria por nivel de opacidad
 * (cientos de celdas siguen siendo pocos nodos). `values` va por filas desde abajo (j = 0 es la fila inferior).
 */
export function HeatCells({ nx, ny, x, y, values, vmax, color = 'var(--viz-1)', levels = 16 }: { nx: number; ny: number; x: Vec2; y: Vec2; values: ArrayLike<number>; vmax: number; color?: string; levels?: number }) {
  const { sx, sy } = usePlot();
  const paths: string[] = Array.from({ length: levels + 1 }, () => '');
  const dx = (x[1] - x[0]) / nx;
  const dy = (y[1] - y[0]) / ny;
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const v = values[j * nx + i];
      if (!(v > 0)) continue;
      const l = Math.min(levels, Math.max(1, Math.ceil((v / vmax) * levels)));
      const xa = r2(sx(x[0] + i * dx));
      const xb = r2(sx(x[0] + (i + 1) * dx));
      const ya = r2(sy(y[0] + (j + 1) * dy));
      const yb = r2(sy(y[0] + j * dy));
      paths[l] += `M${xa} ${ya}H${xb}V${yb}H${xa}Z`;
    }
  }
  return createElement(
    'g',
    null,
    ...paths.map((d, l) =>
      d ? createElement('path', { key: l, d, fill: color, fillOpacity: r2(0.06 + (0.92 * l) / levels), stroke: 'none', shapeRendering: 'crispEdges' }) : null,
    ),
  );
}

/**
 * Celdas poligonales (imágenes de la malla) con relleno por nivel y contorno fino. `level[k]` en [0, levels]; 0 = sin relleno.
 */
export function PolyCells({ polys, level, levels = 12, color = 'var(--viz-2)', stroke = 'var(--ink-3)', strokeOpacity = 0.55 }: { polys: Vec2[][]; level?: number[]; levels?: number; color?: string; stroke?: string; strokeOpacity?: number }) {
  const { sx, sy } = usePlot();
  const fills: string[] = Array.from({ length: levels + 1 }, () => '');
  let outline = '';
  polys.forEach((p, k) => {
    let d = '';
    p.forEach(([a, b], i) => {
      d += `${i ? 'L' : 'M'}${r2(sx(a))} ${r2(sy(b))}`;
    });
    d += 'Z';
    outline += d;
    if (level && level[k] > 0) fills[Math.min(levels, level[k])] += d;
  });
  return createElement(
    'g',
    null,
    ...fills.map((d, l) => (d ? createElement('path', { key: l, d, fill: color, fillOpacity: r2(0.08 + (0.8 * l) / levels), stroke: 'none' }) : null)),
    createElement('path', { d: outline, fill: 'none', stroke, strokeWidth: 0.8, strokeOpacity, strokeLinejoin: 'round', vectorEffect: 'non-scaling-stroke' }),
  );
}

/** Nube de puntos en un único <path> de círculos mínimos (miles de muestras). */
export function Cloud({ points, r = 1.4, color = 'var(--viz-1)', opacity = 0.5 }: { points: Vec2[]; r?: number; color?: string; opacity?: number }) {
  const { sx, sy, xDomain, yDomain } = usePlot();
  let d = '';
  for (const [x, y] of points) {
    if (x < xDomain[0] || x > xDomain[1] || y < yDomain[0] || y > yDomain[1]) continue;
    d += `M${r2(sx(x) - r)} ${r2(sy(y))}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
  }
  if (!d) return null;
  return createElement('path', { d, fill: color, fillOpacity: opacity, stroke: 'none' });
}

/* ------------------------------------------------------------------ */
/* Transformaciones 2D para el empuje de densidades                    */
/* ------------------------------------------------------------------ */

export type MapKey = 'polar' | 'boxmuller' | 'affine' | 'coupling';
export type Formula = 'ok' | 'none' | 'direct';

export interface MapSpec {
  key: MapKey;
  /** nombres de las coordenadas base y de la imagen, en TeX */
  baseTex: string;
  title: string;
  /** muestra de la densidad base */
  sample: (g: ReturnType<typeof rng>) => Vec2;
  /** log de la densidad base (−∞ fuera del soporte) */
  logp: (x: Vec2) => number;
  f: (x: Vec2) => Vec2;
  /** inversa analítica; null si y no está en la imagen */
  finv: (y: Vec2) => Vec2 | null;
  /** log |det J_f(x)| */
  logdet: (x: Vec2) => number;
  /** ventana de dibujo de la base y de la imagen */
  baseView: [Vec2, Vec2];
  imgView: [Vec2, Vec2];
  /** ventana (más amplia) donde se integra la predicción para la lectura de su masa */
  massView: [Vec2, Vec2];
  /** malla en la base: caja y número de celdas */
  box: [Vec2, Vec2];
  cells: [number, number];
  /** punto inicial de la celda seleccionada */
  sel: Vec2;
  /** texto explicativo: qué hace la transformación */
  story: string;
}

const TWO_PI = 2 * Math.PI;
const LOG_2PI = Math.log(TWO_PI);
const stdNormalLogp = (x: Vec2) => -0.5 * (x[0] * x[0] + x[1] * x[1]) - LOG_2PI;
const stdNormalSample = (g: ReturnType<typeof rng>): Vec2 => [g.normal(), g.normal()];
const wrapTwoPi = (a: number) => ((a % TWO_PI) + TWO_PI) % TWO_PI;

export function makeMap(key: MapKey, t: number): MapSpec {
  if (key === 'polar') {
    return {
      key,
      baseTex: '(r, \\theta)',
      title: 'Polares',
      sample: (g) => [g.uniform(), TWO_PI * g.uniform()],
      logp: (x) => (x[0] > 0 && x[0] <= 1 && x[1] >= 0 && x[1] <= TWO_PI ? -LOG_2PI : -Infinity),
      f: ([r, th]) => [r * Math.cos(th), r * Math.sin(th)],
      finv: (y) => {
        const r = Math.hypot(y[0], y[1]);
        return r > 1 || r === 0 ? null : [r, wrapTwoPi(Math.atan2(y[1], y[0]))];
      },
      logdet: ([r]) => Math.log(r),
      baseView: [[-0.05, 1.05], [-0.3, TWO_PI + 0.3]],
      imgView: [[-1.2, 1.2], [-1.2, 1.2]],
      massView: [[-1.05, 1.05], [-1.05, 1.05]],
      box: [[0, 1], [0, TWO_PI]],
      cells: [8, 16],
      sel: [0.3, 1.0],
      story: 'Si eliges $r$ y $\\theta$ uniformes en $(0, 1] \\times [0, 2\\pi)$, los puntos del disco no salen uniformes: el área de una celda es $r\\,\\dd r\\,\\dd\\theta$, y cerca del centro la misma celda base cubre muy poca área.',
    };
  }
  if (key === 'boxmuller') {
    return {
      key,
      baseTex: '(u_1, u_2)',
      title: 'Box-Muller',
      sample: (g) => [Math.max(g.uniform(), 1e-12), g.uniform()],
      logp: (x) => (x[0] > 0 && x[0] <= 1 && x[1] >= 0 && x[1] < 1 ? 0 : -Infinity),
      f: ([u1, u2]) => {
        const r = Math.sqrt(-2 * Math.log(u1));
        return [r * Math.cos(TWO_PI * u2), r * Math.sin(TWO_PI * u2)];
      },
      finv: (y) => {
        const r2y = y[0] * y[0] + y[1] * y[1];
        return [Math.exp(-r2y / 2), wrapTwoPi(Math.atan2(y[1], y[0])) / TWO_PI];
      },
      logdet: ([u1]) => LOG_2PI - Math.log(u1),
      baseView: [[-0.05, 1.05], [-0.05, 1.05]],
      imgView: [[-3.3, 3.3], [-3.3, 3.3]],
      massView: [[-7, 7], [-7, 7]],
      box: [[0.0111, 1], [0, 1]],
      cells: [8, 16],
      sel: [0.45, 0.3],
      story: 'Dos uniformes independientes $(u_1, u_2)$ se convierten en una gaussiana estándar. La densidad de la imagen es $e^{-\\norm{\\vb{y}}^2/2}/(2\\pi)$ y sale solo de dividir por $\\abs{\\det J} = 2\\pi/u_1$.',
    };
  }
  if (key === 'affine') {
    const th = 0.7 * t;
    const s1 = 1 + 0.9 * t;
    const s2 = 1 - 0.45 * t;
    const c = Math.cos(th);
    const s = Math.sin(th);
    const A = [[c * s1, -s * s2], [s * s1, c * s2]];
    const det = s1 * s2;
    const b: Vec2 = [0.5 * t, 0.3 * t];
    return {
      key,
      baseTex: '(x_1, x_2)',
      title: 'Afín',
      sample: stdNormalSample,
      logp: stdNormalLogp,
      f: (x) => [A[0][0] * x[0] + A[0][1] * x[1] + b[0], A[1][0] * x[0] + A[1][1] * x[1] + b[1]],
      finv: (y) => {
        const u = y[0] - b[0];
        const v = y[1] - b[1];
        return [(A[1][1] * u - A[0][1] * v) / det, (-A[1][0] * u + A[0][0] * v) / det];
      },
      logdet: () => Math.log(det),
      baseView: [[-3, 3], [-3, 3]],
      imgView: [[-5, 5], [-5, 5]],
      massView: [[-9, 9], [-9, 9]],
      box: [[-2.5, 2.5], [-2.5, 2.5]],
      cells: [10, 10],
      sel: [0.6, 0.4],
      story: 'Una transformación afín $\\vb{y} = \\mat{A}\\vb{x} + \\vb{b}$ tiene el mismo jacobiano $\\mat{A}$ en todas partes: todas las celdas se escalan por $\\abs{\\det\\mat{A}}$ y la gaussiana sigue siendo gaussiana.',
    };
  }
  const k = t;
  const s = (x1: number) => 0.8 * k * Math.tanh(1.2 * x1);
  const sh = (x1: number) => 0.9 * k * (x1 * x1 - 1);
  return {
    key,
    baseTex: '(x_1, x_2)',
    title: 'Acoplamiento',
    sample: stdNormalSample,
    logp: stdNormalLogp,
    f: ([x1, x2]) => [x1, x2 * Math.exp(s(x1)) + sh(x1)],
    finv: ([y1, y2]) => [y1, (y2 - sh(y1)) * Math.exp(-s(y1))],
    logdet: ([x1]) => s(x1),
    baseView: [[-3, 3], [-3, 3]],
    imgView: [[-4.5, 4.5], [-4.5, 4.5]],
    massView: [[-5.5, 5.5], [-7, 18]],
    box: [[-2.5, 2.5], [-2.5, 2.5]],
    cells: [10, 10],
    sel: [0.9, 0.5],
    story: 'Una capa de acoplamiento deja $x_1$ quieto y transforma $x_2$ con una escala y un desplazamiento que dependen de $x_1$. El jacobiano es triangular, así que $\\log\\abs{\\det J} = s(x_1)$ cuesta una sola evaluación.',
  };
}

/** densidad predicha en y según la fórmula elegida */
export function predictedDensity(spec: MapSpec, y: Vec2, formula: Formula): number {
  const x = spec.finv(y);
  if (!x) return 0;
  const lp = spec.logp(x);
  if (!Number.isFinite(lp)) return 0;
  const ld = spec.logdet(x);
  const v = formula === 'ok' ? Math.exp(lp - ld) : formula === 'none' ? Math.exp(lp) : Math.exp(lp + ld);
  return Math.min(v, 60);
}

/** polígono imagen de la celda [x0,x1]×[y0,y1] de la base (aristas muestreadas) */
export function cellImage(spec: MapSpec, x0: number, x1: number, y0: number, y1: number, m = 6): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i < m; i++) pts.push(spec.f([x0 + ((x1 - x0) * i) / m, y0]));
  for (let i = 0; i < m; i++) pts.push(spec.f([x1, y0 + ((y1 - y0) * i) / m]));
  for (let i = 0; i < m; i++) pts.push(spec.f([x1 - ((x1 - x0) * i) / m, y1]));
  for (let i = 0; i < m; i++) pts.push(spec.f([x0, y1 - ((y1 - y0) * i) / m]));
  return pts;
}

/** área (fórmula del cordón) de un polígono */
export function polyArea(p: Vec2[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const [a, b] = p[i];
    const [c, d] = p[(i + 1) % p.length];
    s += a * d - c * b;
  }
  return Math.abs(s) / 2;
}
