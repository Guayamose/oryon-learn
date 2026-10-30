/*
  Utilidades de los interactivos de m05-l17 (bootstrap avanzado).
  Reutiliza el marco SVG, las escalas, la normal y los histogramas de m05-l16, y añade:
  los tres escenarios de la carrera de coberturas (media de una lognormal, varianza de una normal y correlación
  de una normal bivariante) con su error estándar por fórmula para el bootstrap-t, los niveles BCa, la serie AR(1)
  con su error estándar exacto de la media y el error estándar exacto del bootstrap por bloques móviles,
  y la función de distribución de una gamma de forma entera (para la expansión de Edgeworth).
*/
import { PhiInv, Phi, type Gen } from '@/widgets/m05/l16/lib';

export {
  Frame,
  SvgText,
  scaleOf,
  invScaleOf,
  linearTicks,
  logTicks,
  panelTitle,
  twoCols,
  f2,
  pctf,
  minus,
  thousands,
  rng,
  useNarrow,
  useWidth,
  clamp,
  Phi,
  PhiInv,
  phi,
  linePath,
  areaPath,
  histogram,
  histBars,
  histOutline,
  sortedCopy,
  quantSorted,
  meanOf,
  sdOf,
} from '@/widgets/m05/l16/lib';
export type { Tick, Scale, Margin, Gen } from '@/widgets/m05/l16/lib';

/* ------------------------------------------------------------------ */
/* Escenarios de la carrera de coberturas                              */
/* ------------------------------------------------------------------ */

export type RaceKey = 'meanLn' | 'varN' | 'corrN';

export interface RaceScenario {
  key: RaceKey;
  label: string;
  /** Número de coordenadas por observación (1 o 2). */
  dim: 1 | 2;
  truth: number;
  /** Rellena x (longitud n·dim) con una muestra de la población. */
  draw: (x: Float64Array, n: number, g: Gen) => void;
  /** Estadístico y error estándar por fórmula de las observaciones idx[0..m). */
  stat: (x: Float64Array, idx: Int32Array, m: number) => [number, number];
}

const RHO = 0.6;

export const RACE: Record<RaceKey, RaceScenario> = {
  meanLn: {
    key: 'meanLn',
    label: 'media, lognormal',
    dim: 1,
    truth: Math.exp(0.5),
    draw: (x, n, g) => {
      for (let i = 0; i < n; i++) x[i] = Math.exp(g.normal());
    },
    stat: (x, idx, m) => {
      let s = 0;
      let s2 = 0;
      for (let k = 0; k < m; k++) {
        const v = x[idx[k]];
        s += v;
        s2 += v * v;
      }
      const mu = s / m;
      const v = Math.max(0, (s2 - m * mu * mu) / (m - 1));
      return [mu, Math.sqrt(v / m)];
    },
  },
  varN: {
    key: 'varN',
    label: 'varianza, normal',
    dim: 1,
    truth: 1,
    draw: (x, n, g) => {
      for (let i = 0; i < n; i++) x[i] = g.normal();
    },
    stat: (x, idx, m) => {
      let s = 0;
      for (let k = 0; k < m; k++) s += x[idx[k]];
      const mu = s / m;
      let m2 = 0;
      let m4 = 0;
      for (let k = 0; k < m; k++) {
        const d = x[idx[k]] - mu;
        const d2 = d * d;
        m2 += d2;
        m4 += d2 * d2;
      }
      const s2 = m2 / (m - 1);
      m2 /= m;
      m4 /= m;
      return [s2, Math.sqrt(Math.max(m4 - m2 * m2, 1e-300) / m)];
    },
  },
  corrN: {
    key: 'corrN',
    label: 'correlación, normal',
    dim: 2,
    truth: RHO,
    draw: (x, n, g) => {
      const c = Math.sqrt(1 - RHO * RHO);
      for (let i = 0; i < n; i++) {
        const a = g.normal();
        x[2 * i] = a;
        x[2 * i + 1] = RHO * a + c * g.normal();
      }
    },
    stat: (x, idx, m) => {
      let sx = 0;
      let sy = 0;
      for (let k = 0; k < m; k++) {
        sx += x[2 * idx[k]];
        sy += x[2 * idx[k] + 1];
      }
      const mx = sx / m;
      const my = sy / m;
      let m20 = 0, m02 = 0, m11 = 0, m40 = 0, m04 = 0, m22 = 0, m31 = 0, m13 = 0;
      for (let k = 0; k < m; k++) {
        const dx = x[2 * idx[k]] - mx;
        const dy = x[2 * idx[k] + 1] - my;
        const xx = dx * dx;
        const yy = dy * dy;
        m20 += xx;
        m02 += yy;
        m11 += dx * dy;
        m40 += xx * xx;
        m04 += yy * yy;
        m22 += xx * yy;
        m31 += xx * dx * dy;
        m13 += dx * dy * yy;
      }
      m20 /= m; m02 /= m; m11 /= m; m40 /= m; m04 /= m; m22 /= m; m31 /= m; m13 /= m;
      const r = m11 / Math.sqrt(m20 * m02);
      // método delta no paramétrico para la correlación de Pearson
      const v = ((r * r) / (4 * m)) * (m40 / (m20 * m20) + m04 / (m02 * m02) + (2 * m22) / (m20 * m02) + (4 * m22) / (m11 * m11) - (4 * m31) / (m11 * m20) - (4 * m13) / (m11 * m02));
      return [r, Math.sqrt(Math.max(v, 1e-300))];
    },
  },
};

