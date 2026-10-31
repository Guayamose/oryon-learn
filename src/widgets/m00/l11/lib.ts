import { createElement as h, Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/* Utilidades compartidas por los interactivos de m00-l11 (visualización científica con matplotlib). */

/* ------------------------------------------------------------------ */
/* Números                                                             */
/* ------------------------------------------------------------------ */

/** Signo menos tipográfico. */
export const minus = (s: string) => s.replace(/-/g, '−');

/** Número con d decimales y signo menos tipográfico. */
export function num(x: number, d = 2): string {
  if (Number.isNaN(x)) return 'nan';
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  return minus(x.toFixed(d));
}

const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };
export const sup = (s: string) => s.split('').map((c) => SUP[c] ?? c).join('');

/** Número compacto: notación científica con superíndices fuera de [1e-2, 1e4). */
export function compact(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return num(x);
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 1e-2 && a < 1e4) return num(x, a >= 100 ? 0 : a >= 10 ? 1 : digits);
  const e = Math.floor(Math.log10(a));
  const m = x / 10 ** e;
  return `${num(m, 1)}·10${sup(String(e))}`;
}

/** Redondeo a centésimas para coordenadas SVG (evita diferencias de hidratación). */
export const r2 = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Tamaño y movimiento                                                 */
/* ------------------------------------------------------------------ */

