/* Utilidades de m08-l01 (sin dependencias: se pueden probar con node). */

export const r2 = (x: number) => Math.round(x * 100) / 100;

/** Generador pseudoaleatorio determinista (mulberry32). */
export function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Notación científica compacta: 2.3×10^7, con exponente en superíndice Unicode. */
const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };
export function sci(x: number, digits = 1): string {
  if (!Number.isFinite(x)) return '∞';
  if (x === 0) return '0';
  const e = Math.floor(Math.log10(Math.abs(x)));
  if (e >= -2 && e < 6) {
    const v = Number(x.toPrecision(3));
    return v.toLocaleString('en-US', { maximumFractionDigits: 2, useGrouping: false });
  }
  let m = x / 10 ** e;
  let ee = e;
  if (Number(m.toFixed(digits)) >= 10) {
    m /= 10;
    ee += 1;
  }
  const exp = String(ee)
    .split('')
    .map((c) => SUP[c] ?? c)
    .join('');
  return `${m.toFixed(digits)}×10${exp}`;
}

/** Potencia de diez dada como exponente (real): «10^x» con notación científica. */
export function sciFromLog10(x: number, digits = 1): string {
  if (!Number.isFinite(x)) return '∞';
  if (x < 6) return sci(10 ** x, digits);
  const e = Math.floor(x);
  const m = 10 ** (x - e);
  let mm = m;
  let ee = e;
  if (Number(mm.toFixed(digits)) >= 10) {
    mm /= 10;
    ee += 1;
  }
  const exp = String(ee)
    .split('')
    .map((c) => SUP[c] ?? c)
    .join('');
  return `${mm.toFixed(digits)}×10${exp}`;
}

/* ------------------------------------------------------------------ */
/* Quicksort determinista con contador de comparaciones y adversario    */
/* ------------------------------------------------------------------ */

export type PivotRule = 'first' | 'middle' | 'median3' | 'random';
export type Cmp = (x: number, y: number) => number;

/**
 * Quicksort (partición de Lomuto, pila explícita) sobre un array de «identificadores». Toda la información sobre
 * el orden llega a través de `cmp`, que cuenta las comparaciones. Devuelve el array ordenado de identificadores.
 */
export function quicksortIds(ids: number[], cmp: Cmp, rule: PivotRule, rnd: () => number): number[] {
  const a = ids.slice();
  const stack: [number, number][] = [[0, a.length - 1]];
  const swap = (i: number, j: number) => {
    const t = a[i];
    a[i] = a[j];
    a[j] = t;
  };
  while (stack.length) {
    const [lo, hi] = stack.pop() as [number, number];
    if (lo >= hi) continue;
    // elección del pivote: se lleva a la posición hi
    let p = lo;
    if (rule === 'middle') p = (lo + hi) >> 1;
    else if (rule === 'random') p = lo + Math.floor(rnd() * (hi - lo + 1));
    else if (rule === 'median3') {
      const m = (lo + hi) >> 1;
      // mediana de a[lo], a[m], a[hi] con tres comparaciones como mucho
      const c1 = cmp(a[lo], a[m]);
      const c2 = cmp(a[m], a[hi]);
      if (c1 <= 0 && c2 <= 0) p = m;
      else if (c1 >= 0 && c2 >= 0) p = m;
      else {
        const c3 = cmp(a[lo], a[hi]);
        if (c1 < 0) p = c3 < 0 ? hi : lo; // lo < m, m > hi: la mediana es max(lo, hi)
        else p = c3 < 0 ? lo : hi; // lo > m, m < hi: la mediana es min(lo, hi)
      }
    }
    swap(p, hi);
    const pivot = a[hi];
    let i = lo;
    for (let j = lo; j < hi; j++) {
      if (cmp(a[j], pivot) < 0) {
        swap(i, j);
        i++;
      }
    }
    swap(i, hi);
    stack.push([lo, i - 1], [i + 1, hi]);
  }
  return a;
}

/** Número de comparaciones de quicksort sobre los valores dados. */
export function countComparisons(values: number[], rule: PivotRule, seed = 1): number {
  let count = 0;
  const cmp: Cmp = (x, y) => {
    count++;
    return values[x] - values[y];
  };
  const ids = values.map((_, i) => i);
  quicksortIds(ids, cmp, rule, mulberry(seed));
  return count;
}

/**
 * Adversario adaptativo de McIlroy («A killer adversary for quicksort», 1999). No mira el código de la ordenación:
 * solo responde a sus comparaciones. Los elementos empiezan «gaseosos» (por encima de todo lo fijado) y se
 * solidifican, con el siguiente valor más pequeño, cuando una comparación obliga a decidir. Devuelve la
 * entrada (valores 0..n-1 por posición) contra la que la ordenación empleó muchas comparaciones.
 */
