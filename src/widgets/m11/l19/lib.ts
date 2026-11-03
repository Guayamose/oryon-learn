/*
  Utilidades compartidas por los interactivos de m11-l19 (LightGBM y CatBoost).
  Contiene: marco SVG con ejes y rótulos con halo (las mismas piezas que en m11-l18), la sigmoide, la pérdida
  logística, discretización por cuantiles y un GBDT logístico mínimo por histogramas (árboles por niveles con la
  ganancia de Newton) que usa el interactivo de target statistics.
  Todo es determinista: la aleatoriedad la ponen los widgets con rng(seed) del kit.
*/
import { createElement as h, useId, type CSSProperties, type ReactNode } from 'react';

export { useNarrow, useWidth, num, clamp, r2, rng, pct } from '@/widgets/kit';

const p2 = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Modelo                                                              */
/* ------------------------------------------------------------------ */

export const sigmoid = (z: number) => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)));
/** log(1 + e^z) sin desbordamiento. */
export const softplus = (z: number) => (z > 0 ? z + Math.log1p(Math.exp(-z)) : Math.log1p(Math.exp(z)));
/** Pérdida logística de una etiqueta y ∈ {0, 1} con margen z. */
export const logLoss = (y: number, z: number) => softplus(z) - y * z;

/** Ganancia de Newton de un corte (sin el ½ y sin γ), como en LightGBM y scikit-learn. */
export const newtonGain = (GL: number, HL: number, GR: number, HR: number, lam: number) =>
  (GL * GL) / (HL + lam) + (GR * GR) / (HR + lam) - ((GL + GR) * (GL + GR)) / (HL + HR + lam);

/** Umbrales por cuantiles (como mucho maxBin − 1) de una lista de valores. */
export function quantileThresholds(values: number[], maxBin: number): number[] {
  const s = [...values].sort((a, b) => a - b);
  const uniq: number[] = [];
  for (const v of s) if (!uniq.length || v > uniq[uniq.length - 1]) uniq.push(v);
  if (uniq.length <= 1) return [];
  if (uniq.length <= maxBin) return uniq.slice(1).map((v, i) => (uniq[i] + v) / 2);
  const out: number[] = [];
  for (let k = 1; k < maxBin; k++) {
    const pos = (k / maxBin) * (s.length - 1);
    const lo = Math.floor(pos);
    const t = s[lo] + (pos - lo) * (s[Math.min(lo + 1, s.length - 1)] - s[lo]);
    if (!out.length || t > out[out.length - 1]) out.push(t);
  }
  return out;
}

/** Cubo de un valor: número de umbrales estrictamente menores que él (regla x ≤ umbral a la izquierda). */
export function binOf(thr: number[], v: number): number {
  let lo = 0;
  let hi = thr.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (v <= thr[m]) hi = m;
    else lo = m + 1;
  }
  return lo;
}

export interface GbdtResult {
  /** pérdida logística media en entrenamiento y en prueba tras cada ronda (índice 0: modelo constante) */
  trainLoss: number[];
  testLoss: number[];
  /** suma de las ganancias de los cortes por variable */
  importance: number[];
}

/**
 * GBDT logístico mínimo por histogramas: árboles por niveles de profundidad `depth`, ganancia de Newton con λ,
 * `minLeaf` ejemplos por hoja y tasa `eta`. Las variables llegan ya discretizadas (cubo de cada fila).
 */