/** Ancho de un elemento (para adaptar la disposición en móvil). */
export function useElementWidth<T extends HTMLElement = HTMLDivElement>(initial = 640) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(initial);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver((e) => setW(Math.round(e[0].contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

export function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/* ------------------------------------------------------------------ */
/* Escalas y ejes                                                      */
/* ------------------------------------------------------------------ */

export type ScaleKind = 'lin' | 'log';

export interface Scale {
  (v: number): number;
  kind: ScaleKind;
  domain: [number, number];
  range: [number, number];
  inv: (p: number) => number;
}

/** Escala lineal o logarítmica (base 10) de domain a range, como matplotlib.scale.LinearScale / LogScale. */
export function makeScale(kind: ScaleKind, domain: [number, number], range: [number, number]): Scale {
  const tf = kind === 'log' ? (v: number) => Math.log10(Math.max(v, 1e-300)) : (v: number) => v;
  const itf = kind === 'log' ? (u: number) => 10 ** u : (u: number) => u;
  const a = tf(domain[0]);
  const b = tf(domain[1]);
  const f = ((v: number) => range[0] + ((tf(v) - a) / (b - a)) * (range[1] - range[0])) as Scale;
  f.kind = kind;
  f.domain = domain;
  f.range = range;
  f.inv = (p: number) => itf(a + ((p - range[0]) / (range[1] - range[0])) * (b - a));
  return f;
}

/** Marcas «bonitas» de una escala lineal (1, 2, 5 × 10^k). */
export function linTicks(domain: [number, number], count = 5): number[] {
  const [lo, hi] = domain[0] <= domain[1] ? domain : [domain[1], domain[0]];
  const span = hi - lo || 1;
  const raw = span / Math.max(1, count);
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  const step = (m >= 5 ? 10 : m >= 2 ? 5 : m >= 1 ? 2 : 1) * p;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return out;
}

/** Marcas de una escala log: décadas (mayores) y 2..9 × década (menores), como LogLocator. */
export function logTicks(domain: [number, number], maxMajor = 7): { major: number[]; minor: number[] } {
  const a = Math.floor(Math.log10(domain[0]) + 1e-9);
  const b = Math.ceil(Math.log10(domain[1]) - 1e-9);
  const every = Math.max(1, Math.ceil((b - a + 1) / maxMajor));
  const major: number[] = [];
  const minor: number[] = [];
  for (let e = a; e <= b; e++) {
    const v = 10 ** e;
    if (v >= domain[0] * 0.999 && v <= domain[1] * 1.001) {
      if ((e - a) % every === 0) major.push(v);
      else minor.push(v);
    }
    if (every === 1) for (let k = 2; k <= 9; k++) if (k * v > domain[0] && k * v < domain[1]) minor.push(k * v);
  }
  return { major, minor };
}

/** Etiqueta de marca: 10ⁿ en log; número corto en lineal. */
export function tickLabel(v: number, kind: ScaleKind): string {
  if (kind === 'log') {
    const e = Math.round(Math.log10(v));
    if (Math.abs(10 ** e - v) < 1e-9 * v) return e === 0 ? '1' : e === 1 ? '10' : `10${sup(String(e))}`;
    return compact(v);
  }
  const a = Math.abs(v);
  if (a >= 1e6) return compact(v);
  if (a >= 1e4) return minus(String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ' '));
  return minus(String(Math.round(v * 1e6) / 1e6));
}

export interface FrameProps {
  x: Scale;
  y: Scale;
  xLabel?: string;
  yLabel?: string;
  /** marcas lineales aproximadas */
  xCount?: number;
  yCount?: number;
  grid?: boolean;
  fontSize?: number;
  xFormat?: (v: number) => string;
  yFormat?: (v: number) => string;
}

/**
 * Ejes de un gráfico SVG en píxeles: rejilla, espinas izquierda e inferior, marcas, etiquetas de marca y de eje.
 * Equivale a lo que dibujan XAxis e YAxis de un Axes de matplotlib con el estilo de Oryon Learn.
 */
export function Frame({ x, y, xLabel, yLabel, xCount = 6, yCount = 5, grid = true, fontSize = 11, xFormat, yFormat }: FrameProps) {
  const [x0, x1] = x.range;
  const [y0, y1] = y.range; // y0 abajo (mayor), y1 arriba
  const xt = x.kind === 'log' ? logTicks(x.domain) : { major: linTicks(x.domain, xCount), minor: [] as number[] };
  const yt = y.kind === 'log' ? logTicks(y.domain) : { major: linTicks(y.domain, yCount), minor: [] as number[] };
  const els: ReactNode[] = [];
  const txt = { fill: 'var(--viz-text)', fontSize, fontFamily: 'var(--font-sans)', fontVariantNumeric: 'tabular-nums' } as const;
  if (grid) {
    for (const v of xt.major) els.push(h('line', { key: `gx${v}`, x1: r2(x(v)), x2: r2(x(v)), y1: y0, y2: y1, stroke: 'var(--viz-grid)', strokeWidth: 1 }));
    for (const v of yt.major) els.push(h('line', { key: `gy${v}`, x1: x0, x2: x1, y1: r2(y(v)), y2: r2(y(v)), stroke: 'var(--viz-grid)', strokeWidth: 1 }));
    for (const v of yt.minor) els.push(h('line', { key: `gym${v}`, x1: x0, x2: x1, y1: r2(y(v)), y2: r2(y(v)), stroke: 'var(--viz-grid)', strokeWidth: 0.6, opacity: 0.55 }));
  }
  els.push(h('line', { key: 'ax', x1: x0, x2: x1, y1: y0, y2: y0, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }));
  els.push(h('line', { key: 'ay', x1: x0, x2: x0, y1: y0, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }));
  for (const v of xt.major) {
    const px = r2(x(v));
    els.push(h('line', { key: `tx${v}`, x1: px, x2: px, y1: y0, y2: y0 + 5, stroke: 'var(--viz-axis)', strokeWidth: 1 }));
    const last = px >= x1 - 1; // la última marca, pegada al borde derecho: se alinea a la derecha para no cortarse
    els.push(h('text', { key: `lx${v}`, x: last ? r2(px + 6) : px, y: y0 + 7 + fontSize, textAnchor: last ? 'end' : 'middle', style: txt }, xFormat ? xFormat(v) : tickLabel(v, x.kind)));
  }
  for (const v of xt.minor) els.push(h('line', { key: `mx${v}`, x1: r2(x(v)), x2: r2(x(v)), y1: y0, y2: y0 + 3, stroke: 'var(--viz-axis)', strokeWidth: 0.8 }));
  for (const v of yt.major) {
    const py = r2(y(v));
    els.push(h('line', { key: `ty${v}`, x1: x0 - 5, x2: x0, y1: py, y2: py, stroke: 'var(--viz-axis)', strokeWidth: 1 }));
    els.push(h('text', { key: `ly${v}`, x: x0 - 8, y: py, textAnchor: 'end', dominantBaseline: 'middle', style: txt }, yFormat ? yFormat(v) : tickLabel(v, y.kind)));
  }
  for (const v of yt.minor) els.push(h('line', { key: `my${v}`, x1: x0 - 3, x2: x0, y1: r2(y(v)), y2: r2(y(v)), stroke: 'var(--viz-axis)', strokeWidth: 0.8 }));
  if (xLabel) els.push(h('text', { key: 'xl', x: r2((x0 + x1) / 2), y: y0 + 2 * fontSize + 14, textAnchor: 'middle', style: { ...txt, fill: 'var(--ink-2)', fontWeight: 600 } }, xLabel));
  if (yLabel) els.push(h('text', { key: 'yl', x: x0, y: y1 - 10, textAnchor: 'start', style: { ...txt, fill: 'var(--ink-2)', fontWeight: 600 } }, yLabel));
  return h(Fragment, null, ...els);
}

/** Trayectoria SVG de una polilínea (en píxeles), cortando los puntos no finitos. */
export function pathD(pts: [number, number][]): string {
  let d = '';
  let pen = false;
  for (const [px, py] of pts) {
    if (!Number.isFinite(px) || !Number.isFinite(py)) {
      pen = false;
      continue;
    }
    d += `${pen ? 'L' : 'M'}${r2(px)},${r2(py)}`;
    pen = true;
  }
  return d;
}

/** Banda entre dos polilíneas con las mismas x (como fill_between). */
export function bandD(xs: number[], lo: number[], hi: number[]): string {
  if (!xs.length) return '';
  let d = `M${r2(xs[0])},${r2(hi[0])}`;
  for (let i = 1; i < xs.length; i++) d += `L${r2(xs[i])},${r2(hi[i])}`;
  for (let i = xs.length - 1; i >= 0; i--) d += `L${r2(xs[i])},${r2(lo[i])}`;
  return `${d}Z`;
}

/* ------------------------------------------------------------------ */
/* Aleatoriedad y estadística                                          */
/* ------------------------------------------------------------------ */

/** Generador determinista (mulberry32) con normales por Box-Muller. */
export function makeRng(seed: number) {
  let s = seed >>> 0;
  const uni = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const normal = () => {
    const u = Math.max(uni(), 1e-12);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * uni());
  };
  return { uni, normal };
}

export const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
/** Desviación típica muestral (ddof = 1), como np.std(x, ddof=1). */
export function sd(v: number[]): number {
  if (v.length < 2) return NaN;
  const m = mean(v);
  return Math.sqrt(v.reduce((a, b) => a + (b - m) * (b - m), 0) / (v.length - 1));
}
/** Cuantil con interpolación lineal, como np.quantile (method="linear"). */
export function quantile(v: number[], q: number): number {
  const s = [...v].sort((a, b) => a - b);
  const p = q * (s.length - 1);
  const i = Math.floor(p);
  const f = p - i;
  return i + 1 < s.length ? s[i] * (1 - f) + s[i + 1] * f : s[i];
}

/** Cuantil 0.975 de la t de Student con df = 1..29 (scipy.stats.t.ppf). */
export const T975 = [12.7062, 4.3027, 3.1824, 2.7764, 2.5706, 2.4469, 2.3646, 2.306, 2.2622, 2.2281, 2.201, 2.1788, 2.1604, 2.1448, 2.1314, 2.1199, 2.1098, 2.1009, 2.093, 2.086, 2.0796, 2.0739, 2.0687, 2.0639, 2.0595, 2.0555, 2.0518, 2.0484, 2.0452];

/** Función de distribución de la normal estándar (Abramowitz y Stegun 7.1.26, error < 1.5e-7). */
export function normCdf(z: number): number {
  const t = 1 / (1 + 0.3275911 * (Math.abs(z) / Math.SQRT2));
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2);
  return z >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}

