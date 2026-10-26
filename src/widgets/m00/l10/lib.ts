import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { rng } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Formato y geometría                                                 */
/* ------------------------------------------------------------------ */

/** Número con signo menos tipográfico y punto decimal. */
export function num(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN';
  const r = Number(x.toFixed(digits));
  const s = (Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r).toFixed(digits);
  return s.replace('-', '−');
}

/** Redondea una coordenada SVG a centésimas (evita discrepancias de hidratación entre Node y el navegador). */
export const r2 = (x: number) => Math.round(x * 100) / 100;

/** Polilínea SVG a partir de puntos en píxeles; los puntos no finitos cortan la línea. */
export function pathOf(pts: [number, number][]): string {
  let d = '';
  let pen = false;
  for (const [x, y] of pts) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      pen = false;
      continue;
    }
    d += `${pen ? 'L' : 'M'}${r2(x)} ${r2(y)}`;
    pen = true;
  }
  return d;
}

/** hh:mm:ss a partir de segundos desde medianoche. */
export function hms(sec: number, withSeconds = true): string {
  const s = Math.round(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  const p = (v: number) => String(v).padStart(2, '0');
  return withSeconds ? `${p(h)}:${p(m)}:${p(ss)}` : `${p(h)}:${p(m)}`;
}

/** Marcas «redondas» (1, 2, 5 × 10^k) entre lo y hi. */
export function niceTicks(lo: number, hi: number, count = 4): number[] {
  if (!(hi > lo)) return [lo];
  const raw = (hi - lo) / count;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  const step = (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9 * step; v += step) out.push(Math.abs(v) < 1e-12 * step ? 0 : v);
  return out;
}

/* ------------------------------------------------------------------ */
/* Ganchos                                                             */
/* ------------------------------------------------------------------ */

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

/** Ancho en píxeles de un contenedor (para dibujar SVG a escala 1:1 y que los textos no encojan en móvil). */
export function useElementWidth<T extends HTMLElement = HTMLDivElement>(initial = 640) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(initial);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver((e) => {
      const nw = Math.round(e[0].contentRect.width);
      if (nw > 0) setW(nw);
    });
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/* ------------------------------------------------------------------ */
/* Estadística elemental                                               */
/* ------------------------------------------------------------------ */

export const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
export function std(xs: number[]): number {
  if (xs.length < 2) return NaN;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1));
}

/* ------------------------------------------------------------------ */
/* Simulación de la estrategia con fugas (interactivo 1)               */
/* ------------------------------------------------------------------ */

export interface LeakConfig {
  noShift: boolean; // la posición del día t usa el cierre de t (sin shift(1))
  centered: boolean; // media móvil centrada en lugar de causal
  globalNorm: boolean; // media y desviación de toda la muestra en lugar de expansivas
  bfill: boolean; // huecos rellenados hacia atrás en lugar de hacia delante
}

export interface Market {
  price: number[]; // precio verdadero (el mercado existe aunque falte el dato)
  observed: boolean[]; // false si el proveedor no dio dato ese día
  ret: number[]; // retorno logarítmico verdadero del día t (de t−1 a t); ret[0] = 0
}

export const MA_K = 5; // ventana de la media móvil
export const WARMUP = 30; // días sin operar al principio
export const N_DAYS = 500;

export function simulateMarket(seed: number, n = N_DAYS, sigma = 0.01): Market {
  const g = rng(seed);
  const ret = [0];
  const price = [100];
  for (let t = 1; t < n; t++) {
    const r = g.normal(0, sigma);
    ret.push(r);
    price.push(price[t - 1] * Math.exp(r));
  }
  const observed = Array(n).fill(true);
  // cortes del proveedor: rachas de 2 a 6 días separadas por 20 a 39 días
  let t = 10;
  while (t < n - 8) {
    t += 20 + Math.floor(g.uniform() * 20);
    const L = 2 + Math.floor(g.uniform() * 5);
    if (t + L < n - 1) for (let j = t; j < t + L; j++) observed[j] = false;
    t += L;
  }
  return { price, observed, ret };
}

/** Para cada día, el día cuyo precio observado se usa al rellenar el hueco. */
export function fillSource(observed: boolean[], bfill: boolean): number[] {
  const n = observed.length;
  const src = Array(n).fill(-1);
  if (!bfill) {
    let last = -1;
    for (let t = 0; t < n; t++) {
      if (observed[t]) last = t;
      src[t] = last;
    }
  } else {
    let next = -1;
    for (let t = n - 1; t >= 0; t--) {
      if (observed[t]) next = t;
      src[t] = next;
    }
  }
  return src;
}

export interface StrategyResult {
  pos: number[]; // posición que cobra el retorno del día t
  pnl: number[]; // pnl logarítmico aproximado del día t
  equity: number[]; // suma acumulada del pnl
  sharpe: number;
  total: number;
  hit: number;
}

