// Utilidades de m03-l19 (nociones de ecuaciones en derivadas parciales).
import { createElement, useRef, type CSSProperties, type PointerEvent as RPointerEvent } from 'react';
import { usePlot, r2, rng, type Vec2 } from '@/widgets/kit';

export { r2 };

/* ------------------------------------------------------------------ */
/* Ayudantes generales                                                 */
/* ------------------------------------------------------------------ */

/** Notación científica con el signo menos tipográfico. */
export function sci(x: number, d = 1): string {
  if (x === 0) return '0';
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  const s = x.toExponential(d).replace('e+', 'e');
  return s.startsWith('-') ? `−${s.slice(1)}` : s;
}

export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Error de Abramowitz y Stegun 7.1.26 (precisión de 1.5e-7). */
export function erf(x: number): number {
  const s = x < 0 ? -1 : 1;
  const a = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * a);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a);
  return s * y;
}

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

/** Capa transparente que convierte el arrastre del puntero en pinceladas en coordenadas matemáticas. */
export function PaintLayer({ onPaint, onStart, onEnd }: { onPaint: (p: Vec2, prev: Vec2 | null) => void; onStart?: () => void; onEnd?: () => void }) {
  const { svg, invert, width, height, xDomain, yDomain, sx, sy } = usePlot();
  const state = createRefLike();
  const toMath = (e: { clientX: number; clientY: number }): Vec2 => {
    const r = svg!.getBoundingClientRect();
    return invert(((e.clientX - r.left) * width) / r.width, ((e.clientY - r.top) * height) / r.height);
  };
  return createElement('rect', {
    x: sx(xDomain[0]),
    y: sy(yDomain[1]),
    width: sx(xDomain[1]) - sx(xDomain[0]),
    height: sy(yDomain[0]) - sy(yDomain[1]),
    fill: 'transparent',
    style: { cursor: 'crosshair', touchAction: 'none' },
    onPointerDown: (e: RPointerEvent<SVGRectElement>) => {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
      const p = toMath(e);
      state.prev = p;
      state.down = true;
      onStart?.();
      onPaint(p, null);
    },
    onPointerMove: (e: RPointerEvent<SVGRectElement>) => {
      if (!state.down) return;
      const p = toMath(e);
      onPaint(p, state.prev);
      state.prev = p;
    },
    onPointerUp: () => {
      if (state.down) onEnd?.();
      state.down = false;
      state.prev = null;
    },
    onPointerCancel: () => {
      state.down = false;
      state.prev = null;
    },
  });
}

function createRefLike(): { prev: Vec2 | null; down: boolean } {
  const r = useRef<{ prev: Vec2 | null; down: boolean }>({ prev: null, down: false });
  return r.current;
}

/* ------------------------------------------------------------------ */
/* Color para canvas                                                   */
/* ------------------------------------------------------------------ */

