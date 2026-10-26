/*
  Utilidades numéricas y de dibujo de los interactivos de m02-l17 (aproximación de bajo rango).
  Sin dependencias del alias '@/': así se puede probar con Node directamente.
*/
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/* ------------------------------------------------------------------ */
/* Aleatoriedad con semilla                                            */
/* ------------------------------------------------------------------ */

/** Generador mulberry32 con normales por Box-Muller. Determinista. */
export function makeRng(seed = 1) {
  let a = seed >>> 0;
  const uniform = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let spare: number | null = null;
  const normal = () => {
    if (spare !== null) {
      const s = spare;
      spare = null;
      return s;
    }
    let u = 0;
    let v = 0;
    while (u === 0) u = uniform();
    v = uniform();
    const r = Math.sqrt(-2 * Math.log(u));
    spare = r * Math.sin(2 * Math.PI * v);
    return r * Math.cos(2 * Math.PI * v);
  };
  return { uniform, normal };
}

/* ------------------------------------------------------------------ */
/* SVD por Jacobi de un lado (Hestenes) con columnas contiguas          */
/* ------------------------------------------------------------------ */

export interface Svd {
  m: number;
  n: number;
  /** valores singulares en orden decreciente (p = min(m, n)) */
  s: Float64Array;
  /** U[i] es la columna uᵢ (longitud m) */
  U: Float64Array[];
  /** V[i] es la columna vᵢ (longitud n) */
  V: Float64Array[];
}

/**
 * SVD de A (m×n, por filas en un Float64Array). Jacobi de un lado: rota pares de columnas hasta que son
 * ortogonales; las normas finales son los σᵢ. Precisión relativa alta incluso en los σ pequeños.
 * Coste por barrido ~ 3·m·n²; para 128×128 tarda del orden de 100 ms, así que se memoiza.
 */
export function svd(A: Float64Array, m: number, n: number, maxSweeps = 30): Svd {
  if (m < n) {
    const At = new Float64Array(m * n);
    for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) At[j * m + i] = A[i * n + j];
    const r = svd(At, n, m, maxSweeps);
    return { m, n, s: r.s, U: r.V, V: r.U };
  }
  // columnas de W (m) y de V (n)
  const W: Float64Array[] = [];
  const V: Float64Array[] = [];
  for (let j = 0; j < n; j++) {
    const c = new Float64Array(m);
    for (let i = 0; i < m; i++) c[i] = A[i * n + j];
    W.push(c);
    const e = new Float64Array(n);
    e[j] = 1;
    V.push(e);
  }
  const norms = new Float64Array(n);
  for (let j = 0; j < n; j++) {
    let s = 0;
    const c = W[j];
    for (let i = 0; i < m; i++) s += c[i] * c[i];
    norms[j] = s;
  }
  for (let sweep = 0; sweep < maxSweeps; sweep++) {
    let rotated = 0;
    for (let p = 0; p < n - 1; p++) {
      const wp = W[p];
      const vp = V[p];
      for (let q = p + 1; q < n; q++) {
        const wq = W[q];
        const alpha = norms[p];
        const beta = norms[q];
        let gamma = 0;
        for (let i = 0; i < m; i++) gamma += wp[i] * wq[i];
        if (Math.abs(gamma) <= 1e-15 * Math.sqrt(alpha * beta) || gamma === 0) continue;
        rotated++;
        const zeta = (beta - alpha) / (2 * gamma);
        const t = (zeta >= 0 ? 1 : -1) / (Math.abs(zeta) + Math.sqrt(1 + zeta * zeta));
        const c = 1 / Math.sqrt(1 + t * t);
        const s = c * t;
        for (let i = 0; i < m; i++) {
          const a = wp[i];
          const b = wq[i];
          wp[i] = c * a - s * b;
          wq[i] = s * a + c * b;
        }
        const vq = V[q];
        for (let i = 0; i < n; i++) {
          const a = vp[i];
          const b = vq[i];
          vp[i] = c * a - s * b;
          vq[i] = s * a + c * b;
        }
        norms[p] = alpha - t * gamma;
        norms[q] = beta + t * gamma;
      }
    }
    if (rotated === 0) break;
  }
  // normas exactas al final (las actualizadas acumulan redondeo)
  const sig = new Float64Array(n);
  for (let j = 0; j < n; j++) {
    let s = 0;
    const c = W[j];
    for (let i = 0; i < m; i++) s += c[i] * c[i];
    sig[j] = Math.sqrt(s);
  }
  const order = Array.from({ length: n }, (_, j) => j).sort((a, b) => sig[b] - sig[a]);
  const s = new Float64Array(n);
  const U: Float64Array[] = [];
  const Vs: Float64Array[] = [];
  const tiny = 1e-300;
  order.forEach((j, k) => {
    s[k] = sig[j];
    const u = new Float64Array(m);
    const w = W[j];
    if (sig[j] > tiny) for (let i = 0; i < m; i++) u[i] = w[i] / sig[j];
    // convención de signo: la entrada de mayor módulo de vᵢ es positiva
    const v = V[j];
    let big = 0;
    for (let i = 0; i < n; i++) if (Math.abs(v[i]) > Math.abs(big)) big = v[i];
    if (big < 0) {
      for (let i = 0; i < m; i++) u[i] = -u[i];
      const vv = new Float64Array(n);
      for (let i = 0; i < n; i++) vv[i] = -v[i];
      Vs.push(vv);
    } else Vs.push(v.slice());
    U.push(u);
  });
  return { m, n, s, U, V: Vs };
}