export function mcilroyAdversary(n: number, rule: PivotRule, seed = 1): number[] {
  const gas = n;
  const val = new Array<number>(n).fill(gas);
  let nsolid = 0;
  let candidate = -1;
  const cmp: Cmp = (x, y) => {
    if (val[x] === gas && val[y] === gas) {
      if (x === candidate) val[x] = nsolid++;
      else val[y] = nsolid++;
    }
    if (val[x] === gas) candidate = x;
    else if (val[y] === gas) candidate = y;
    return val[x] - val[y];
  };
  const ids = Array.from({ length: n }, (_, i) => i);
  quicksortIds(ids, cmp, rule, mulberry(seed));
  // los elementos que nunca se solidificaron reciben los valores restantes, en el orden de sus posiciones
  for (let i = 0; i < n; i++) if (val[i] === gas) val[i] = nsolid++;
  return val;
}

export type InputKind = 'random' | 'sorted' | 'reversed' | 'organ' | 'adversary';

export function makeInput(kind: InputKind, n: number, rule: PivotRule, seed = 7): number[] {
  if (kind === 'sorted') return Array.from({ length: n }, (_, i) => i);
  if (kind === 'reversed') return Array.from({ length: n }, (_, i) => n - 1 - i);
  if (kind === 'organ') {
    // «tubo de órgano»: crece hasta la mitad y decrece
    return Array.from({ length: n }, (_, i) => (i < n / 2 ? 2 * i : 2 * (n - 1 - i) + 1));
  }
  if (kind === 'adversary') return mcilroyAdversary(n, rule, seed);
  const rnd = mulberry(seed);
  const v = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const t = v[i];
    v[i] = v[j];
    v[j] = t;
  }
  return v;
}

/* ------------------------------------------------------------------ */
/* Crecimientos: la carrera (trabajamos con x = log10 n para no desbordar) */
/* ------------------------------------------------------------------ */

export type GrowthKey = 'log' | 'lin' | 'nlogn' | 'quad' | 'exp' | 'fact';

export const GROWTH: { key: GrowthKey; tex: string; name: string }[] = [
  { key: 'log', tex: String.raw`\log n`, name: 'logarítmico' },
  { key: 'lin', tex: String.raw`n`, name: 'lineal' },
  { key: 'nlogn', tex: String.raw`n\log n`, name: 'casi lineal' },
  { key: 'quad', tex: String.raw`n^2`, name: 'cuadrático' },
  { key: 'exp', tex: String.raw`2^n`, name: 'exponencial' },
  { key: 'fact', tex: String.raw`n!`, name: 'factorial' },
];

const LOG2_10 = Math.log2(10);
const LOG10_2 = Math.log10(2);

/** ln n! por Stirling con corrección (error relativo menor que 1e-3 para n >= 1). */
export function lnFactorial(n: number): number {
  if (n < 2) return 0;
  return n * Math.log(n) - n + 0.5 * Math.log(2 * Math.PI * n) + 1 / (12 * n);
}

/** log10 del coste c·f(n) con n = 10^x (log2 en las funciones logarítmicas). */
export function log10Cost(key: GrowthKey, x: number, c: number): number {
  const lc = Math.log10(c);
  const n = 10 ** x;
  switch (key) {
    case 'log':
      return lc + Math.log10(Math.max(1e-12, x * LOG2_10));
    case 'lin':
      return lc + x;
    case 'nlogn':
      return lc + x + Math.log10(Math.max(1e-12, x * LOG2_10));
    case 'quad':
      return lc + 2 * x;
    case 'exp':
      return lc + n * LOG10_2;
    case 'fact':
      return lc + lnFactorial(n) / Math.LN10;
  }
}

export const X_MAX = 18; // las pistas llegan hasta n = 10^18

/**
 * Mayor x = log10 n con c·f(n) <= presupuesto B (en log10 de operaciones). `null` si ni n = 2 cabe; `capped` si
 * se llega al borde del eje.
 */
export function frontier(key: GrowthKey, c: number, B: number): { x: number; capped: boolean } | null {
  const x2 = Math.log10(2);
  if (log10Cost(key, x2, c) > B) return null;
  if (log10Cost(key, X_MAX, c) <= B) return { x: X_MAX, capped: true };
  let lo = x2;
  let hi = X_MAX;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (log10Cost(key, mid, c) <= B) lo = mid;
    else hi = mid;
  }
  return { x: lo, capped: false };
}