/** Media y desviación expansivas (mín. 20 datos) o globales de una serie con NaN. */
function normalizer(x: number[], global: boolean): { mu: number[]; sd: number[] } {
  const n = x.length;
  if (global) {
    const v = x.filter(Number.isFinite);
    const m = mean(v);
    const s = std(v);
    return { mu: Array(n).fill(m), sd: Array(n).fill(s) };
  }
  const mu = Array(n).fill(NaN);
  const sd = Array(n).fill(NaN);
  let c = 0;
  let s1 = 0;
  let s2 = 0;
  for (let t = 0; t < n; t++) {
    if (Number.isFinite(x[t])) {
      c++;
      s1 += x[t];
      s2 += x[t] * x[t];
    }
    if (c >= 20) {
      const m = s1 / c;
      mu[t] = m;
      sd[t] = Math.sqrt(Math.max(0, (s2 - c * m * m) / (c - 1)));
    }
  }
  return { mu, sd };
}

const clip1 = (v: number) => Math.max(-1, Math.min(1, v));

/**
 * Libro mitad tendencia (pendiente de una media móvil de 5 días) y mitad valor (distancia del precio a su nivel
 * medio, en desviaciones típicas). Sobre un paseo aleatorio, sin fugas no hay ninguna ventaja que explotar.
 */
export function runStrategy(m: Market, c: LeakConfig): StrategyResult {
  const n = m.price.length;
  const src = fillSource(m.observed, c.bfill);
  const F = src.map((j) => (j >= 0 ? m.price[j] : NaN));
  const ma = Array(n).fill(NaN);
  const h = Math.floor(MA_K / 2);
  for (let t = 0; t < n; t++) {
    const a = c.centered ? t - h : t - MA_K + 1;
    const b = c.centered ? t + h : t;
    if (a < 0 || b >= n) continue;
    let s = 0;
    for (let j = a; j <= b; j++) s += F[j];
    ma[t] = s / MA_K;
  }
  const trend = ma.map((v, t) => (t > 0 ? v - ma[t - 1] : NaN));
  const nt = normalizer(trend, c.globalNorm);
  const nf = normalizer(F, c.globalNorm);
  const signal = Array(n).fill(NaN);
  for (let t = 0; t < n; t++) {
    const zt = trend[t] / nt.sd[t];
    const zv = -(F[t] - nf.mu[t]) / nf.sd[t];
    if (Number.isFinite(zt) && Number.isFinite(zv)) signal[t] = 0.5 * clip1(zt) + 0.5 * clip1(zv);
  }
  const pos = Array(n).fill(0);
  const pnl = Array(n).fill(0);
  const equity = Array(n).fill(0);
  const live: number[] = [];
  let hits = 0;
  let traded = 0;
  for (let t = 1; t < n; t++) {
    const s = c.noShift ? signal[t] : signal[t - 1];
    pos[t] = t >= WARMUP && Number.isFinite(s) ? s : 0;
    pnl[t] = pos[t] * m.ret[t];
    equity[t] = equity[t - 1] + pnl[t];
    if (t >= WARMUP && Number.isFinite(s)) {
      live.push(pnl[t]);
      if (pos[t] !== 0) {
        traded++;
        if (pnl[t] > 0) hits++;
      }
    }
  }
  const sd = std(live);
  return { pos, pnl, equity, sharpe: sd > 0 ? (Math.sqrt(252) * mean(live)) / sd : 0, total: equity[n - 1], hit: traded ? hits / traded : 0 };
}

/**
 * Días de datos observados que usa la posición que cobra el retorno del día tau (sin contar la normalización
 * global, que usa todos). Devuelve los días fuente, ya traducidos por el relleno de huecos.
 */
export function usedDays(m: Market, c: LeakConfig, tau: number): number[] {
  const src = fillSource(m.observed, c.bfill);
  const d = c.noShift ? tau : tau - 1; // día cuya señal se usa
  const h = Math.floor(MA_K / 2);
  const lo = c.centered ? d - 1 - h : d - MA_K; // ventanas de MA[d] y MA[d−1]
  const hi = c.centered ? d + h : d;
  const set = new Set<number>();
  for (let j = Math.max(0, lo); j <= Math.min(m.price.length - 1, hi); j++) if (src[j] >= 0) set.add(src[j]);
  return [...set].sort((a, b) => a - b);
}

/* ------------------------------------------------------------------ */
/* Medias móviles (interactivo 3)                                      */
/* ------------------------------------------------------------------ */

/** Pesos de la EWMA con adjust=True en el instante t (índice 0 = la observación más reciente). */
export function ewmWeights(alpha: number, available: number): number[] {
  const w = Array.from({ length: available }, (_, k) => (1 - alpha) ** k);
  const s = w.reduce((a, b) => a + b, 0);
  return w.map((v) => v / s);
}

export function rollingMean(x: number[], n: number): number[] {
  const out = Array(x.length).fill(NaN);
  let s = 0;
  for (let t = 0; t < x.length; t++) {
    s += x[t];
    if (t >= n) s -= x[t - n];
    if (t >= n - 1) out[t] = s / n;
  }
  return out;
}

/** ewm(alpha).mean() con adjust=True, como pandas por defecto. */
export function ewmMean(x: number[], alpha: number): number[] {
  const out: number[] = [];
  let num_ = 0;
  let den = 0;
  for (let t = 0; t < x.length; t++) {
    num_ = num_ * (1 - alpha) + x[t];
    den = den * (1 - alpha) + 1;
    out.push(num_ / den);
  }
  return out;
}