/* ------------------------------------------------------------------ */
/* Color                                                               */
/* ------------------------------------------------------------------ */

export type RGB = [number, number, number];

/** 65 paradas equiespaciadas de cada mapa de matplotlib 3.11 (hex sin #), interpoladas linealmente en sRGB. */
const STOPS_HEX: Record<string, string> = {
  jet: '0000800000920000a40000b60000c80000da0000ed0000ff0000ff0010ff0020ff0030ff0040ff0050ff0060ff0070ff0080ff0090ff00a0ff00b0ff00c0ff00d0ff00e0fb09f0ee16ffe123ffd430ffc73cffba49ffad56ffa063ff9470ff877dff7a8aff6d97ff60a4ff53b1ff46beff39caff2cd7ff1fe4ff13f1fc06feed00ffde00ffd000ffc100ffb200ffa300ff9400ff8600ff7700ff6800ff5900ff4a00ff3b00ff2d00ff1e00fa0f00e80000d60000c40000b200009f00008d0000800000',
  turbo: '30123b351e58392a733d358b4040a2424bb54456c74661d6466be34776ee4680f6458afc4294ff3d9efe37a8fa2fb2f428bceb22c5e21ccdd819d5cd18ddc219e3b91fe9af27eea432f2983ff68a4ef97d5dfc6f6dfe627dff568bff4b99fe42a4fc3caffa37b9f635c3f134cdec34d7e535dfdf37e7d739eecf3af4c73af8be39fbb637fdac34fea130fe962bfd8a26fb7e21f8721cf46617f05b12eb500ee5470bdf3f08d83706d02f05c82803be2102b41b01a916019e1001920b018507027a0403',
  viridis: '44015446075a470d6047136548186a481d6f482374482878472d7b46327e453781443b844240864045883e49893d4e8a3b528b39568c375b8d355f8d33638d31678e2f6b8e2e6f8e2c728e2a768e297a8e277e8e26828e25858e23898e228d8d21918c1f948c1f988b1e9c891fa08820a38622a78525ab8228ae802db27d32b67a38b9773fbc7346c06f4ec36b56c6675ec96267cc5c70cf577ad15184d44b8ed64598d83ea2da37addc30b8de29c2df23cde11dd8e219e2e418ece51bf6e620fde725',
  cividis: '00224e00255400285b002b62002e6a0030700533711235701a386f213b6e273e6e2d416d32436d36466c3b496c3f4c6c434e6c47516c4b546c4f576c535a6d565c6d5a5f6e5e626e61656f656870686a716c6d726f70737273747676767979777d7c78807f788482798885788c8878908b78938e789791779b94769f9775a39a74a79d73aba072afa471b4a76fb8aa6ebcae6cc0b16ac4b468c8b866cdbb63d1bf61d5c25edac65bdec958e2cd54e7d150ebd44bf0d846f5dc41f9e03afee434fee838',
  gray: '0000000404040808080c0c0c1010101414141818181c1c1c2020202424242828282c2c2c3030303434343838383c3c3c4040404444444848484c4c4c5050505454545858585c5c5c6060606464646868686c6c6c7070707474747878787c7c7c8080808484848888888c8c8c9090909494949898989c9c9ca0a0a0a4a4a4a8a8a8acacacb0b0b0b4b4b4b8b8b8bcbcbcc0c0c0c4c4c4c8c8c8ccccccd0d0d0d4d4d4d8d8d8dcdcdce0e0e0e4e4e4e8e8e8ecececf0f0f0f4f4f4f8f8f8fcfcfcffffff',
  RdBu_r: '05306109386d0e41791249841752901b5a9c1f63a8246aae2a71b22f79b53480b93a87bd3f8ec04695c4529dc85fa5cd6bacd178b4d584bcd990c4dd9bc9e0a5cee3aed3e6b8d8e9c2ddeccce2efd4e6f1dae9f2e0ecf3e6eff4ecf2f5f2f5f6f7f6f6f8f2eff9eee7fae9dffbe5d8fce0d0fddcc9fcd5bffbccb4f9c4a9f8bb9ef6b394f5aa89f2a17fee9677e98b6ee48066df765edb6b55d6604dd05548cb4942c53e3dbf3338ba2832b41c2dab162a9f1228930e26870a247c072270032067001f',
};