/**
 * Primer n (entero >= 2) a partir del cual c1·f1(n) supera a c2·f2(n) para siempre (en el rango explorado, hasta
 * 10^9). Devuelve 2 si ya la supera desde el principio y null si no la supera en n = 10^9.
 */
export function crossover(k1: GrowthKey, c1: number, k2: GrowthKey, c2: number): number | null {
  const above = (n: number) => log10Cost(k1, Math.log10(n), c1) > log10Cost(k2, Math.log10(n), c2);
  if (!above(1e9)) return null;
  // el último n de la rejilla en el que NO supera
  let n = 1e9;
  while (n > 2 && above(n)) n = Math.floor(n / 1.05);
  if (above(2) && n <= 2) return 2;
  let lo = n; // no supera
  let hi = Math.ceil(n * 1.05); // supera
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (above(mid)) hi = mid;
    else lo = mid;
  }
  return hi;
}

/* ------------------------------------------------------------------ */
/* Testigos de la definición de O grande                                */
/* ------------------------------------------------------------------ */

export interface WitnessPreset {
  id: string;
  fTex: string;
  gTex: string;
  f: (n: number) => number;
  g: (n: number) => number;
  /** ln(f/g) en función de ln n (para explorar n astronómicos sin desbordar) */
  lnRatio: (lnN: number) => number;
  /** ¿es f = O(g)? */
  truth: boolean;
  nmax: number;
  /** explicación del veredicto */
  why: string;
}

const LN2 = Math.LN2;
export const WITNESS: WitnessPreset[] = [
  {
    id: 'poly',
    fTex: String.raw`3n^2 + 10n`,
    gTex: String.raw`n^2`,
    f: (n) => 3 * n * n + 10 * n,
    g: (n) => n * n,
    lnRatio: (l) => Math.log(3 + 10 / Math.exp(l)),
    truth: true,
    nmax: 40,
    why: String.raw`El cociente es $3 + 10/n$, decreciente y con límite $3$: vale $c = 13$ con $n_0 = 1$, y cualquier $c > 3$ con un $n_0$ suficientemente grande.`,
  },
  {
    id: 'nlogn-n2',
    fTex: String.raw`n\log_2 n`,
    gTex: String.raw`n^2`,
    f: (n) => n * Math.log2(n),
    g: (n) => n * n,
    lnRatio: (l) => Math.log(Math.max(1e-300, l / LN2)) - l,
    truth: true,
    nmax: 40,
    why: String.raw`El cociente es $\log_2 n / n$, que tiende a $0$ y nunca supera $0.53$ (el máximo, $0.528$, está en $n = 3$): bastan $c = 1$ y $n_0 = 1$. Es $O$ pero no $\Theta$.`,
  },
  {
    id: 'n2-nlogn',
    fTex: String.raw`n^2`,
    gTex: String.raw`n\log_2 n`,
    f: (n) => n * n,
    g: (n) => n * Math.log2(n),
    lnRatio: (l) => l - Math.log(Math.max(1e-300, l / LN2)),
    truth: false,
    nmax: 40,
    why: String.raw`El cociente $n/\log_2 n$ tiende a $\infty$: para cualquier $c$ hay un $n$ a partir del cual $n^2 > c\, n\log_2 n$. Ninguna pareja $(c, n_0)$ sirve.`,
  },
  {
    id: 'n2-2n',
    fTex: String.raw`n^2`,
    gTex: String.raw`2^n`,
    f: (n) => n * n,
    g: (n) => 2 ** n,
    lnRatio: (l) => 2 * l - Math.exp(l) * LN2,
    truth: true,
    nmax: 14,
    why: String.raw`Con $c = 1$ sirve $n_0 = 4$: $n^2 \le 2^n$ para $n \ge 4$ (en $n = 3$ se tiene $9 > 8$). Por inducción desde $n = 4$: si $n^2 \le 2^n$, entonces $(n+1)^2 \le 2n^2 \le 2^{n+1}$, porque $(n+1)^2 \le 2n^2$ para $n \ge 3$.`,
  },
  {
    id: 'shift',
    fTex: String.raw`2^{n+1}`,
    gTex: String.raw`2^n`,
    f: (n) => 2 ** (n + 1),
    g: (n) => 2 ** n,
    lnRatio: () => LN2,
    truth: true,
    nmax: 10,
    why: String.raw`El cociente es exactamente $2$ para todo $n$: bastan $c = 2$ y $n_0 = 1$. Un factor constante delante se absorbe; sumar una constante al exponente equivale a multiplicar por una constante.`,
  },
  {
    id: 'double',
    fTex: String.raw`2^{2n}`,
    gTex: String.raw`2^n`,
    f: (n) => 2 ** (2 * n),
    g: (n) => 2 ** n,
    lnRatio: (l) => Math.exp(l) * LN2,
    truth: false,
    nmax: 10,
    why: String.raw`El cociente es $2^n$, que no está acotado: dado $c$, rompe en cuanto $n > \log_2 c$. Multiplicar el exponente por una constante cambia de clase de crecimiento.`,
  },
  {
    id: 'slow',
    fTex: String.raw`n\log_2 n`,
    gTex: String.raw`100\,n`,
    f: (n) => n * Math.log2(n),
    g: (n) => 100 * n,
    lnRatio: (l) => Math.log(Math.max(1e-300, l / LN2 / 100)),
    truth: false,
    nmax: 300,
    why: String.raw`El cociente es $\log_2 n / 100$: tiende a $\infty$, pero tan despacio que supera $c$ solo cuando $n > 2^{100c}$. Con $c = 1$ ese $n$ tiene 31 cifras y ninguna máquina real lo alcanzará, y aun así $n\log n \notin O(n)$.`,
  },
  {
    id: 'lin-quad',
    fTex: String.raw`100\,n`,
    gTex: String.raw`n^2`,
    f: (n) => 100 * n,
    g: (n) => n * n,
    lnRatio: (l) => Math.log(100) - l,
    truth: true,
    nmax: 200,
    why: String.raw`El cociente es $100/n$: con $c = 1$ hace falta $n_0 = 100$; con $c = 10$, $n_0 = 10$. Constante y umbral se compran el uno al otro.`,
  },
];

