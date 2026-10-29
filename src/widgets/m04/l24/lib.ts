/*
  Utilidades compartidas por los interactivos de m04-l24 (matrices aleatorias y concentración matricial).
  Contiene: un marco SVG con ejes lineales o logarítmicos (el kit solo dibuja ejes dentro del plano), marcas y caminos,
  un autovalorador simétrico (tridiagonalización de Householder más QL implícito, O(n³) sin dependencias), la
  iteración inversa para el autovector superior, muestreadores de entradas con varias leyes, las densidades del
  semicírculo y de Marchenko-Pastur con sus cuantiles, las predicciones BBP y la escala de Tracy-Widom del borde.
  Todo es determinista (semillas).
*/
import { createElement as h, useId, type CSSProperties, type ReactNode } from 'react';
import { rng } from '@/widgets/kit';

export { useNarrow, useWidth, num, rng } from '@/widgets/kit';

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

/** Marcas de un eje logarítmico (en unidades de log10) entre lo y hi, con 1, 2 y 5 de cada década. */
export function logTicks(lo: number, hi: number): Tick[] {
  const out: Tick[] = [];
  for (let k = Math.floor(lo); k <= Math.ceil(hi); k++) {
    for (const m of [1, 2, 3, 4, 5, 6, 7, 8, 9]) {
      const v = k + Math.log10(m);
      if (v < lo - 1e-9 || v > hi + 1e-9) continue;
      const val = m * 10 ** k;
      const label = m === 1 || m === 2 || m === 5 ? fmtTick(Number(val.toPrecision(3))) : undefined;
      out.push({ v, label, minor: m !== 1 });
    }
  }
  return out;
}

/** Número compacto con `digits` cifras significativas y signo menos tipográfico. */
export function sig(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  if (x === 0) return '0';
  const s = String(Number(x.toPrecision(digits)));
  return s.replace('-', '−');
}