/** Nivel BCa: Φ(z0 + (z0 + z_α)/(1 − a(z0 + z_α))); NaN si el denominador no es positivo. */
export function bcaLevel(z0: number, a: number, alpha: number): number {
  const za = PhiInv(alpha);
  const w = z0 + za;
  const den = 1 - a * w;
  if (den <= 0) return NaN;
  return Phi(z0 + w / den);
}

/** Lo mismo en la escala z: devuelve z0 + (z0 + z)/(1 − a(z0 + z)). */
export function bcaZ(z0: number, a: number, z: number): number {
  const w = z0 + z;
  const den = 1 - a * w;
  if (den <= 0) return NaN;
  return z0 + w / den;
}

/** Aceleración por jackknife a partir de los valores sin la observación i. */
export function accelFromJack(jack: Float64Array): number {
  const n = jack.length;
  let m = 0;
  for (let i = 0; i < n; i++) m += jack[i];
  m /= n;
  let s2 = 0;
  let s3 = 0;
  for (let i = 0; i < n; i++) {
    const u = m - jack[i];
    s2 += u * u;
    s3 += u * u * u;
  }
  return s2 > 0 ? s3 / (6 * Math.pow(s2, 1.5)) : 0;
}

/* ------------------------------------------------------------------ */
/* Series AR(1) y bootstrap por bloques                                */
/* ------------------------------------------------------------------ */

/** Serie AR(1) estacionaria X_t = φ X_{t−1} + ε_t con ε_t ~ N(0, 1). */
export function ar1(n: number, ph: number, g: Gen): Float64Array {
  const x = new Float64Array(n);
  x[0] = g.normal() / Math.sqrt(1 - ph * ph);
  for (let t = 1; t < n; t++) x[t] = ph * x[t - 1] + g.normal();
  return x;
}

/** Error estándar exacto de la media de n observaciones de un AR(1) con innovaciones de varianza 1. */
export function ar1TrueSe(n: number, ph: number): number {
  const v0 = 1 / (1 - ph * ph);
  let s = 1;
  let pk = 1;
  for (let k = 1; k < n; k++) {
    pk *= ph;
    s += 2 * (1 - k / n) * pk;
  }
  return Math.sqrt((v0 * s) / n);
}

/** Error estándar exacto (sin Monte Carlo) del bootstrap por bloques móviles de la media, con k = n/ℓ bloques. */
export function mbbSe(x: Float64Array, l: number): number {
  const n = x.length;
  const N = n - l + 1;
  let run = 0;
  for (let t = 0; t < l; t++) run += x[t];
  let s = 0;
  let s2 = 0;
  for (let j = 0; j < N; j++) {
    if (j > 0) run += x[j + l - 1] - x[j - 1];
    const bm = run / l;
    s += bm;
    s2 += bm * bm;
  }
  const mu = s / N;
  const vb = Math.max(0, s2 / N - mu * mu);
  return Math.sqrt(vb / (n / l));
}

/* ------------------------------------------------------------------ */
/* Gamma de forma entera                                               */
/* ------------------------------------------------------------------ */

/** P(G ≤ x) para G ~ Gamma(k, 1) con k entero: 1 − Σ_{j<k} e^{−x} x^j / j!. */
export function gammaCdfInt(k: number, x: number): number {
  if (x <= 0) return 0;
  let logTerm = -x;
  let sum = Math.exp(logTerm);
  for (let j = 1; j < k; j++) {
    logTerm += Math.log(x) - Math.log(j);
    sum += Math.exp(logTerm);
  }
  return Math.min(1, Math.max(0, 1 - sum));
}