export interface Violation {
  /** n del primer fallo si es un entero pequeño; null si es astronómico */
  n: number | null;
  lnN: number;
}

/**
 * Busca el primer n >= n0 con f(n) > c·g(n): enteros hasta 4000 y luego una rejilla geométrica en ln n hasta 1e6
 * (es decir, n hasta e^{10^6}). Devuelve null si no hay fallo en el rango.
 */
export function firstViolation(p: WitnessPreset, c: number, n0: number): Violation | null {
  const lc = Math.log(c);
  for (let n = Math.max(1, n0); n <= 4000; n++) {
    const r = p.lnRatio(Math.log(n));
    if (r > lc + 1e-12) return { n, lnN: Math.log(n) };
  }
  let l = Math.log(4000);
  while (l < 1e6) {
    l *= 1.003;
    const r = p.lnRatio(l);
    if (r > lc + 1e-12) return { n: null, lnN: l };
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Ajuste log-log                                                       */
/* ------------------------------------------------------------------ */

export interface LogLogFit {
  /** exponente: pendiente de log t frente a log n */
  b: number;
  /** error estándar de la pendiente (NaN con menos de 3 puntos) */
  se: number;
  /** log10 del coeficiente: t ≈ 10^a n^b */
  a: number;
  r2: number;
  m: number;
}

/** Regresión por mínimos cuadrados de log t sobre log n. */
export function fitLogLog(pts: { n: number; t: number }[]): LogLogFit | null {
  const q = pts.filter((p) => p.n > 0 && p.t > 0);
  const m = q.length;
  if (m < 2) return null;
  const xs = q.map((p) => Math.log10(p.n));
  const ys = q.map((p) => Math.log10(p.t));
  const mx = xs.reduce((s, v) => s + v, 0) / m;
  const my = ys.reduce((s, v) => s + v, 0) / m;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (let i = 0; i < m; i++) {
    sxx += (xs[i] - mx) ** 2;
    sxy += (xs[i] - mx) * (ys[i] - my);
    syy += (ys[i] - my) ** 2;
  }
  const b = sxy / sxx;
  const a = my - b * mx;
  let rss = 0;
  for (let i = 0; i < m; i++) rss += (ys[i] - a - b * xs[i]) ** 2;
  const se = m > 2 ? Math.sqrt(rss / (m - 2) / sxx) : NaN;
  return { b, se, a, r2: syy > 0 ? 1 - rss / syy : 1, m };
}

/** sup_{n>=n0} f/g explorado: la menor c que sirve con ese n0 (Infinity si el cociente no está acotado). */
export function minimalC(p: WitnessPreset, n0: number): number {
  if (!p.truth) return Infinity;
  let best = -Infinity;
  for (let n = Math.max(1, n0); n <= 4000; n++) best = Math.max(best, p.lnRatio(Math.log(n)));
  let l = Math.log(4000);
  while (l < 1e5) {
    l *= 1.01;
    best = Math.max(best, p.lnRatio(l));
  }
  return Math.exp(best);
}
