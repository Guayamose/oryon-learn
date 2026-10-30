/*
  Utilidades compartidas por los interactivos de m07-l03 (información mutua, procesamiento de datos y Fano).
  Todo en bits (logaritmo en base 2). Convención: 0 log 0 = 0.
*/
import { r2 as kitR2 } from '@/widgets/kit';

/** coordenada SVG redondeada a centésimas: servidor y navegador coinciden */
export const r2 = kitR2;

/** número con `d` decimales y signo menos tipográfico (sin "−0") */
export const f2 = (x: number, d = 2) => {
  if (Number.isNaN(x)) return 'n/d';
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  const r = Number(x.toFixed(d));
  return (Math.abs(r) < 0.5 * 10 ** -d ? 0 : r).toFixed(d).replace('-', '−');
};

/** con signo explícito (+0.21, −0.13) */
export const sgn = (x: number, d = 2) => {
  const s = f2(x, d);
  return Number.isFinite(x) && Number(x.toFixed(d)) > 0 ? '+' + s : s;
};

/** −x log₂ x con 0 log 0 = 0 */
export const xlog2x = (x: number) => (x > 1e-15 ? -x * Math.log2(x) : 0);

/** entropía en bits de un vector de masas */
export function entropyBits(p: number[]): number {
  let h = 0;
  for (const x of p) h += xlog2x(x);
  return h;
}

/** entropía binaria en bits */
export const h2 = (p: number) => xlog2x(p) + xlog2x(1 - p);

/* ------------------------------------------------------------------ */
/* Tablas conjuntas 2D                                                 */
/* ------------------------------------------------------------------ */

export interface TableStats {
  px: number[];
  py: number[];
  HX: number;
  HY: number;
  HXY: number;
  HXgY: number;
  HYgX: number;
  /** información mutua como H(X) + H(Y) − H(X,Y) */
  I: number;
  /** contribución de cada celda a la KL entre la conjunta y el producto de marginales */
  contrib: number[][];
  /** suma de las contribuciones (la información mutua como divergencia) */
  Ikl: number;
}

export function tableStats(t: number[][]): TableStats {
  const n = t.length;
  const m = t[0].length;
  const px = t.map((row) => row.reduce((a, b) => a + b, 0));
  const py = Array.from({ length: m }, (_, j) => t.reduce((a, row) => a + row[j], 0));
  const HXY = entropyBits(t.flat());
  const HX = entropyBits(px);
  const HY = entropyBits(py);
  const contrib = t.map((row, i) => row.map((v, j) => (v > 1e-15 && px[i] > 0 && py[j] > 0 ? v * Math.log2(v / (px[i] * py[j])) : 0)));
  let Ikl = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) Ikl += contrib[i][j];
  return { px, py, HX, HY, HXY, HXgY: HXY - HY, HYgX: HXY - HX, I: HX + HY - HXY, contrib, Ikl };
}

/** fija la masa del elemento i en `target` y reescala el resto en proporción a `base` */
export function redistribute(base: number[], i: number, target: number): number[] {
  const t = Math.min(1, Math.max(0, target));
  const rest = base.reduce((a, v, j) => (j === i ? a : a + v), 0);
  return base.map((v, j) => {
    if (j === i) return t;
    if (rest > 1e-12) return (v * (1 - t)) / rest;
    return (1 - t) / (base.length - 1);
  });
}

export const flat = (t: number[][]) => t.flat();
export const unflat = (v: number[], cols: number): number[][] => {
  const out: number[][] = [];
  for (let i = 0; i < v.length; i += cols) out.push(v.slice(i, i + cols));
  return out;
};

/* ------------------------------------------------------------------ */
/* Geometría de dos círculos con área de solape exacta                 */
/* ------------------------------------------------------------------ */

/** área de la intersección de dos círculos de radios r1, r2 con centros a distancia d */
export function lensArea(r1: number, r2: number, d: number): number {
  if (d >= r1 + r2) return 0;
  if (d <= Math.abs(r1 - r2)) return Math.PI * Math.min(r1, r2) ** 2;
  const a = r1 * r1 * Math.acos(Math.min(1, Math.max(-1, (d * d + r1 * r1 - r2 * r2) / (2 * d * r1))));
  const b = r2 * r2 * Math.acos(Math.min(1, Math.max(-1, (d * d + r2 * r2 - r1 * r1) / (2 * d * r2))));
  const c = 0.5 * Math.sqrt(Math.max(0, (-d + r1 + r2) * (d + r1 - r2) * (d - r1 + r2) * (d + r1 + r2)));
  return a + b - c;
}

