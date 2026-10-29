/*
  Utilidades compartidas por los interactivos de m04-l23 (distancias entre distribuciones y acoplamientos).
  Contiene: un marco SVG con ejes lineales o logarítmicos, marcas, caminos y formato; un solucionador exacto de
  transporte óptimo discreto (caminos mínimos sucesivos sobre la red residual, masas reales); el algoritmo húngaro
  O(n³) para asignación óptima; y funciones especiales (Φ, integración de Simpson). Todo es determinista.
*/
import { createElement as h, useId, type CSSProperties, type ReactNode } from 'react';

export { useNarrow, useWidth, num, rng, clamp } from '@/widgets/kit';

export const p2 = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Estilos comunes                                                     */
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

export const cellStyle: CSSProperties = { minWidth: 0 };

/** Color de un token mezclado con el fondo de las figuras: t = 0 fondo, t = 1 color puro. */
export const mixColor = (token: string, t: number) => `color-mix(in srgb, ${token} ${Math.round(Math.max(0, Math.min(1, t)) * 100)}%, var(--viz-surface))`;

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

const fmtTick = (v: number) => {
  const r = Math.abs(v) < 1e-9 ? 0 : Number(v.toPrecision(6));
  const s = String(r);
  return s.startsWith('-') ? `−${s.slice(1)}` : s;
};

/** Marcas de un eje logarítmico en base 2 o 10 (valores en unidades de log10) entre lo y hi. */
export function logTicks(lo: number, hi: number, values: number[]): Tick[] {
  return values.filter((v) => Math.log10(v) >= lo - 1e-9 && Math.log10(v) <= hi + 1e-9).map((v) => ({ v: Math.log10(v), label: fmtTick(v) }));
}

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

/** Número compacto con tres cifras significativas y signo menos tipográfico. */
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

/** Número con `d` decimales fijos y signo menos tipográfico. */
export const fx = (x: number, d = 3) => (Math.abs(x) < 0.5 * 10 ** -d ? (0).toFixed(d) : x.toFixed(d)).replace('-', '−');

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
  overlay?: ReactNode;
}

export const TXT: CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' };