export function fitGbdt(
  bins: number[][],
  nbins: number[],
  y: number[],
  testBins: number[][],
  yTest: number[],
  { rounds = 40, eta = 0.2, depth = 3, lam = 1, minLeaf = 5 } = {},
): GbdtResult {
  const n = y.length;
  const d = bins.length;
  const nt = yTest.length;
  const B = Math.max(...nbins);
  const mean = y.reduce((a, b) => a + b, 0) / n;
  const F0 = Math.log(mean / (1 - mean));
  const F = new Float64Array(n).fill(F0);
  const Ft = new Float64Array(nt).fill(F0);
  const loss = (ys: number[], Fs: Float64Array) => {
    let s = 0;
    for (let i = 0; i < ys.length; i++) s += logLoss(ys[i], Fs[i]);
    return s / ys.length;
  };
  const trainLoss = [loss(y, F)];
  const testLoss = [loss(yTest, Ft)];
  const importance = new Array(d).fill(0);
  const g = new Float64Array(n);
  const hh = new Float64Array(n);
  for (let t = 0; t < rounds; t++) {
    for (let i = 0; i < n; i++) {
      const p = sigmoid(F[i]);
      g[i] = p - y[i];
      hh[i] = p * (1 - p);
    }
    // nodos: corte (k, b) e hijos, o hoja; las filas guardan su nodo actual
    const nodes: { k: number; b: number; l: number; r: number }[] = [{ k: -1, b: -1, l: -1, r: -1 }];
    const node = new Int32Array(n);
    const nodeT = new Int32Array(nt);
    let level = [0];
    for (let lev = 0; lev < depth && level.length; lev++) {
      const slot = new Map<number, number>();
      level.forEach((q, j) => slot.set(q, j));
      const L = level.length;
      const G = new Float64Array(L * d * B);
      const H = new Float64Array(L * d * B);
      const C = new Float64Array(L * d * B);
      for (let i = 0; i < n; i++) {
        const j = slot.get(node[i]);
        if (j === undefined) continue;
        for (let k = 0; k < d; k++) {
          const o = (j * d + k) * B + bins[k][i];
          G[o] += g[i];
          H[o] += hh[i];
          C[o] += 1;
        }
      }
      const next: number[] = [];
      level.forEach((q, j) => {
        let best = 1e-9;
        let bk = -1;
        let bb = -1;
        for (let k = 0; k < d; k++) {
          const o = (j * d + k) * B;
          let Gt = 0;
          let Ht = 0;
          let Ct = 0;
          for (let b = 0; b < nbins[k]; b++) {
            Gt += G[o + b];
            Ht += H[o + b];
            Ct += C[o + b];
          }
          let gl = 0;
          let hl = 0;
          let cl = 0;
          for (let b = 0; b < nbins[k] - 1; b++) {
            gl += G[o + b];
            hl += H[o + b];
            cl += C[o + b];
            if (cl < minLeaf || Ct - cl < minLeaf) continue;
            const gain = newtonGain(gl, hl, Gt - gl, Ht - hl, lam);
            if (gain > best) {
              best = gain;
              bk = k;
              bb = b;
            }
          }
        }
        if (bk < 0) return;
        importance[bk] += best;
        const l = nodes.length;
        nodes.push({ k: -1, b: -1, l: -1, r: -1 }, { k: -1, b: -1, l: -1, r: -1 });
        nodes[q] = { k: bk, b: bb, l, r: l + 1 };
        next.push(l, l + 1);
      });
      for (let i = 0; i < n; i++) {
        const nd = nodes[node[i]];
        if (nd.k >= 0) node[i] = bins[nd.k][i] <= nd.b ? nd.l : nd.r;
      }
      for (let i = 0; i < nt; i++) {
        const nd = nodes[nodeT[i]];
        if (nd.k >= 0) nodeT[i] = testBins[nd.k][i] <= nd.b ? nd.l : nd.r;
      }
      level = next;
    }
    const Gs = new Float64Array(nodes.length);
    const Hs = new Float64Array(nodes.length);
    for (let i = 0; i < n; i++) {
      Gs[node[i]] += g[i];
      Hs[node[i]] += hh[i];
    }
    for (let i = 0; i < n; i++) F[i] += (eta * -Gs[node[i]]) / (Hs[node[i]] + lam);
    for (let i = 0; i < nt; i++) Ft[i] += (eta * -Gs[nodeT[i]]) / (Hs[nodeT[i]] + lam);
    trainLoss.push(loss(y, F));
    testLoss.push(loss(yTest, Ft));
  }
  return { trainLoss, testLoss, importance };
}

/* ------------------------------------------------------------------ */
/* Escalas y marcas                                                    */
/* ------------------------------------------------------------------ */

export type Scale = (v: number) => number;
export const scaleOf =
  (d0: number, d1: number, p0: number, p1: number): Scale =>
  (v) =>
    p2(p0 + ((v - d0) / (d1 - d0)) * (p1 - p0));

export interface Tick {
  v: number;
  label?: string;
}

const fmtTick = (v: number) => {
  const r = Math.abs(v) < 1e-12 ? 0 : Number(v.toPrecision(6));
  const s = String(r);
  return s.startsWith('-') ? `−${s.slice(1)}` : s;
};