/** A_k = Σ_{i<k} σᵢ uᵢ vᵢᵀ (por filas). */
export function reconstruct(d: Svd, k: number): Float64Array {
  const { m, n } = d;
  const out = new Float64Array(m * n);
  for (let r = 0; r < k; r++) addLayer(out, d, r, 1);
  return out;
  void m;
}

/** Suma (o resta, con w = −1) la capa σᵣ uᵣ vᵣᵀ en `out`. */
export function addLayer(out: Float64Array, d: Svd, r: number, w = 1) {
  const { m, n } = d;
  const u = d.U[r];
  const v = d.V[r];
  const sr = d.s[r] * w;
  for (let i = 0; i < m; i++) {
    const a = sr * u[i];
    if (a === 0) continue;
    const off = i * n;
    for (let j = 0; j < n; j++) out[off + j] += a * v[j];
  }
}

/** Solo la capa σᵣ uᵣ vᵣᵀ. */
export function layer(d: Svd, r: number): Float64Array {
  const out = new Float64Array(d.m * d.n);
  addLayer(out, d, r, 1);
  return out;
}

/** Colas acumuladas: tail[k] = Σ_{i≥k} σᵢ² (k = 0..p). */
export function tails(s: Float64Array): Float64Array {
  const p = s.length;
  const t = new Float64Array(p + 1);
  for (let i = p - 1; i >= 0; i--) t[i] = t[i + 1] + s[i] * s[i];
  return t;
}

/* ------------------------------------------------------------------ */
/* Medidas de rango                                                    */
/* ------------------------------------------------------------------ */

export const stableRank = (s: ArrayLike<number>) => {
  let a = 0;
  let mx = 0;
  for (let i = 0; i < s.length; i++) {
    a += s[i] * s[i];
    mx = Math.max(mx, s[i]);
  }
  return mx > 0 ? a / (mx * mx) : 0;
};

/** Rango efectivo de Roy y Vetterli: exp de la entropía de pᵢ = σᵢ / Σσⱼ. */
export const effectiveRank = (s: ArrayLike<number>) => {
  let tot = 0;
  for (let i = 0; i < s.length; i++) tot += s[i];
  if (tot <= 0) return 0;
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    const p = s[i] / tot;
    if (p > 0) h -= p * Math.log(p);
  }
  return Math.exp(h);
};

