// Utilidades de m09-l23: leyes del speedup, coste de las filas de Mandelbrot, simulador de planificación
// estilo OpenMP y los datos de la ejecución de referencia de los laboratorios.

/* ------------------------------------------------------------------ */
/* Leyes del speedup                                                   */
/* ------------------------------------------------------------------ */

/** Amdahl: fracción secuencial f del tiempo con un procesador, p procesadores. */
export const amdahl = (f: number, p: number) => 1 / (f + (1 - f) / p);

/** Gustafson: fracción secuencial s del tiempo de la ejecución paralela, p procesadores. */
export const gustafson = (s: number, p: number) => p - s * (p - 1);

/** Métrica de Karp-Flatt: fracción secuencial que explicaría el speedup S medido con p procesadores. */
export const karpFlatt = (S: number, p: number) => (1 / S - 1 / p) / (1 - 1 / p);

/**
 * Ajusta la f de Amdahl a puntos (p, S) por mínimos cuadrados en log S (los errores de tiempo son relativos).
 * La función objetivo es unimodal en f en todos los casos que usamos; búsqueda de la sección áurea en [0, 1].
 */
export function fitAmdahl(points: [number, number][]): number {
  const pts = points.filter(([p, S]) => p > 1 && S > 0);
  if (!pts.length) return 0;
  const J = (f: number) => pts.reduce((acc, [p, S]) => acc + (Math.log(S) - Math.log(amdahl(f, p))) ** 2, 0);
  let a = 0;
  let b = 1;
  const g = (Math.sqrt(5) - 1) / 2;
  let c = b - g * (b - a);
  let d = a + g * (b - a);
  for (let k = 0; k < 80; k++) {
    if (J(c) < J(d)) b = d;
    else a = c;
    c = b - g * (b - a);
    d = a + g * (b - a);
  }
  return (a + b) / 2;
}

/**
 * Núcleos heterogéneos: nF rápidos de velocidad 1 y nS lentos de velocidad r. Con p hilos se usan primero los
 * rápidos. La parte secuencial corre en un núcleo rápido.
 *  - dinámico: la parte paralela se reparte en proporción a la velocidad, tiempo (1 − f) / C(p),
 *    con C(p) = min(p, nF) + r · max(0, p − nF);
 *  - estático: cada hilo recibe (1 − f) / p y manda el más lento, tiempo (1 − f) / (p · v_min).
 */
export function capacity(p: number, r: number, nF = 8) {
  return Math.min(p, nF) + r * Math.max(0, p - nF);
}
export function heteroSpeedup(f: number, p: number, r: number, mode: 'dynamic' | 'static', nF = 8) {
  if (mode === 'dynamic') return 1 / (f + (1 - f) / capacity(p, r, nF));
  const vmin = p > nF ? r : 1;
  return 1 / (f + (1 - f) / (p * vmin));
}

/* ------------------------------------------------------------------ */
/* Mandelbrot: coste de cada fila                                      */
/* ------------------------------------------------------------------ */