export type CmapName = 'jet' | 'turbo' | 'viridis' | 'cividis' | 'gray' | 'RdBu_r';

const STOPS: Record<string, RGB[]> = Object.fromEntries(
  Object.entries(STOPS_HEX).map(([k, s]) => [
    k,
    Array.from({ length: s.length / 6 }, (_, i) => [0, 2, 4].map((o) => parseInt(s.slice(6 * i + o, 6 * i + o + 2), 16) / 255) as RGB),
  ]),
);

/** Color sRGB (0..1) del mapa en v ∈ [0, 1]. */
export function cmap(name: CmapName, v: number): RGB {
  const st = STOPS[name];
  const p = Math.min(1, Math.max(0, v)) * (st.length - 1);
  const i = Math.min(st.length - 2, Math.floor(p));
  const f = p - i;
  const a = st[i];
  const b = st[i + 1];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

const toLin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c: number) => {
  const x = Math.min(1, Math.max(0, c));
  return x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
};

/** CIELAB (iluminante D65) de un color sRGB. */
export function lab(rgb: RGB): [number, number, number] {
  const [r, g, b] = rgb.map(toLin);
  const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const Y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t: number) => (t > (6 / 29) ** 3 ? Math.cbrt(t) : t / (3 * (6 / 29) ** 2) + 4 / 29);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}

/** Luminosidad perceptual L* (0 negro, 100 blanco). */
export const lstar = (rgb: RGB) => lab(rgb)[0];

/** Gris con la misma L* (lo que verías en una impresión en blanco y negro). */
export function grayOf(rgb: RGB): RGB {
  const L = lstar(rgb);
  const Y = L > 8 ? ((L + 16) / 116) ** 3 : L / 903.3;
  const g = toGamma(Y);
  return [g, g, g];
}

/** Simulación de deficiencias de la visión del color: matrices de Machado, Oliveira y Fernandes (2009), severidad 1, en RGB lineal. */
const CVD: Record<'deutan' | 'protan', number[][]> = {
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
};
export function simulateCvd(rgb: RGB, kind: 'deutan' | 'protan'): RGB {
  const l = rgb.map(toLin);
  const M = CVD[kind];
  return [0, 1, 2].map((i) => toGamma(M[i][0] * l[0] + M[i][1] * l[1] + M[i][2] * l[2])) as RGB;
}

export const css = (c: RGB) => `rgb(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)})`;