/** Decimales fijos con signo menos tipográfico. */
export const fix = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d).replace('-', '−') : '…');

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
    h('defs', null, h('clipPath', { id }, h('rect', { x: x0, y: y0 - 2, width: Math.max(1, x1 - x0), height: Math.max(1, y1 - y0 + 2) }))),
    h(
      'g',
      { 'aria-hidden': true },
      ...xTicks.map((t, i) => h('line', { key: `gx${i}`, x1: sx(t.v), x2: sx(t.v), y1: y0, y2: y1, stroke: 'var(--viz-grid)', strokeWidth: t.minor ? 0.5 : 1, opacity: t.minor ? 0.7 : 1 })),
      ...yTicks.map((t, i) => h('line', { key: `gy${i}`, y1: sy(t.v), y2: sy(t.v), x1: x0, x2: x1, stroke: 'var(--viz-grid)', strokeWidth: t.minor ? 0.5 : 1, opacity: t.minor ? 0.7 : 1 })),
      h('line', { x1: x0, x2: x1, y1: y1, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }),
      h('line', { x1: x0, x2: x0, y1: y0, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }),
      ...xTicks.filter((t) => t.label).map((t, i) => h('text', { key: `tx${i}`, x: sx(t.v), y: y1 + 15, textAnchor: 'middle', style: TXT }, t.label)),
      ...yTicks.filter((t) => t.label).map((t, i) => h('text', { key: `ty${i}`, x: x0 - 6, y: p2(sy(t.v) + 3.8), textAnchor: 'end', style: TXT }, t.label)),
      xLabel ? h('text', { x: p2((x0 + x1) / 2), y: height - 4, textAnchor: 'middle', style: { ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' } }, xLabel) : null,
      yLabel ? h('text', { x: x0 + 4, y: y0 + 11, textAnchor: 'start', style: { ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' } }, yLabel) : null,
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
    d += `${pen ? 'L' : 'M'}${sx(xs[i])},${cy(sy(y))}`;
    pen = true;
  }
  return d;
}

/** Área bajo una curva (hasta y = base). */
export function areaPath(xs: ArrayLike<number>, ys: ArrayLike<number>, sx: Scale, sy: Scale, base = 0): string {
  const n = xs.length;
  if (!n) return '';
  let d = `M${sx(xs[0])},${cy(sy(base))}`;
  for (let i = 0; i < n; i++) d += `L${sx(xs[i])},${cy(sy(Number.isFinite(ys[i]) ? ys[i] : base))}`;
  return d + `L${sx(xs[n - 1])},${cy(sy(base))}Z`;
}

/** Histograma normalizado como densidad: cuenta / (total · anchura). Devuelve también lo que cae fuera. */
export function histDensity(vals: ArrayLike<number>, lo: number, hi: number, bins: number, total = vals.length) {
  const c = new Float64Array(bins);
  let below = 0;
  let above = 0;
  const w = (hi - lo) / bins;
  for (let i = 0; i < vals.length; i++) {
    const k = Math.floor((vals[i] - lo) / w);
    if (k < 0) below++;
    else if (k >= bins) above++;
    else c[k]++;
  }
  const dens = Array.from(c, (x) => x / (total * w));
  return { dens, below, above, w };
}

/* ------------------------------------------------------------------ */
/* Álgebra lineal simétrica                                            */
/* ------------------------------------------------------------------ */

const pythag = (a: number, b: number) => {
  const aa = Math.abs(a);
  const bb = Math.abs(b);
  if (aa > bb) return aa * Math.sqrt(1 + (bb / aa) ** 2);
  return bb === 0 ? 0 : bb * Math.sqrt(1 + (aa / bb) ** 2);
};

/**
 * Autovalores de una matriz simétrica n×n guardada por filas (solo se lee el triángulo inferior; se destruye).
 * Householder a tridiagonal (tred2 sin vectores) y QL implícito con desplazamientos (tqli). Devuelve orden ascendente.
 */
export function symEigvals(a: Float64Array, n: number): Float64Array {
  const d = new Float64Array(n);
  const e = new Float64Array(n);
  for (let i = n - 1; i > 0; i--) {
    const l = i - 1;
    let hh = 0;
    let scale = 0;
    const ri = i * n;
    if (l > 0) {
      for (let k = 0; k <= l; k++) scale += Math.abs(a[ri + k]);
      if (scale === 0) e[i] = a[ri + l];
      else {
        for (let k = 0; k <= l; k++) {
          a[ri + k] /= scale;
          hh += a[ri + k] * a[ri + k];
        }
        let f = a[ri + l];
        const g = f >= 0 ? -Math.sqrt(hh) : Math.sqrt(hh);
        e[i] = scale * g;
        hh -= f * g;
        a[ri + l] = f - g;
        f = 0;
        for (let j = 0; j <= l; j++) {
          let gg = 0;
          const rj = j * n;
          for (let k = 0; k <= j; k++) gg += a[rj + k] * a[ri + k];
          for (let k = j + 1; k <= l; k++) gg += a[k * n + j] * a[ri + k];
          e[j] = gg / hh;
          f += e[j] * a[ri + j];
        }
        const hk = f / (hh + hh);
        for (let j = 0; j <= l; j++) {
          const ff = a[ri + j];
          const gg = e[j] - hk * ff;
          e[j] = gg;
          const rj = j * n;
          for (let k = 0; k <= j; k++) a[rj + k] -= ff * e[k] + gg * a[ri + k];
        }
      }
    } else e[i] = a[ri + l];
    d[i] = hh;
  }
  for (let i = 0; i < n; i++) d[i] = a[i * n + i];
  // QL implícito sobre la tridiagonal (d, e)
  for (let i = 1; i < n; i++) e[i - 1] = e[i];
  if (n > 0) e[n - 1] = 0;
  for (let l = 0; l < n; l++) {
    let iter = 0;
    let m = l;
    do {
      for (m = l; m < n - 1; m++) {
        const dd = Math.abs(d[m]) + Math.abs(d[m + 1]);
        if (Math.abs(e[m]) <= Number.EPSILON * dd) break;
      }
      if (m !== l) {
        if (iter++ === 60) break;
        let g = (d[l + 1] - d[l]) / (2 * e[l]);
        let r = pythag(g, 1);
        g = d[m] - d[l] + e[l] / (g + (g >= 0 ? r : -r));
        let s = 1;
        let c = 1;
        let p = 0;
        let i = m - 1;
        let early = false;
        for (; i >= l; i--) {
          const f = s * e[i];
          const b = c * e[i];
          r = pythag(f, g);
          e[i + 1] = r;
          if (r === 0) {
            d[i + 1] -= p;
            e[m] = 0;
            early = true;
            break;
          }
          s = f / r;
          c = g / r;
          g = d[i + 1] - p;
          r = (d[i] - g) * s + 2 * c * b;
          p = s * r;
          d[i + 1] = g + p;
          g = c * r - b;
        }
        if (early) continue;
        d[l] -= p;
        e[l] = g;
        e[m] = 0;
      }
    } while (m !== l);
  }
  return d.sort();
}

/**
 * Autovector unitario del mayor autovalor `lam` de la simétrica S (n×n, por filas, sin modificar) por iteración
 * inversa: se factoriza σI − S (definida positiva para σ un poco mayor que lam) con Cholesky y se resuelve tres veces.
 */
export function topEigvec(S: Float64Array, n: number, lam: number): Float64Array {
  const sigma = lam + 1e-9 * Math.max(1, Math.abs(lam));
  const L = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let s = (i === j ? sigma : 0) - S[i * n + j];
      for (let k = 0; k < j; k++) s -= L[i * n + k] * L[j * n + k];
      if (i === j) L[i * n + i] = Math.sqrt(Math.max(s, 1e-300));
      else L[i * n + j] = s / L[j * n + j];
    }
  }
  let x = new Float64Array(n);
  const r = rng(12345);
  for (let i = 0; i < n; i++) x[i] = r.normal();
  for (let it = 0; it < 3; it++) {
    const y = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let s = x[i];
      for (let k = 0; k < i; k++) s -= L[i * n + k] * y[k];
      y[i] = s / L[i * n + i];
    }
    const z = new Float64Array(n);
    for (let i = n - 1; i >= 0; i--) {
      let s = y[i];
      for (let k = i + 1; k < n; k++) s -= L[k * n + i] * z[k];
      z[i] = s / L[i * n + i];
    }
    let nr = 0;
    for (let i = 0; i < n; i++) nr += z[i] * z[i];
    nr = Math.sqrt(nr);
    for (let i = 0; i < n; i++) z[i] /= nr;
    x = z;
  }
  return x;
}

/** Matriz de Gram ZᵀZ/n (d×d, completa) de Z n×d guardada por filas. */
export function gram(Z: Float64Array, n: number, d: number): Float64Array {
  const S = new Float64Array(d * d);
  for (let r = 0; r < n; r++) {
    const o = r * d;
    for (let i = 0; i < d; i++) {
      const zi = Z[o + i];
      if (zi === 0) continue;
      const si = i * d;
      for (let j = 0; j <= i; j++) S[si + j] += zi * Z[o + j];
    }
  }
  for (let i = 0; i < d; i++)
    for (let j = 0; j <= i; j++) {
      const v = S[i * d + j] / n;
      S[i * d + j] = v;
      S[j * d + i] = v;
    }
  return S;
}

/** ZZᵀ/n (n×n) de Z n×d: mismos autovalores no nulos que ZᵀZ/n. */
export function gramRows(Z: Float64Array, n: number, d: number): Float64Array {
  const S = new Float64Array(n * n);
  for (let i = 0; i < n; i++)
    for (let j = 0; j <= i; j++) {
      let s = 0;
      const oi = i * d;
      const oj = j * d;
      for (let k = 0; k < d; k++) s += Z[oi + k] * Z[oj + k];
      S[i * n + j] = s / n;
      S[j * n + i] = s / n;
    }
  return S;
}

/* ------------------------------------------------------------------ */
/* Leyes de las entradas                                               */
/* ------------------------------------------------------------------ */

export type EntryLaw = 'gauss' | 'rad' | 'unif' | 'heavy';

/** Muestreador de entradas de media 0 y varianza 1 (salvo 'heavy': colas de Pareto con α = 1.5, varianza infinita). */
export function sampler(law: EntryLaw, seed: number): () => number {
  const r = rng(seed);
  const SQ3 = Math.sqrt(3);
  // escala de 'heavy': mediana de |X| igual a la de una N(0, 1) (0.6745); mediana de U^(−1/α) − 1 es 2^(2/3) − 1
  const heavyScale = 0.6745 / (2 ** (2 / 3) - 1);
  switch (law) {
    case 'gauss':
      return () => r.normal();
    case 'rad':
      return () => (r.uniform() < 0.5 ? -1 : 1);
    case 'unif':
      return () => SQ3 * (2 * r.uniform() - 1);
    case 'heavy':
      return () => {
        const u = 1 - r.uniform();
        const m = u ** (-1 / 1.5) - 1;
        return (r.uniform() < 0.5 ? -1 : 1) * heavyScale * m;
      };
  }
}

/* ------------------------------------------------------------------ */
/* Densidades límite                                                   */
/* ------------------------------------------------------------------ */

/** Densidad del semicírculo de radio 2. */
export const semicircle = (x: number) => (Math.abs(x) >= 2 ? 0 : Math.sqrt(4 - x * x) / (2 * Math.PI));

/** Bordes del soporte de Marchenko-Pastur con cociente γ = d/n y varianza σ². */
export const mpEdges = (g: number, s2 = 1): [number, number] => [s2 * (1 - Math.sqrt(g)) ** 2, s2 * (1 + Math.sqrt(g)) ** 2];

/** Parte continua de la densidad de Marchenko-Pastur (integra min(1, 1/γ)). */
export function mpDensity(x: number, g: number, s2 = 1): number {
  const [lm, lp] = mpEdges(g, s2);
  if (x <= lm || x >= lp || x <= 0) return 0;
  return Math.sqrt((lp - x) * (x - lm)) / (2 * Math.PI * g * s2 * x);
}

/** Cuantil q de Marchenko-Pastur (γ ≤ 1, σ² = 1) por integración numérica con el cambio x = c + r cos θ. */
export function mpQuantile(g: number, q: number): number {
  const [lm, lp] = mpEdges(g);
  const c = (lm + lp) / 2;
  const rr = (lp - lm) / 2;
  const K = 2000;
  // x(θ) = c − r cos θ recorre [lm, lp]; dx = r sin θ dθ y la densidad lleva √((lp−x)(x−lm)) = r sin θ
  let acc = 0;
  let prevX = lm;
  const tot = Math.min(1, 1 / g);
  for (let k = 1; k <= K; k++) {
    const t0 = (Math.PI * (k - 1)) / K;
    const t1 = (Math.PI * k) / K;
    const tm = (t0 + t1) / 2;
    const x = c - rr * Math.cos(tm);
    const dens = (rr * Math.sin(tm)) ** 2 / (2 * Math.PI * g * x);
    const inc = (dens * (t1 - t0)) / tot;
    if (acc + inc >= q) {
      const f = (q - acc) / inc;
      const xa = c - rr * Math.cos(t0);
      const xb = c - rr * Math.cos(t1);
      return xa + f * (xb - xa);
    }
    acc += inc;
    prevX = x;
  }
  return Math.max(prevX, lp);
}

/** Predicción BBP para Σ = I + β uuᵀ con cociente γ: autovalor superior y solapamiento ⟨v̂, u⟩² en el límite. */
export function bbp(beta: number, g: number): { lam: number; overlap: number; above: boolean } {
  const th = Math.sqrt(g);
  if (beta <= th) return { lam: (1 + th) ** 2, overlap: 0, above: false };
  return { lam: (1 + beta) * (1 + g / beta), overlap: (1 - g / (beta * beta)) / (1 + g / beta), above: true };
}

/**
 * Centrado y escala del borde de Tracy-Widom para el mayor autovalor de ZᵀZ/n con Z n×d gaussiana (Johnstone, 2001),
 * con σ² = 1. El cuantil 0.99 de TW₁ es 2.02.
 */
export function twEdge(n: number, d: number) {
  const a = Math.sqrt(n - 1) + Math.sqrt(d);
  const mu = (a * a) / n;
  const sd = (a * (1 / Math.sqrt(n - 1) + 1 / Math.sqrt(d)) ** (1 / 3)) / n;
  return { mu, sd, q99: mu + 2.02 * sd };
}

/** Números de Catalan C₀..C₅. */
export const CATALAN = [1, 1, 2, 5, 14, 42];