/** Iteraciones de cada fila de la misma región que el laboratorio de OpenMP: [−2.1, 0.7] × [−1.25, 1.25]. */
export function mandelRowCosts(rows: number, cols: number, maxit: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < rows; i++) {
    const ci = -1.25 + (2.5 * i) / rows;
    let tot = 0;
    for (let j = 0; j < cols; j++) {
      const cr = -2.1 + (2.8 * j) / cols;
      let zr = 0;
      let zi = 0;
      let k = 0;
      while (k < maxit && zr * zr + zi * zi < 4) {
        const t = zr * zr - zi * zi + cr;
        zi = 2 * zr * zi + ci;
        zr = t;
        k++;
      }
      tot += k;
    }
    out.push(tot);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Planificación estilo OpenMP sobre trabajadores de velocidad distinta */
/* ------------------------------------------------------------------ */

export type Sched = 'static' | 'staticChunk' | 'dynamic' | 'guided';

export interface Segment {
  worker: number;
  start: number;
  end: number;
  first: number; // primera fila del bloque
  last: number; // última fila (incluida)
  overhead: number; // parte del segmento que es coste de reparto
}

export interface SimResult {
  segments: Segment[];
  makespan: number;
  busy: number[];
  chunks: number;
}

/** Bloques [first, last] en el orden en que OpenMP los reparte. */
function chunksOf(n: number, p: number, kind: Sched, c: number): [number, number][] {
  const out: [number, number][] = [];
  if (kind === 'guided') {
    let i = 0;
    while (i < n) {
      const size = Math.max(c, Math.ceil((n - i) / p));
      const e = Math.min(n, i + size);
      out.push([i, e - 1]);
      i = e;
    }
    return out;
  }
  for (let i = 0; i < n; i += c) out.push([i, Math.min(n, i + c) - 1]);
  return out;
}

/**
 * Simula el reparto de las filas (coste costs[i], en unidades de trabajo) entre trabajadores de velocidades speeds.
 *  - static: bloques contiguos casi iguales, el hilo t recibe el t-ésimo (los primeros n mod p, una fila más);
 *  - staticChunk: bloques de c filas repartidos por turnos (bloque k al hilo k mod p);
 *  - dynamic: bloques de c filas; cada uno va al primer hilo que queda libre (empate: el de menor índice);
 *  - guided: como dynamic, con bloques de tamaño max(c, ⌈restantes / p⌉).
 * En dynamic y guided cada bloque paga además `overhead` unidades de tiempo por pedirlo a la cola compartida.
 */
export function simulate(costs: number[], speeds: number[], kind: Sched, c: number, overhead: number): SimResult {
  const n = costs.length;
  const p = speeds.length;
  const pref = [0];
  for (const x of costs) pref.push(pref[pref.length - 1] + x);
  const work = (a: number, b: number) => pref[b + 1] - pref[a];
  const free = new Array(p).fill(0);
  const busy = new Array(p).fill(0);
  const segments: Segment[] = [];
  const push = (w: number, a: number, b: number, oh: number) => {
    const dur = work(a, b) / speeds[w] + oh;
    segments.push({ worker: w, start: free[w], end: free[w] + dur, first: a, last: b, overhead: oh });
    free[w] += dur;
    busy[w] += dur;
  };
  let chunks = 0;
  if (kind === 'static') {
    const q = Math.floor(n / p);
    const rem = n % p;
    let i = 0;
    for (let t = 0; t < p; t++) {
      const size = q + (t < rem ? 1 : 0);
      if (size > 0) {
        push(t, i, i + size - 1, 0);
        chunks++;
      }
      i += size;
    }
  } else if (kind === 'staticChunk') {
    chunksOf(n, p, 'staticChunk', c).forEach(([a, b], k) => {
      push(k % p, a, b, 0);
      chunks++;
    });
  } else {
    for (const [a, b] of chunksOf(n, p, kind, c)) {
      let w = 0;
      for (let t = 1; t < p; t++) if (free[t] < free[w] - 1e-12) w = t;
      push(w, a, b, overhead);
      chunks++;
    }
  }
  return { segments, makespan: Math.max(...free), busy, chunks };
}

/* ------------------------------------------------------------------ */
/* Ejecución de referencia de los laboratorios                         */
/* ------------------------------------------------------------------ */

/**
 * Cifras de la ejecución de referencia (i9-14900HX: 8 P-cores con dos hilos cada uno y 16 E-cores, Windows 11,
 * con el equipo compartido con otros procesos). Cada campo indica la celda de la lección que lo imprime.
 */
export const REF = {
  // celda «Escalado fuerte y débil de Monte Carlo con hilos»: speedup con trozos de 2^16
  mc: [
    [1, 1.0],
    [2, 2.07],
    [4, 3.4],
    [8, 3.94],
    [12, 4.34],
    [16, 3.95],
    [24, 3.54],
    [32, 3.54],
  ] as [number, number][],
  // celda «Stencil de Jacobi: hilos de Python frente a Numba»: columna de hilos de Python + NumPy
  stencil: [
    [1, 1.0],
    [2, 1.85],
    [4, 2.8],
    [8, 3.01],
    [12, 2.78],
    [16, 2.8],
    [24, 2.35],
    [32, 2.14],
  ] as [number, number][],
  // celda «Mandelbrot: static, dynamic y guided»: dynamic con bloques de 1 fila
  mandel: [
    [1, 1.0],
    [4, 3.43],
    [8, 9.83],
    [16, 15.97],
    [24, 21.78],
    [32, 23.38],
  ] as [number, number][],
  // celda «Topología: la velocidad de cada núcleo»: velocidad media del grupo lento (E-cores)
  eSpeed: { simd: 0.43, scalar: 0.69 },
  // celda «False sharing»: tiempo con los contadores juntos / con 64 B de separación (mediana de 5 ejecuciones),
  // con incremento normal (volatile) y con incremento atómico
  falseSharing: {
    normal: [
      [2, 1.1],
      [4, 1.3],
      [8, 1.3],
      [16, 1.8],
    ] as [number, number][],
    atomic: [
      [2, 3.3],
      [4, 7.1],
      [8, 9.4],
      [16, 11.7],
    ] as [number, number][],
  },
};