function hexToRgb(h: string): [number, number, number] {
  const s = h.trim();
  if (s.startsWith('rgb')) {
    const m = s.match(/[\d.]+/g) ?? ['0', '0', '0'];
    return [Number(m[0]), Number(m[1]), Number(m[2])];
  }
  let x = s.replace('#', '');
  if (x.length === 3) x = x.split('').map((ch) => ch + ch).join('');
  const n = parseInt(x.slice(0, 6), 16);
  if (Number.isNaN(n)) return [128, 128, 128];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function mix(c1: string, c2: string, t: number): string {
  const a = hexToRgb(c1);
  const b = hexToRgb(c2);
  const u = clamp(t, 0, 1);
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * u)},${Math.round(a[1] + (b[1] - a[1]) * u)},${Math.round(a[2] + (b[2] - a[2]) * u)})`;
}

/** Rampa divergente: v en [-1, 1] va de neg a pos pasando por mid. */
export function diverging(neg: string, mid: string, pos: string, v: number): string {
  return v < 0 ? mix(mid, neg, Math.min(1, -v)) : mix(mid, pos, Math.min(1, v));
}

/* ------------------------------------------------------------------ */
/* Calor en la recta (periodizada): Fourier y convolución              */
/* ------------------------------------------------------------------ */

export const HL = 8; // la barra es [-HL, HL) con condiciones periódicas (lejos de los bordes no se nota)
export const HN = 256;
export const HDX = (2 * HL) / HN;
export const HGRID: number[] = Array.from({ length: HN }, (_, i) => -HL + i * HDX);

let TAB: { C: Float64Array[]; S: Float64Array[] } | null = null;
function tables() {
  if (TAB) return TAB;
  const M = HN / 2;
  const C: Float64Array[] = [];
  const S: Float64Array[] = [];
  for (let m = 0; m <= M; m++) {
    const c = new Float64Array(HN);
    const s = new Float64Array(HN);
    for (let j = 0; j < HN; j++) {
      const ang = (2 * Math.PI * ((m * j) % HN)) / HN;
      c[j] = Math.cos(ang);
      s[j] = Math.sin(ang);
    }
    C.push(c);
    S.push(s);
  }
  TAB = { C, S };
  return TAB;
}

export interface Spec {
  a: number[];
  b: number[];
}

/** Coeficientes de Fourier reales de las muestras (m = 0..N/2): u_j = a0/2 + sum a_m cos + b_m sin. */
export function dft(u: number[]): Spec {
  const { C, S } = tables();
  const M = HN / 2;
  const a: number[] = [];
  const b: number[] = [];
  for (let m = 0; m <= M; m++) {
    let sa = 0;
    let sb = 0;
    const cm = C[m];
    const sm = S[m];
    for (let j = 0; j < HN; j++) {
      sa += u[j] * cm[j];
      sb += u[j] * sm[j];
    }
    a.push((2 * sa) / HN);
    b.push((2 * sb) / HN);
  }
  return { a, b };
}

/** Número de onda del modo m. */
export const kOf = (m: number) => (Math.PI * m) / HL;

/** Reconstruye las muestras multiplicando el modo de número de onda k por mult(k). */
export function synth(spec: Spec, mult: (k: number) => number): number[] {
  const { C, S } = tables();
  const M = HN / 2;
  const out = new Array<number>(HN).fill(0);
  const m0 = (spec.a[0] / 2) * mult(0);
  for (let j = 0; j < HN; j++) out[j] = m0;
  for (let m = 1; m < M; m++) {
    const w = mult(kOf(m));
    if (w === 0) continue;
    const am = spec.a[m] * w;
    const bm = spec.b[m] * w;
    const cm = C[m];
    const sm = S[m];
    for (let j = 0; j < HN; j++) out[j] += am * cm[j] + bm * sm[j];
  }
  const wN = mult(kOf(M));
  if (wN !== 0) {
    const cm = C[M];
    for (let j = 0; j < HN; j++) out[j] += (spec.a[M] / 2) * wN * cm[j];
  }
  return out;
}

export const heatSpectral = (spec: Spec, t: number) => synth(spec, (k) => Math.exp(-k * k * t));

/** Convolución periódica con el núcleo gaussiano de varianza 2t. */
export function heatConv(u0: number[], t: number): number[] {
  if (t < 1e-9) return u0.slice();
  const g = new Float64Array(HN);
  let s = 0;
  const L2 = 2 * HL;
  for (let d = 0; d < HN; d++) {
    let v = 0;
    for (let m = -1; m <= 1; m++) {
      const x = d * HDX + m * L2;
      v += Math.exp(-(x * x) / (4 * t));
    }
    g[d] = v;
    s += v;
  }
  const norm = 1 / (s * HDX);
  for (let d = 0; d < HN; d++) g[d] *= norm;
  const out = new Array<number>(HN);
  for (let i = 0; i < HN; i++) {
    let acc = 0;
    for (let j = 0; j < HN; j++) acc += u0[j] * g[(i - j + HN) % HN];
    out[i] = acc * HDX;
  }
  return out;
}

/** Núcleo del calor G_t(x) = (4 pi t)^(-1/2) exp(-x^2 / 4t). */
export const heatKernel = (x: number, t: number) => Math.exp(-(x * x) / (4 * t)) / Math.sqrt(4 * Math.PI * t);

/** Interpolación lineal de las muestras (periódica) en un punto x. */
export function sampleAt(u: number[], x: number): number {
  const f = (x + HL) / HDX;
  let i = Math.floor(f);
  const w = f - i;
  i = ((i % HN) + HN) % HN;
  return u[i] * (1 - w) + u[(i + 1) % HN] * w;
}

export const mass = (u: number[]) => u.reduce((s, v) => s + v, 0) * HDX;
export const energy = (u: number[]) => u.reduce((s, v) => s + v * v, 0) * HDX;

const edge = (x: number, a: number, b: number, w: number) => 0.5 * (Math.tanh((x - a) / w) - Math.tanh((x - b) / w));
const gauss = (x: number, m: number, s: number) => Math.exp(-0.5 * ((x - m) / s) ** 2);

export type HeatPresetKey = 'steps' | 'spikes' | 'comb' | 'noise' | 'delta';
export const HEAT_PRESETS: { value: HeatPresetKey; label: string }[] = [
  { value: 'steps', label: 'Dos escalones' },
  { value: 'spikes', label: 'Picos finos y anchos' },
  { value: 'comb', label: 'Peine (alta frecuencia)' },
  { value: 'noise', label: 'Ruido suave' },
  { value: 'delta', label: 'Casi una delta' },
];

export function heatPreset(k: HeatPresetKey): number[] {
  if (k === 'steps') return HGRID.map((x) => 0.6 * edge(x, -5.2, -2.6, 0.12) + edge(x, 0.8, 2.6, 0.12));
  if (k === 'spikes') return HGRID.map((x) => 0.9 * gauss(x, -4.5, 0.18) + 0.7 * gauss(x, -2.2, 0.18) + 1.0 * gauss(x, 1.0, 0.8) + 0.5 * gauss(x, 4.6, 0.35));
  if (k === 'comb') return HGRID.map((x) => (x > -5.5 && x < 5.5 ? 0.5 + 0.45 * Math.cos(2 * Math.PI * x / 1.0) : 0) * 0.8);
  if (k === 'noise') {
    const r = rng(11);
    const modes = Array.from({ length: 24 }, (_, m) => ({ a: r.normal() / (1 + 0.35 * m), p: r.uniform() * 2 * Math.PI }));
    return HGRID.map((x) => {
      const env = edge(x, -6, 6, 0.4);
      let v = 0.5;
      modes.forEach((q, m) => {
        v += 0.28 * q.a * Math.cos(((m + 1) * Math.PI * x) / 6 + q.p);
      });
      return Math.max(0, v) * env;
    });
  }
  return HGRID.map((x) => 1.0 * gauss(x, 0, 0.28));
}

/** Partículas brownianas: posiciones iniciales muestreadas de u0 y ruido normal fijo. */
export interface Swarm {
  x0: number[];
  z: number[];
  total: number;
}

export function makeSwarm(u0: number[], n: number, seed: number): Swarm {
  const r = rng(seed);
  const cum = new Float64Array(HN);
  let s = 0;
  for (let j = 0; j < HN; j++) {
    s += Math.max(0, u0[j]);
    cum[j] = s;
  }
  const x0: number[] = [];
  const z: number[] = [];
  for (let i = 0; i < n; i++) {
    const zi = r.normal();
    const target = r.uniform() * s;
    let lo = 0;
    let hi = HN - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] < target) lo = mid + 1;
      else hi = mid;
    }
    x0.push(s > 0 ? HGRID[lo] + (r.uniform() - 0.5) * HDX : 0);
    z.push(zi);
  }
  return { x0, z, total: s };
}

export function swarmAt(sw: Swarm, t: number): number[] {
  const sd = Math.sqrt(2 * Math.max(0, t));
  return sw.x0.map((x, i) => {
    const y = x + sd * sw.z[i];
    return ((((y + HL) % (2 * HL)) + 2 * HL) % (2 * HL)) - HL;
  });
}

/** Histograma normalizado a la masa de u0 (para superponerlo a u). */
export function swarmHistogram(xs: number[], bins: number, totalMass: number): { c: number; v: number }[] {
  const w = (2 * HL) / bins;
  const cnt = new Array<number>(bins).fill(0);
  for (const x of xs) cnt[clamp(Math.floor((x + HL) / w), 0, bins - 1)]++;
  return cnt.map((n, i) => ({ c: -HL + (i + 0.5) * w, v: (n / (xs.length * w)) * totalMass }));
}

/* ------------------------------------------------------------------ */
/* Transporte y Burgers                                                */
/* ------------------------------------------------------------------ */

export interface Bump {
  m: number;
  A: number;
}
export interface Prof {
  b1: Bump;
  b2: Bump;
  w: number;
}

export const DEFAULT_PROF: Prof = { b1: { m: -2, A: 1.0 }, b2: { m: 0.4, A: 0.55 }, w: 0.8 };

export const u0f = (p: Prof, x: number) => p.b1.A * Math.exp(-(((x - p.b1.m) / p.w) ** 2)) + p.b2.A * Math.exp(-(((x - p.b2.m) / p.w) ** 2));
export const du0f = (p: Prof, x: number) =>
  p.b1.A * Math.exp(-(((x - p.b1.m) / p.w) ** 2)) * (-2 * (x - p.b1.m)) / (p.w * p.w) + p.b2.A * Math.exp(-(((x - p.b2.m) / p.w) ** 2)) * (-2 * (x - p.b2.m)) / (p.w * p.w);
/** Primitiva de u0 desde -infinito. */
export const U0f = (p: Prof, y: number) =>
  p.b1.A * p.w * (Math.sqrt(Math.PI) / 2) * (1 + erf((y - p.b1.m) / p.w)) + p.b2.A * p.w * (Math.sqrt(Math.PI) / 2) * (1 + erf((y - p.b2.m) / p.w));

/** Pie de la característica de c(x) = c0 + a x que llega a x en el instante t (solución exacta de la EDO). */
export function footLinear(x: number, t: number, c0: number, a: number): number {
  if (Math.abs(a) < 1e-9) return x - c0 * t;
  return (x + c0 / a) * Math.exp(-a * t) - c0 / a;
}
/** Posición en el instante t de la característica que sale de x0. */
export function charLinear(x0: number, t: number, c0: number, a: number): number {
  if (Math.abs(a) < 1e-9) return x0 + c0 * t;
  return (x0 + c0 / a) * Math.exp(a * t) - c0 / a;
}

/** Primer instante en que se cruzan las características de Burgers: t* = -1 / min u0'. */
export function breakTime(p: Prof): number {
  let mn = 0;
  for (let i = 0; i <= 800; i++) mn = Math.min(mn, du0f(p, -8 + (16 * i) / 800));
  return mn < -1e-9 ? -1 / mn : Infinity;
}

const HY0 = -9;
const HY1 = 14;
const HYN = 600;

/** Solución de entropía de Burgers por la fórmula de Hopf y Lax (se precalcula la primitiva en una malla). */
export class HopfLax {
  p: Prof;
  U: Float64Array;
  dy = (HY1 - HY0) / HYN;
  constructor(p: Prof) {
    this.p = p;
    this.U = new Float64Array(HYN + 1);
    for (let i = 0; i <= HYN; i++) this.U[i] = U0f(p, HY0 + i * this.dy);
  }
  at(x: number, t: number): number {
    const p = this.p;
    if (t < 1e-6) return u0f(p, x);
    let best = Infinity;
    let bi = 0;
    for (let i = 0; i <= HYN; i++) {
      const y = HY0 + i * this.dy;
      const f = ((x - y) * (x - y)) / (2 * t) + this.U[i];
      if (f < best) {
        best = f;
        bi = i;
      }
    }
    let lo = HY0 + Math.max(0, bi - 1) * this.dy;
    let hi = HY0 + Math.min(HYN, bi + 1) * this.dy;
    const g = (y: number) => y + t * u0f(p, y) - x;
    if (g(lo) * g(hi) <= 0) {
      for (let k = 0; k < 22; k++) {
        const mid = 0.5 * (lo + hi);
        if (g(lo) * g(mid) <= 0) hi = mid;
        else lo = mid;
      }
      return (x - 0.5 * (lo + hi)) / t;
    }
    return (x - (HY0 + bi * this.dy)) / t;
  }
}

/** Trayectorias de los choques (saltos negativos) para instantes posteriores a t*: una lista de curvas (x, t). */
export function shockPath(p: Prof, hl: HopfLax, tStar: number, tMax: number): Vec2[][] {
  if (!Number.isFinite(tStar) || tStar >= tMax) return [];
  const tracks: Vec2[][] = [];
  const nx = 240;
  const xa = -6;
  const xb = 12;
  const dx = (xb - xa) / nx;
  const nt = 32;
  for (let k = 0; k <= nt; k++) {
    const t = tStar * 1.001 + ((tMax - tStar) * k) / nt;
    const u: number[] = [];
    for (let i = 0; i <= nx; i++) u.push(hl.at(xa + i * dx, t));
    const found: number[] = [];
    for (let i = 1; i <= nx; i++) {
      const d = u[i] - u[i - 1];
      const dPrev = i > 1 ? u[i - 1] - u[i - 2] : 0;
      const dNext = i < nx ? u[i + 1] - u[i] : 0;
      if (d < -0.05 && d <= dPrev && d <= dNext) {
        // se afina la posición del salto por bisección: el punto medio se asigna al lado cuyo valor está más cerca
        let lo = xa + (i - 1) * dx;
        let hi = xa + i * dx;
        const uL = u[i - 1];
        const uR = u[i];
        for (let it = 0; it < 14; it++) {
          const mid = 0.5 * (lo + hi);
          const um = hl.at(mid, t);
          if (Math.abs(um - uL) < Math.abs(um - uR)) lo = mid;
          else hi = mid;
        }
        found.push(0.5 * (lo + hi));
      }
    }
    for (const x of found) {
      let best: Vec2[] | null = null;
      let bd = 0.7;
      for (const tr of tracks) {
        const last = tr[tr.length - 1];
        if (last[1] < t && Math.abs(last[0] - x) < bd) {
          bd = Math.abs(last[0] - x);
          best = tr;
        }
      }
      if (best) best.push([x, t]);
      else tracks.push([[x, t]]);
    }
  }
  return tracks;
}

/* ------------------------------------------------------------------ */
/* Ecuación de continuidad en una dimensión                            */
/* ------------------------------------------------------------------ */

export type FlowKey = 'lin' | 'sin' | 'breath' | 'heat';
export const FLOWS: { value: FlowKey; label: string }[] = [
  { value: 'lin', label: 'Dilatación: v = a x' },
  { value: 'sin', label: 'Péndulo: v = −a sen x' },
  { value: 'breath', label: 'Respiración: v = a x cos 2t' },
  { value: 'heat', label: 'Flujo del calor: v = −∂x log ρ' },
];

/** Mezcla gaussiana tras difundir un tiempo t por el calor u_t = u_xx: cada varianza s^2 pasa a s^2 + 2t. Devuelve rho, rho' y rho''. */
export function heatMixDerivs(mx: Mix[], x: number, t: number): { r: number; d1: number; d2: number } {
  let r = 0;
  let d1 = 0;
  let d2 = 0;
  for (const c of mx) {
    const v = c.s * c.s + 2 * t;
    const g = (c.w * Math.exp((-0.5 * (x - c.m) * (x - c.m)) / v)) / Math.sqrt(2 * Math.PI * v);
    r += g;
    d1 += (g * -(x - c.m)) / v;
    d2 += g * (((x - c.m) * (x - c.m)) / (v * v) - 1 / v);
  }
  return { r, d1, d2 };
}

export function vel(k: FlowKey, a: number, x: number, t: number, mx: Mix[] = MIXES.two): number {
  if (k === 'lin') return a * x;
  if (k === 'sin') return -a * Math.sin(x);
  if (k === 'heat') {
    const q = heatMixDerivs(mx, x, t);
    return q.r < 1e-300 ? 0 : -q.d1 / q.r;
  }
  return a * x * Math.cos(2 * t);
}
export function dvel(k: FlowKey, a: number, x: number, t: number, mx: Mix[] = MIXES.two): number {
  if (k === 'lin') return a;
  if (k === 'sin') return -a * Math.cos(x);
  if (k === 'heat') {
    const q = heatMixDerivs(mx, x, t);
    if (q.r < 1e-300) return 0;
    const sc = q.d1 / q.r;
    return -(q.d2 / q.r - sc * sc);
  }
  return a * Math.cos(2 * t);
}

export interface Mix {
  w: number;
  m: number;
  s: number;
}
export const MIXES: Record<'one' | 'two', Mix[]> = {
  one: [{ w: 1, m: 0.4, s: 1.0 }],
  two: [
    { w: 0.55, m: -2.0, s: 0.55 },
    { w: 0.45, m: 1.6, s: 0.7 },
  ],
};
export const mixDensity = (mx: Mix[], x: number) => mx.reduce((s, c) => s + (c.w * Math.exp(-0.5 * ((x - c.m) / c.s) ** 2)) / (c.s * Math.sqrt(2 * Math.PI)), 0);

/** Un paso de RK4 del campo v(x, t) de x hacia t + h. */
export function flowStep(k: FlowKey, a: number, x: number, t: number, h: number, mx: Mix[] = MIXES.two): number {
  const k1 = vel(k, a, x, t, mx);
  const k2 = vel(k, a, x + 0.5 * h * k1, t + 0.5 * h, mx);
  const k3 = vel(k, a, x + 0.5 * h * k2, t + 0.5 * h, mx);
  const k4 = vel(k, a, x + h * k3, t + h, mx);
  return x + (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
}

export function flowForward(k: FlowKey, a: number, x0: number, t: number, hMax = 0.05, mx: Mix[] = MIXES.two): number {
  if (t <= 0) return x0;
  const n = Math.max(1, Math.ceil(t / hMax));
  const h = t / n;
  let x = x0;
  for (let i = 0; i < n; i++) x = flowStep(k, a, x, i * h, h, mx);
  return x;
}

/** Densidad de la ecuación de continuidad en (x, t): rho0 evaluada en el pie de la característica por exp(-integral de div v). */
export function densityAt(k: FlowKey, a: number, rho0: (x: number) => number, x: number, t: number, mx: Mix[] = MIXES.two): number {
  if (t <= 1e-12) return rho0(x);
  const n = Math.max(2, Math.ceil(t / (k === 'heat' ? 0.02 : 0.05)));
  const h = t / n; // tiempo inverso tau = t - s
  let X = x;
  let I = 0;
  const f = (xx: number, tau: number): [number, number] => [-vel(k, a, xx, t - tau, mx), dvel(k, a, xx, t - tau, mx)];
  for (let i = 0; i < n; i++) {
    const tau = i * h;
    const [a1, b1] = f(X, tau);
    const [a2, b2] = f(X + 0.5 * h * a1, tau + 0.5 * h);
    const [a3, b3] = f(X + 0.5 * h * a2, tau + 0.5 * h);
    const [a4, b4] = f(X + h * a3, tau + h);
    X += (h / 6) * (a1 + 2 * a2 + 2 * a3 + a4);
    I += (h / 6) * (b1 + 2 * b2 + 2 * b3 + b4);
  }
  return rho0(X) * Math.exp(-I);
}

/** Muestra de la mezcla con semilla (partículas iniciales). */
export function sampleMix(mx: Mix[], n: number, seed: number): number[] {
  const r = rng(seed);
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    let u = r.uniform();
    let c = mx[mx.length - 1];
    for (const q of mx) {
      if (u < q.w) {
        c = q;
        break;
      }
      u -= q.w;
    }
    out.push(r.normal(c.m, c.s));
  }
  return out;
}

/** Cuantiles equiespaciados en masa de la mezcla (por bisección sobre la función de distribución). */
export function mixQuantiles(mx: Mix[], n: number): number[] {
  const cdf = (x: number) => mx.reduce((s, c) => s + c.w * 0.5 * (1 + erf((x - c.m) / (c.s * Math.SQRT2))), 0);
  return Array.from({ length: n }, (_, i) => {
    const q = (i + 0.5) / n;
    let lo = -9;
    let hi = 9;
    for (let it = 0; it < 40; it++) {
      const mid = 0.5 * (lo + hi);
      if (cdf(mid) < q) lo = mid;
      else hi = mid;
    }
    return 0.5 * (lo + hi);
  });
}

/* ------------------------------------------------------------------ */
/* Ondas y calor en [0, pi] con extremos fijos                         */
/* ------------------------------------------------------------------ */

export const MODES = 120;
export type WaveKey = 'pulse' | 'pluck' | 'square' | 'mode3';
export const WAVE_PRESETS: { value: WaveKey; label: string }[] = [
  { value: 'pulse', label: 'Pulso local' },
  { value: 'pluck', label: 'Cuerda pellizcada' },
  { value: 'square', label: 'Pulso rectangular' },
  { value: 'mode3', label: 'Modo puro: sen 3x' },
];

export const PR = 0.4; // radio del pulso (soporte compacto: exactamente cero fuera de [a - PR, a + PR])
const bump = (d: number) => (Math.abs(d) >= PR ? 0 : (1 - (d / PR) ** 2) ** 3);

/** Perfil inicial f en [0, pi] (cero fuera). Para el pellizco, a es la posición del pico. */
export function waveF(k: WaveKey, a: number, x: number): number {
  if (x < 0 || x > Math.PI) return 0;
  if (k === 'pulse') return bump(x - a);
  if (k === 'pluck') return x <= a ? x / a : (Math.PI - x) / (Math.PI - a);
  if (k === 'square') return x >= a - 0.45 && x <= a + 0.45 ? 1 : 0;
  return Math.sin(3 * x);
}

/** Extensión impar y 2 pi periódica de f (para la fórmula de d'Alembert con extremos fijos). */
export function waveFodd(k: WaveKey, a: number, y: number): number {
  const r = ((y % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  return r <= Math.PI ? waveF(k, a, r) : -waveF(k, a, 2 * Math.PI - r);
}

/** Coeficientes de senos b_m = (2/pi) int f sin(mx) dx, en forma cerrada. */
export function waveCoef(k: WaveKey, a: number, m: number): number {
  if (k === 'pluck') return (2 * Math.sin(m * a)) / (m * m * a * (Math.PI - a));
  if (k === 'square') {
    const p = Math.max(0, a - 0.45);
    const q = Math.min(Math.PI, a + 0.45);
    return (2 / (m * Math.PI)) * (Math.cos(m * p) - Math.cos(m * q));
  }
  if (k === 'mode3') return m === 3 ? 1 : 0;
  return pulseCoefs(a)[m - 1] ?? 0;
}

const PCACHE = new Map<number, number[]>();
/** Coeficientes del pulso de soporte compacto por cuadratura de Simpson (integrando suave: error del orden de 1e-14). */
function pulseCoefs(a: number): number[] {
  const key = Math.round(a * 1e6);
  const hit = PCACHE.get(key);
  if (hit) return hit;
  const n = 2000;
  const lo = a - PR;
  const h = (2 * PR) / n;
  const out: number[] = [];
  for (let m = 1; m <= MODES; m++) {
    let sum = 0;
    for (let i = 0; i <= n; i++) {
      const x = lo + i * h;
      const w = i === 0 || i === n ? 1 : i % 2 === 1 ? 4 : 2;
      sum += w * bump(x - a) * Math.sin(m * x);
    }
    out.push(((2 / Math.PI) * sum * h) / 3);
  }
  if (PCACHE.size > 50) PCACHE.clear();
  PCACHE.set(key, out);
  return out;
}


/** Calor u_t = kappa u_xx con extremos a cero: suma de senos con exp(-kappa m^2 t). */
export function heatSine(k: WaveKey, a: number, kappa: number, x: number, t: number): number {
  let s = 0;
  for (let m = 1; m <= MODES; m++) {
    const d = Math.exp(-kappa * m * m * t);
    if (d < 1e-18) break;
    s += waveCoef(k, a, m) * d * Math.sin(m * x);
  }
  return s;
}

/* ------------------------------------------------------------------ */
/* Funciones armónicas en el disco                                     */
/* ------------------------------------------------------------------ */

/** Coeficientes de la interpolación trigonométrica de 8 valores en los ángulos 2 pi k / 8. */
export interface Harm {
  a0: number;
  a: number[]; // a[1..4]
  b: number[]; // b[1..3] (b[4] = 0)
}

export function harmCoef(v: number[]): Harm {
  const n = v.length;
  const a0 = v.reduce((s, q) => s + q, 0) / n;
  const a = [0];
  const b = [0];
  for (let m = 1; m <= n / 2; m++) {
    let sa = 0;
    let sb = 0;
    for (let k = 0; k < n; k++) {
      sa += v[k] * Math.cos((2 * Math.PI * m * k) / n);
      sb += v[k] * Math.sin((2 * Math.PI * m * k) / n);
    }
    const f = m === n / 2 ? 1 / n : 2 / n;
    a.push(sa * f);
    b.push(m === n / 2 ? 0 : sb * f);
  }
  return { a0, a, b };
}

/** u(x, y) = a0 + sum a_m Re z^m + b_m Im z^m: la parte real de un polinomio holomorfo, armónica. */
export function harmU(h: Harm, x: number, y: number): number {
  let zr = 1;
  let zi = 0;
  let s = h.a0;
  for (let m = 1; m < h.a.length; m++) {
    const nr = zr * x - zi * y;
    const ni = zr * y + zi * x;
    zr = nr;
    zi = ni;
    s += h.a[m] * zr + h.b[m] * zi;
  }
  return s;
}

/** Dato de contorno g(theta) = u(cos theta, sin theta). */
export const harmG = (h: Harm, th: number) => harmU(h, Math.cos(th), Math.sin(th));