export function linearTicks(lo: number, hi: number, target = 5, fmt: (v: number) => string = fmtTick): Tick[] {
  const raw = (hi - lo) / target;
  if (!(raw > 0) || !Number.isFinite(raw)) return [{ v: lo, label: fmt(lo) }];
  const pow = 10 ** Math.floor(Math.log10(raw));
  const nn = raw / pow;
  const step = (nn < 1.5 ? 1 : nn < 3.5 ? 2 : nn < 7.5 ? 5 : 10) * pow;
  const out: Tick[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) {
    const vv = Number(v.toPrecision(10));
    out.push({ v: vv, label: fmt(vv) });
  }
  return out;
}

/** Ruta SVG de una polilínea. */
export const pathOf = (pts: [number, number][]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${p2(x)},${p2(y)}`).join('');

/* ------------------------------------------------------------------ */
/* Marco SVG con ejes                                                  */
/* ------------------------------------------------------------------ */

export interface Margin {
  l: number;
  r: number;
  t: number;
  b: number;
}

export const TXT: CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' };

export const panelTitle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ink-2)',
  margin: '0.1rem 0 0.25rem 0.25rem',
  lineHeight: 1.35,
};

export function Frame({
  width,
  height,
  m,
  sx,
  sy,
  xTicks,
  yTicks,
  xLabel,
  yLabel,
  ariaLabel,
  children,
  clip = true,
  grid = true,
}: {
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
  clip?: boolean;
  grid?: boolean;
}) {
  const id = useId().replace(/:/g, '');
  const x0 = m.l;
  const x1 = width - m.r;
  const y0 = m.t;
  const y1 = height - m.b;
  return h(
    'svg',
    {
      viewBox: `0 0 ${width} ${height}`,
      width,
      height,
      role: 'img',
      'aria-label': ariaLabel,
      style: { display: 'block', maxWidth: '100%' },
    },
    h('defs', null, h('clipPath', { id }, h('rect', { x: x0, y: y0 - 2, width: Math.max(1, x1 - x0), height: Math.max(1, y1 - y0 + 4) }))),
    h(
      'g',
      { 'aria-hidden': true },
      ...(grid ? xTicks.map((t, i) => h('line', { key: `gx${i}`, x1: sx(t.v), x2: sx(t.v), y1: y0, y2: y1, stroke: 'var(--viz-grid)', strokeWidth: 1 })) : []),
      ...(grid ? yTicks.map((t, i) => h('line', { key: `gy${i}`, y1: sy(t.v), y2: sy(t.v), x1: x0, x2: x1, stroke: 'var(--viz-grid)', strokeWidth: 1 })) : []),
      h('line', { x1: x0, x2: x1, y1: y1, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }),
      yTicks.length ? h('line', { x1: x0, x2: x0, y1: y0, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }) : null,
      ...xTicks.filter((t) => t.label).map((t, i) => h('text', { key: `tx${i}`, x: sx(t.v), y: y1 + 15, textAnchor: 'middle', style: TXT }, t.label)),
      ...yTicks.filter((t) => t.label).map((t, i) => h('text', { key: `ty${i}`, x: x0 - 6, y: p2(sy(t.v) + 3.8), textAnchor: 'end', style: TXT }, t.label)),
      xLabel ? h('text', { x: p2((x0 + x1) / 2), y: height - 4, textAnchor: 'middle', style: { ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' } }, xLabel) : null,
      yLabel ? h('text', { x: x0, y: 11, textAnchor: 'start', style: { ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' } }, yLabel) : null,
    ),
    h('g', clip ? { clipPath: `url(#${id})` } : null, children),
  );
}

/** Texto SVG con halo del color de fondo. */
export function SvgText({
  x,
  y,
  children,
  anchor = 'start',
  color = 'var(--ink-2)',
  size = 11,
  weight = 600,
}: {
  x: number;
  y: number;
  children: ReactNode;
  anchor?: 'start' | 'middle' | 'end';
  color?: string;
  size?: number;
  weight?: number;
}) {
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

/** Coordenadas del puntero en el sistema del viewBox de un SVG. */
export function svgPoint(e: { clientX: number; clientY: number; currentTarget: Element }, width: number, height: number): [number, number] {
  const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
  return [((e.clientX - r.left) / r.width) * width, ((e.clientY - r.top) / r.height) * height];
}