export const numericalRank = (s: ArrayLike<number>, tol: number) => {
  let r = 0;
  for (let i = 0; i < s.length; i++) if (s[i] > tol) r++;
  return r;
};

/** Menor k con Σ_{i≤k} σᵢ² ≥ e · Σ σᵢ². */
export function energyRank(s: ArrayLike<number>, e: number) {
  let tot = 0;
  for (let i = 0; i < s.length; i++) tot += s[i] * s[i];
  if (tot === 0) return 0;
  let acc = 0;
  for (let i = 0; i < s.length; i++) {
    acc += s[i] * s[i];
    if (acc >= e * tot * (1 - 1e-12)) return i + 1;
  }
  return s.length;
}

/* ------------------------------------------------------------------ */
/* Gavish y Donoho                                                     */
/* ------------------------------------------------------------------ */

/** λ*(β): umbral óptimo con ruido conocido, en unidades de √n·σ (β = m/n ≤ 1). */
export const gdLambda = (b: number) => Math.sqrt(2 * (b + 1) + (8 * b) / (b + 1 + Math.sqrt(b * b + 14 * b + 1)));
/** ω(β) ≈ 0.56β³ − 0.95β² + 1.82β + 1.43: umbral con ruido desconocido, en unidades de la mediana de los σᵢ. */
export const gdOmega = (b: number) => 0.56 * b ** 3 - 0.95 * b ** 2 + 1.82 * b + 1.43;

/** Densidad de los valores singulares x = √λ de una matriz de ruido (Marchenko-Pastur), en unidades de √n·σ. */
export function mpSingularDensity(x: number, b: number) {
  const lo = 1 - Math.sqrt(b);
  const hi = 1 + Math.sqrt(b);
  if (x <= lo || x >= hi) return 0;
  const l = x * x;
  // densidad de λ: √((λ₊ − λ)(λ − λ₋)) / (2π β λ); cambio de variable λ = x², dλ = 2x dx
  const dl = Math.sqrt((hi * hi - l) * (l - lo * lo)) / (2 * Math.PI * b * l);
  return dl * 2 * x;
}

/** Posición asintótica del valor singular observado para una señal de intensidad θ (unidades √n·σ). */
export function bbpLocation(theta: number, b: number) {
  if (theta <= b ** 0.25) return 1 + Math.sqrt(b);
  return Math.sqrt((1 + theta * theta) * (b + theta * theta)) / theta;
}

/* ------------------------------------------------------------------ */
/* Imágenes de prueba (valores en [0, 1], por filas)                   */
/* ------------------------------------------------------------------ */