/** distancia entre centros para que el solape tenga área A (el área decrece con d: bisección) */
export function distForOverlap(r1: number, r2: number, A: number): number {
  const lo = Math.abs(r1 - r2);
  const hi = r1 + r2;
  if (A >= Math.PI * Math.min(r1, r2) ** 2 - 1e-9) return lo;
  if (A <= 1e-9) return hi;
  let a = lo;
  let b = hi;
  for (let k = 0; k < 60; k++) {
    const m = 0.5 * (a + b);
    if (lensArea(r1, r2, m) > A) a = m;
    else b = m;
  }
  return 0.5 * (a + b);
}

/* ------------------------------------------------------------------ */
/* Tres variables binarias: átomos del diagrama de información        */
/* ------------------------------------------------------------------ */

export type SystemKey = 'xor' | 'and' | 'cadena' | 'causa';

/** probabilidad de que dos bits u, v coincidan con ruido e: P(u | v) con flip de probabilidad e */
const kern = (u: number, v: number, e: number) => (u === v ? 1 - e : e);

/** conjunta p(x, y, z) como vector de 8 con índice 4x + 2y + z */
export function makeXyz(kind: SystemKey, eps: number): number[] {
  const out: number[] = [];
  for (let x = 0; x < 2; x++)
    for (let y = 0; y < 2; y++)
      for (let z = 0; z < 2; z++) {
        switch (kind) {
          case 'xor':
            out.push(0.25 * kern(z, x ^ y, eps));
            break;
          case 'and':
            out.push(0.25 * kern(z, x & y, eps));
            break;
          case 'cadena':
            out.push(0.5 * kern(y, x, eps) * kern(z, y, eps));
            break;
          default:
            out.push(0.5 * kern(x, z, eps) * kern(y, z, eps));
        }
      }
  return out;
}

export interface Atoms {
  Hx: number;
  Hy: number;
  Hz: number;
  Hxy: number;
  Hxz: number;
  Hyz: number;
  Hxyz: number;
  /** H(X|Y,Z), H(Y|X,Z), H(Z|X,Y) */
  ax: number;
  ay: number;
  az: number;
  /** I(X;Y|Z), I(X;Z|Y), I(Y;Z|X) */
  axy: number;
  axz: number;
  ayz: number;
  /** información de interacción I(X;Y;Z) = I(X;Y) − I(X;Y|Z) */
  c: number;
  Ixy: number;
  Ixz: number;
  Iyz: number;
  /** I(X,Y;Z) */
  IxyZ: number;
}

export function atoms(P: number[]): Atoms {
  const m = (keep: number[]) => {
    const acc = new Map<number, number>();
    P.forEach((p, idx) => {
      const bits = [(idx >> 2) & 1, (idx >> 1) & 1, idx & 1];
      const key = keep.reduce((k, i) => k * 2 + bits[i], 0);
      acc.set(key, (acc.get(key) ?? 0) + p);
    });
    return entropyBits([...acc.values()]);
  };
  const Hx = m([0]);
  const Hy = m([1]);
  const Hz = m([2]);
  const Hxy = m([0, 1]);
  const Hxz = m([0, 2]);
  const Hyz = m([1, 2]);
  const Hxyz = entropyBits(P);
  const axy = Hxz + Hyz - Hz - Hxyz;
  const axz = Hxy + Hyz - Hy - Hxyz;
  const ayz = Hxy + Hxz - Hx - Hxyz;
  const c = Hx + Hy + Hz - Hxy - Hxz - Hyz + Hxyz;
  return {
    Hx,
    Hy,
    Hz,
    Hxy,
    Hxz,
    Hyz,
    Hxyz,
    ax: Hxyz - Hyz,
    ay: Hxyz - Hxz,
    az: Hxyz - Hxy,
    axy,
    axz,
    ayz,
    c,
    Ixy: Hx + Hy - Hxy,
    Ixz: Hx + Hz - Hxz,
    Iyz: Hy + Hz - Hyz,
    IxyZ: Hxy + Hz - Hxyz,
  };
}

/* ------------------------------------------------------------------ */
/* Canales sobre un alfabeto de 8 símbolos (procesamiento de datos)    */
/* ------------------------------------------------------------------ */

export const K = 8;
export type Stage = 'ninguna' | 'ruido' | 'cuant' | 'par' | 'perm' | 'ver';

export const STAGE_LABEL: Record<Stage, string> = {
  ninguna: 'Ninguna',
  ruido: 'Canal con ruido',
  cuant: 'Cuantizar (agrupar pares)',
  par: 'Paridad del símbolo',
  perm: 'Permutación (invertible)',
  ver: 'Mirar X otra vez (trampa)',
};

export const STAGE_SHORT: Record<Stage, string> = {
  ninguna: 'nada',
  ruido: 'ruido',
  cuant: 'agrupar',
  par: 'paridad',
  perm: 'permutar',
  ver: 'ver X',
};