/** Marco con rejilla, ejes y marcas; los hijos se recortan al área interior y `overlay` se dibuja sin recortar. */
export function Frame({ width, height, m, sx, sy, xTicks, yTicks, xLabel, yLabel, ariaLabel, children, overlay }: FrameProps) {
  const id = useId().replace(/:/g, '');
  const x0 = m.l;
  const x1 = width - m.r;
  const y0 = m.t;
  const y1 = height - m.b;
  return h(
    'svg',
    { viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', 'aria-label': ariaLabel, style: { display: 'block', maxWidth: '100%' } },
    h('defs', null, h('clipPath', { id }, h('rect', { x: x0, y: y0 - 2, width: Math.max(1, x1 - x0), height: Math.max(1, y1 - y0 + 4) }))),
    h(
      'g',
      { 'aria-hidden': true },
      ...xTicks.map((t, i) => h('line', { key: `gx${i}`, x1: sx(t.v), x2: sx(t.v), y1: y0, y2: y1, stroke: 'var(--viz-grid)', strokeWidth: t.minor ? 0.5 : 1 })),
      ...yTicks.map((t, i) => h('line', { key: `gy${i}`, y1: sy(t.v), y2: sy(t.v), x1: x0, x2: x1, stroke: 'var(--viz-grid)', strokeWidth: t.minor ? 0.5 : 1 })),
      h('line', { x1: x0, x2: x1, y1: y1, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }),
      h('line', { x1: x0, x2: x0, y1: y0, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }),
      ...xTicks.filter((t) => t.label).map((t, i) => h('text', { key: `tx${i}`, x: sx(t.v), y: y1 + 15, textAnchor: 'middle', style: TXT }, t.label)),
      ...yTicks.filter((t) => t.label).map((t, i) => h('text', { key: `ty${i}`, x: x0 - 6, y: p2(sy(t.v) + 3.8), textAnchor: 'end', style: TXT }, t.label)),
      xLabel ? h('text', { x: p2((x0 + x1) / 2), y: height - 4, textAnchor: 'middle', style: { ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' } }, xLabel) : null,
      yLabel ? h('text', { x: x0 + 4, y: y0 - 6, textAnchor: 'start', style: { ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' } }, yLabel) : null,
    ),
    h('g', { clipPath: `url(#${id})` }, children),
    overlay ?? null,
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

const PX_LIM = 5000;
const cyl = (y: number) => Math.max(-PX_LIM, Math.min(PX_LIM, y));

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
    d += `${pen ? 'L' : 'M'}${sx(xs[i])},${p2(cyl(sy(y)))}`;
    pen = true;
  }
  return d;
}

/** Área entre una curva y la línea y = base. */
export function areaPath(xs: ArrayLike<number>, ys: ArrayLike<number>, sx: Scale, sy: Scale, base = 0): string {
  const n = xs.length;
  if (!n) return '';
  let d = `M${sx(xs[0])},${sy(base)}`;
  for (let i = 0; i < n; i++) d += `L${sx(xs[i])},${p2(cyl(sy(ys[i])))}`;
  return d + `L${sx(xs[n - 1])},${sy(base)}Z`;
}

/* ------------------------------------------------------------------ */
/* Funciones especiales                                                */
/* ------------------------------------------------------------------ */

/** erfc con error relativo < 1.2e-7 (Numerical Recipes, Chebyshev). */
export function erfc(x: number): number {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const r =
    t *
    Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  return x >= 0 ? r : 2 - r;
}
export const normCdf = (z: number) => 0.5 * erfc(-z / Math.SQRT2);
export const normPdf = (z: number) => Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);

/** Regla de Simpson compuesta con n subintervalos (n par). */
export function simpson(f: (x: number) => number, a: number, b: number, n = 400): number {
  const hh = (b - a) / n;
  let s = f(a) + f(b);
  for (let i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * f(a + i * hh);
  return (s * hh) / 3;
}

/* ------------------------------------------------------------------ */
/* Transporte óptimo discreto exacto                                   */
/* ------------------------------------------------------------------ */

/**
 * Plan óptimo entre p (n masas) y q (m masas) con coste C (n×m), ambas con la misma masa total.
 * Caminos mínimos sucesivos (Bellman-Ford) sobre la red residual: arcos i → j de coste C[i][j] y capacidad
 * infinita, arcos inversos j → i de coste −C[i][j] y capacidad igual al flujo actual. Cada aumento satura una
 * oferta, una demanda o un arco inverso, así que termina en pocas iteraciones para tamaños pequeños (≤ 20).
 */
export function solveOT(p: number[], q: number[], C: number[][]): { plan: number[][]; cost: number } {
  const n = p.length;
  const m = q.length;
  const EPS = 1e-13;
  const plan = Array.from({ length: n }, () => new Array<number>(m).fill(0));
  const sup = p.slice();
  const dem = q.slice();
  // nodos: 0..n-1 orígenes, n..n+m-1 destinos
  const N = n + m;
  for (let iter = 0; iter < 4 * (n + m) * (n + m); iter++) {
    let left = 0;
    for (let i = 0; i < n; i++) left += Math.max(0, sup[i]);
    if (left < 1e-11) break;
    const dist = new Array<number>(N).fill(Infinity);
    const prev = new Array<number>(N).fill(-1);
    for (let i = 0; i < n; i++) if (sup[i] > EPS) dist[i] = 0;
    for (let round = 0; round < N; round++) {
      let changed = false;
      for (let i = 0; i < n; i++) {
        if (dist[i] === Infinity) continue;
        for (let j = 0; j < m; j++) {
          const nd = dist[i] + C[i][j];
          if (nd < dist[n + j] - 1e-12) {
            dist[n + j] = nd;
            prev[n + j] = i;
            changed = true;
          }
        }
      }
      for (let j = 0; j < m; j++) {
        if (dist[n + j] === Infinity) continue;
        for (let i = 0; i < n; i++) {
          if (plan[i][j] <= EPS) continue;
          const nd = dist[n + j] - C[i][j];
          if (nd < dist[i] - 1e-12) {
            dist[i] = nd;
            prev[i] = n + j;
            changed = true;
          }
        }
      }
      if (!changed) break;
    }
    // destino con demanda pendiente y distancia mínima
    let best = -1;
    for (let j = 0; j < m; j++) if (dem[j] > EPS && dist[n + j] < Infinity && (best < 0 || dist[n + j] < dist[n + best])) best = j;
    if (best < 0) break;
    // reconstruye el camino y su cuello de botella
    const path: number[] = [];
    let v = n + best;
    let guard = 0;
    while (v >= 0 && guard++ < 4 * N) {
      path.push(v);
      if (v < n && prev[v] < 0) break;
      v = prev[v];
    }
    path.reverse();
    const src = path[0];
    let amt = Math.min(sup[src], dem[best]);
    for (let k = 0; k + 1 < path.length; k++) {
      const a = path[k];
      const b = path[k + 1];
      if (a >= n) amt = Math.min(amt, plan[b][a - n]); // arco inverso destino → origen
    }
    if (!(amt > EPS)) break;
    for (let k = 0; k + 1 < path.length; k++) {
      const a = path[k];
      const b = path[k + 1];
      if (a < n) plan[a][b - n] += amt;
      else plan[b][a - n] -= amt;
    }
    sup[src] -= amt;
    dem[best] -= amt;
  }
  let cost = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) cost += plan[i][j] * C[i][j];
  return { plan, cost };
}

/* ------------------------------------------------------------------ */
/* Asignación óptima (algoritmo húngaro, O(n³))                        */
/* ------------------------------------------------------------------ */

/** Devuelve perm con perm[i] = columna asignada a la fila i, minimizando Σ C[i, perm[i]]. C es n×n en fila mayor. */
export function hungarian(C: Float64Array, n: number): Int32Array {
  const u = new Float64Array(n + 1);
  const v = new Float64Array(n + 1);
  const pcol = new Int32Array(n + 1); // pcol[j] = fila asignada a la columna j (1-indexado)
  const way = new Int32Array(n + 1);
  const minv = new Float64Array(n + 1);
  const used = new Uint8Array(n + 1);
  for (let i = 1; i <= n; i++) {
    pcol[0] = i;
    let j0 = 0;
    minv.fill(Infinity);
    used.fill(0);
    do {
      used[j0] = 1;
      const i0 = pcol[j0];
      let delta = Infinity;
      let j1 = 0;
      const row = (i0 - 1) * n;
      for (let j = 1; j <= n; j++) {
        if (used[j]) continue;
        const cur = C[row + j - 1] - u[i0] - v[j];
        if (cur < minv[j]) {
          minv[j] = cur;
          way[j] = j0;
        }
        if (minv[j] < delta) {
          delta = minv[j];
          j1 = j;
        }
      }
      for (let j = 0; j <= n; j++) {
        if (used[j]) {
          u[pcol[j]] += delta;
          v[j] -= delta;
        } else minv[j] -= delta;
      }
      j0 = j1;
    } while (pcol[j0] !== 0);
    do {
      const j1 = way[j0];
      pcol[j0] = pcol[j1];
      j0 = j1;
    } while (j0);
  }
  const perm = new Int32Array(n);
  for (let j = 1; j <= n; j++) if (pcol[j] > 0) perm[pcol[j] - 1] = j - 1;
  return perm;
}