export interface Gray {
  w: number;
  h: number;
  data: Float64Array;
}

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** Paisaje sintético: cielo en degradado, sol, montañas, casa, árbol, hierba con textura y un poco de ruido de sensor. */
export function scene(N = 128): Gray {
  const rng = makeRng(7);
  const data = new Float64Array(N * N);
  // textura de la hierba: ruido suavizado
  const grass = new Float64Array(N * N);
  for (let i = 0; i < N * N; i++) grass[i] = rng.normal();
  for (let y = 0; y < N; y++) {
    const fy = y / N;
    for (let x = 0; x < N; x++) {
      const fx = x / N;
      // cielo
      let v = 0.9 - 0.32 * fy;
      // sol
      const ds = Math.hypot(fx - 0.76, fy - 0.2);
      v = Math.max(v, 1 - 0.5 * smooth(0.075, 0.09, ds));
      // montañas lejanas y cercanas
      const ridge1 = 0.47 + 0.07 * Math.sin(fx * 7.1 + 0.4) + 0.035 * Math.sin(fx * 17.3 + 1.3);
      const ridge2 = 0.58 + 0.05 * Math.sin(fx * 4.3 + 2.1) + 0.02 * Math.sin(fx * 23 + 0.2);
      if (fy > ridge1) v = 0.56 - 0.12 * (fy - ridge1);
      if (fy > ridge2) v = 0.42 - 0.1 * (fy - ridge2);
      // suelo con hierba
      if (fy > 0.74) v = 0.3 + 0.07 * grass[y * N + x] * 0.6 + 0.05 * Math.sin(fx * 60 + fy * 9);
      // casa
      const inHouse = fx > 0.14 && fx < 0.42 && fy > 0.6 && fy < 0.84;
      if (inHouse) v = 0.78;
      // tejado (triángulo)
      const roofTop = 0.47;
      const roofH = 0.13;
      const dxr = Math.abs(fx - 0.28);
      if (fy > roofTop && fy <= 0.6 && dxr < 0.17 * ((fy - roofTop) / roofH)) v = 0.18;
      // puerta y ventana
      if (fx > 0.25 && fx < 0.31 && fy > 0.7 && fy < 0.84) v = 0.12;
      if (fx > 0.17 && fx < 0.22 && fy > 0.64 && fy < 0.69) v = 0.35;
      if (fx > 0.35 && fx < 0.4 && fy > 0.64 && fy < 0.69) v = 0.35;
      // árbol
      const dt = Math.hypot(fx - 0.64, (fy - 0.6) * 0.85);
      if (fx > 0.625 && fx < 0.655 && fy > 0.62 && fy < 0.82) v = 0.16;
      if (dt < 0.085) v = 0.2 + 0.06 * Math.sin(fx * 90) * Math.sin(fy * 70);
      data[y * N + x] = v;
    }
  }
  for (let i = 0; i < N * N; i++) data[i] = Math.min(1, Math.max(0, data[i] + 0.012 * rng.normal()));
  return { w: N, h: N, data };
}

export type Pattern = 'scene' | 'hstripes' | 'plaid' | 'wave' | 'diag' | 'disk' | 'noise';

/** Texturas de rango conocido o muy alto. */
export function pattern(p: Pattern, N = 128): Gray {
  if (p === 'scene') return scene(N);
  const data = new Float64Array(N * N);
  const rng = makeRng(11);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      let v = 0;
      if (p === 'hstripes') v = Math.floor(y / 8) % 2 === 0 ? 0.85 : 0.2 + 0.25 * (y / N);
      else if (p === 'plaid') v = 0.15 + 0.4 * (Math.floor(x / 16) % 2) + 0.35 * (Math.floor(y / 12) % 2);
      else if (p === 'wave') v = 0.5 + 0.4 * Math.sin((2 * Math.PI * (x + y)) / 32);
      else if (p === 'diag') v = Math.floor((x + y) / 11) % 2 === 0 ? 0.85 : 0.15;
      else if (p === 'disk') v = Math.hypot(x - N / 2 + 0.5, y - N / 2 + 0.5) < N * 0.34 ? 0.85 : 0.15;
      else if (p === 'noise') v = 0.5 + 0.18 * rng.normal();
      data[y * N + x] = Math.min(1, Math.max(0, v));
    }
  return { w: N, h: N, data };
}

/* ------------------------------------------------------------------ */
/* Dibujo en canvas                                                    */
/* ------------------------------------------------------------------ */

/** Convierte cualquier color CSS resuelto (hex, rgb, oklch...) a [r, g, b] pintándolo en un canvas de 1×1. */
export function cssToRgb(color: string): [number, number, number] {
  if (typeof document === 'undefined') return [128, 128, 128];
  const c = document.createElement('canvas');
  c.width = 1;
  c.height = 1;
  const ctx = c.getContext('2d');
  if (!ctx) return [128, 128, 128];
  ctx.fillStyle = '#808080';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1, 1);
  const d = ctx.getImageData(0, 0, 1, 1).data;
  return [d[0], d[1], d[2]];
}