const eye = () => Array.from({ length: K }, (_, i) => Array.from({ length: K }, (_, j) => (i === j ? 1 : 0)));
const fromMap = (f: (k: number) => number) => Array.from({ length: K }, (_, i) => Array.from({ length: K }, (_, j) => (f(i) === j ? 1 : 0)));

/** matriz estocástica por filas de la etapa (null para «ver X», que no es un canal sobre la salida anterior) */
export function stageMatrix(kind: Stage, eps: number): number[][] | null {
  switch (kind) {
    case 'ruido':
      return Array.from({ length: K }, (_, i) => Array.from({ length: K }, (_, j) => (i === j ? 1 - eps : eps / (K - 1))));
    case 'cuant':
      return fromMap((k) => 2 * Math.floor(k / 2));
    case 'par':
      return fromMap((k) => k % 2);
    case 'perm':
      return fromMap((k) => (3 * k + 1) % K);
    case 'ver':
      return null;
    default:
      return eye();
  }
}

export const matMul = (A: number[][], B: number[][]) => A.map((row) => B[0].map((_, j) => row.reduce((s, v, k) => s + v * B[k][j], 0)));

/** información mutua I(X;Y) en bits con X uniforme sobre K símbolos y Y | X dado por la fila de M */
export function miChannel(M: number[][]): number {
  const n = M.length;
  const py = M[0].map((_, j) => M.reduce((s, row) => s + row[j] / n, 0));
  let I = 0;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < M[0].length; j++) {
      const p = M[i][j] / n;
      if (p > 1e-15) I += p * Math.log2(p / ((1 / n) * py[j]));
    }
  return I;
}

/** canales acumulados M_0 = I (Y_0 = X), M_1, ..., M_n de X a cada salida */
export function chainMatrices(stages: Stage[], eps: number): number[][][] {
  const out: number[][][] = [eye()];
  for (const s of stages) {
    const S = stageMatrix(s, eps);
    out.push(S === null ? eye() : matMul(out[out.length - 1], S));
  }
  return out;
}

/** prueba muchos canales aleatorios sobre la última salida y mide cuánto cambia I(X;·) */
export function searchCounterexamples(M: number[][], seed: number, n = 3000) {
  // generador sencillo reproducible (mulberry32)
  let a = seed >>> 0;
  const u = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const base = miChannel(M);
  let maxGap = -Infinity;
  let ties = 0;
  let sum = 0;
  let strict = 0;
  for (let k = 0; k < n; k++) {
    let S: number[][];
    const type = k % 3;
    if (type === 0) {
      // canal estocástico con filas dispersas
      S = Array.from({ length: K }, () => {
        const w = Array.from({ length: K }, () => Math.pow(-Math.log(1 - u() * 0.999999), 3));
        const s = w.reduce((x, y) => x + y, 0);
        return w.map((v) => v / s);
      });
    } else if (type === 1) {
      // función determinista aleatoria
      const f = Array.from({ length: K }, () => Math.floor(u() * K));
      S = fromMap((i) => f[i]);
    } else {
      // permutación aleatoria
      const idx = Array.from({ length: K }, (_, i) => i);
      for (let i = K - 1; i > 0; i--) {
        const j = Math.floor(u() * (i + 1));
        [idx[i], idx[j]] = [idx[j], idx[i]];
      }
      S = fromMap((i) => idx[i]);
    }
    const gap = miChannel(matMul(M, S)) - base;
    if (gap > maxGap) maxGap = gap;
    if (Math.abs(gap) < 1e-9) ties++;
    else {
      strict++;
      sum += gap;
    }
  }
  return { n, base, maxGap, ties, meanLoss: strict > 0 ? sum / strict : 0 };
}

/* ------------------------------------------------------------------ */
/* Fano                                                                */
/* ------------------------------------------------------------------ */

/** F(Pe) = h(Pe) + Pe log2(m − 1): lado derecho de la desigualdad de Fano */
export const fanoF = (pe: number, m: number) => h2(pe) + (m > 1 ? pe * Math.log2(m - 1) : 0);

/** cota inferior de Fano: la menor Pe con F(Pe) ≥ h, en la rama creciente [0, (m − 1)/m] */
export function fanoMinError(h: number, m: number): number {
  const top = (m - 1) / m;
  if (h <= 0) return 0;
  if (h >= Math.log2(m)) return top;
  let lo = 0;
  let hi = top;
  for (let k = 0; k < 60; k++) {
    const mid = 0.5 * (lo + hi);
    if (fanoF(mid, m) < h) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

export const FANO_MODEL_NAMES = [
  'Regresión logística, 1 componente',
  'Regresión logística, 2 componentes',
  'Regresión logística, 3 componentes',
  'Regresión logística, 5 componentes',
  'Regresión logística, 8 componentes',
  'Regresión logística, 15 componentes',
  'Regresión logística, 40 componentes',
  'Vecinos más próximos (k = 5)',
];

/**
 * Clasificadores reales sobre las primeras m clases de `digits` de scikit-learn: [modelo, Pe, H(X | X̂)] en bits,
 * con predicciones por validación cruzada de 5 pliegues (la matriz de confusión da la conjunta empírica de (X, X̂)).
 * La regresión logística usa las k primeras componentes principales; kNN usa los 64 píxeles.
 */
export const FANO_POINTS: Record<number, [number, number, number][]> = {
  3: [[0, 0.3054, 0.7578], [1, 0.054, 0.3045], [2, 0.0447, 0.2447], [3, 0.0074, 0.0579], [4, 0.0074, 0.0628], [5, 0.0019, 0.0167], [6, 0.0037, 0.0334]],
  4: [[0, 0.3222, 1.027], [1, 0.2222, 0.8633], [2, 0.1069, 0.5531], [3, 0.0236, 0.1637], [4, 0.0153, 0.1132], [5, 0.0139, 0.1065], [6, 0.0069, 0.0594]],
  5: [[0, 0.3574, 1.191], [1, 0.1376, 0.6515], [2, 0.0921, 0.5293], [3, 0.0577, 0.3726], [4, 0.0222, 0.1708], [5, 0.0155, 0.1239], [6, 0.0067, 0.0574], [7, 0.0011, 0.0099]],
  6: [[0, 0.4266, 1.4157], [1, 0.1837, 0.9148], [2, 0.1053, 0.6385], [3, 0.0489, 0.3374], [4, 0.0286, 0.2148], [5, 0.0231, 0.187], [6, 0.0139, 0.1157], [7, 0.0028, 0.0248]],
  7: [[0, 0.4264, 1.4638], [1, 0.2184, 1.0008], [2, 0.14, 0.7738], [3, 0.0506, 0.3598], [4, 0.0293, 0.2343], [5, 0.0269, 0.2105], [6, 0.0174, 0.1408], [7, 0.004, 0.0354]],
  8: [[0, 0.6126, 1.9151], [1, 0.334, 1.2441], [2, 0.183, 0.9139], [3, 0.079, 0.5273], [4, 0.0388, 0.2959], [5, 0.027, 0.2155], [6, 0.0208, 0.1708], [7, 0.0076, 0.0635]],
  9: [[0, 0.6636, 2.1173], [1, 0.4057, 1.4533], [2, 0.2566, 1.1329], [3, 0.115, 0.7065], [4, 0.068, 0.4608], [5, 0.0402, 0.2996], [6, 0.0266, 0.2105], [7, 0.0124, 0.0922]],
  10: [[0, 0.6433, 2.2133], [1, 0.3951, 1.6212], [2, 0.2994, 1.3062], [3, 0.1497, 0.8992], [4, 0.0996, 0.6222], [5, 0.0518, 0.3829], [6, 0.0317, 0.2463], [7, 0.0145, 0.1127]],
};

/* ------------------------------------------------------------------ */
/* Información mutua estimada con histogramas (plug-in)                */
/* ------------------------------------------------------------------ */

/** rangos 0..n−1 de un vector (empates por orden de aparición) */
export function ranks(v: number[]): number[] {
  const idx = v.map((_, i) => i).sort((a, b) => v[a] - v[b]);
  const r = new Array<number>(v.length);
  idx.forEach((i, k) => {
    r[i] = k;
  });
  return r;
}

/** información mutua plug-in en bits con casillas de igual frecuencia (kxk) a partir de los rangos de cada variable */
export function pluginMI(rx: number[], ry: number[], bins: number): number {
  const n = rx.length;
  const cnt = new Array<number>(bins * bins).fill(0);
  for (let i = 0; i < n; i++) {
    const a = Math.min(bins - 1, Math.floor((rx[i] * bins) / n));
    const b = Math.min(bins - 1, Math.floor((ry[i] * bins) / n));
    cnt[a * bins + b]++;
  }
  const px = new Array<number>(bins).fill(0);
  const py = new Array<number>(bins).fill(0);
  for (let a = 0; a < bins; a++)
    for (let b = 0; b < bins; b++) {
      px[a] += cnt[a * bins + b];
      py[b] += cnt[a * bins + b];
    }
  let I = 0;
  for (let a = 0; a < bins; a++)
    for (let b = 0; b < bins; b++) {
      const c = cnt[a * bins + b];
      if (c > 0) I += (c / n) * Math.log2((c * n) / (px[a] * py[b]));
    }
  return I;
}

export const pearson = (x: number[], y: number[]) => {
  const n = x.length;
  const mx = x.reduce((a, b) => a + b, 0) / n;
  const my = y.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (x[i] - mx) * (y[i] - my);
    sxx += (x[i] - mx) ** 2;
    syy += (y[i] - my) ** 2;
  }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : 0;
};