/** Pinta una matriz en escala de grises (valores en [lo, hi]). */
export function paintGray(canvas: HTMLCanvasElement | null, img: Float64Array, w: number, h: number, lo = 0, hi = 1) {
  if (!canvas) return;
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const id = ctx.createImageData(w, h);
  const sc = 255 / (hi - lo || 1);
  for (let i = 0; i < w * h; i++) {
    const g = Math.max(0, Math.min(255, Math.round((img[i] - lo) * sc)));
    id.data[4 * i] = g;
    id.data[4 * i + 1] = g;
    id.data[4 * i + 2] = g;
    id.data[4 * i + 3] = 255;
  }
  ctx.putImageData(id, 0, 0);
}

/** Pinta una matriz con signo con la escala divergente del tema (azul negativo, rojo positivo). */
export function paintDiverging(
  canvas: HTMLCanvasElement | null,
  img: Float64Array,
  w: number,
  h: number,
  vmax: number,
  cols: { neg: [number, number, number]; mid: [number, number, number]; pos: [number, number, number] },
) {
  if (!canvas) return;
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const id = ctx.createImageData(w, h);
  const inv = 1 / (vmax || 1);
  for (let i = 0; i < w * h; i++) {
    const t = Math.max(-1, Math.min(1, img[i] * inv));
    const a = Math.abs(t);
    const end = t >= 0 ? cols.pos : cols.neg;
    id.data[4 * i] = Math.round(cols.mid[0] + (end[0] - cols.mid[0]) * a);
    id.data[4 * i + 1] = Math.round(cols.mid[1] + (end[1] - cols.mid[1]) * a);
    id.data[4 * i + 2] = Math.round(cols.mid[2] + (end[2] - cols.mid[2]) * a);
    id.data[4 * i + 3] = 255;
  }
  ctx.putImageData(id, 0, 0);
}

/** Carga un fichero de imagen del usuario (local, sin red) y lo reduce a escala de grises con lado máximo `maxSide`. */
export function loadUserImage(file: File, maxSide = 128): Promise<Gray> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      const sc = Math.min(1, maxSide / Math.max(im.width, im.height));
      const w = Math.max(8, Math.round(im.width * sc));
      const h = Math.max(8, Math.round(im.height * sc));
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error('sin contexto 2D'));
        return;
      }
      ctx.drawImage(im, 0, 0, w, h);
      const d = ctx.getImageData(0, 0, w, h).data;
      const data = new Float64Array(w * h);
      for (let i = 0; i < w * h; i++) data[i] = (0.2126 * d[4 * i] + 0.7152 * d[4 * i + 1] + 0.0722 * d[4 * i + 2]) / 255;
      URL.revokeObjectURL(url);
      resolve({ w, h, data });
    };
    im.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('no se pudo leer la imagen'));
    };
    im.src = url;
  });
}

/* ------------------------------------------------------------------ */
/* Formato y hooks                                                     */
/* ------------------------------------------------------------------ */

/** Número con signo menos tipográfico. */
export function nf(x: number, d = 2) {
  const v = Math.abs(x) < 0.5 * 10 ** -d ? 0 : x;
  return v.toFixed(d).replace('-', '−');
}
/** Porcentaje legible: más decimales cuando es pequeño. */
export function pct(x: number) {
  const p = 100 * x;
  if (p === 0) return '0 %';
  if (p < 0.1) return `${p.toFixed(3)} %`;
  if (p < 10) return `${p.toFixed(2)} %`;
  return `${p.toFixed(1)} %`;
}
/** Potencia de 10 legible para ejes logarítmicos. */
export function pow10Label(e: number) {
  if (e === 0) return '1';
  if (e === 1) return '10';
  return `10${superscript(e)}`;
}
function superscript(e: number) {
  const map: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
  return String(e)
    .split('')
    .map((ch) => map[ch] ?? ch)
    .join('');
}
/** Redondeo a centésimas para coordenadas SVG (evita avisos de hidratación). */
export const r2 = (x: number) => Math.round(x * 100) / 100;

export function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

export function useElementWidth<T extends HTMLElement>(initial = 600) {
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
