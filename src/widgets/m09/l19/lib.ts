// Utilidades de m09-l19: simulador de caché LRU asociativa por conjuntos, trazas de matmul y datos de referencia.

/* ------------------------------------------------------------------ */
/* Caché LRU asociativa por conjuntos                                  */
/* ------------------------------------------------------------------ */

/**
 * Caché de `lines` líneas con `ways` vías: `lines / ways` conjuntos; la línea de memoria L va al conjunto L mod S.
 * Cada conjunto es un Map en orden de uso (la primera clave es la menos reciente): borrar y volver a insertar la
 * mueve al final, así que el reemplazo LRU es expulsar la primera clave.
 */
export class LRUCache {
  readonly nsets: number;
  readonly ways: number;
  sets: Map<number, true>[];
  misses = 0;
  accesses = 0;
  constructor(lines: number, ways: number) {
    this.ways = Math.min(ways, lines);
    this.nsets = Math.max(1, Math.floor(lines / this.ways));
    this.sets = Array.from({ length: this.nsets }, () => new Map<number, true>());
  }
  /** Accede a la línea `line`. Devuelve si acierta y qué línea expulsa (o null). */
  access(line: number): { hit: boolean; evicted: number | null } {
    const s = this.sets[line % this.nsets];
    this.accesses++;
    if (s.has(line)) {
      s.delete(line);
      s.set(line, true);
      return { hit: true, evicted: null };
    }
    this.misses++;
    let evicted: number | null = null;
    if (s.size >= this.ways) {
      evicted = s.keys().next().value as number;
      s.delete(evicted);
    }
    s.set(line, true);
    return { hit: false, evicted };
  }
  /** Contenido por conjunto, de la menos reciente a la más reciente. */
  snapshot(): number[][] {
    return this.sets.map((s) => [...s.keys()]);
  }
  has(line: number): boolean {
    return this.sets[line % this.nsets].has(line);
  }
}

/* ------------------------------------------------------------------ */
/* Simulador 8 x 8 con clasificación de fallos (las tres C)            */
/* ------------------------------------------------------------------ */

export type MissKind = 'hit' | 'compulsory' | 'capacity' | 'conflict';

export interface CacheEvent {
  cell: number;
  line: number;
  kind: MissKind;
  evicted: number | null;
  sets: number[][];
}

/** Matriz 8 x 8 en orden por filas, 4 elementos por línea: la celda (r, c) está en la línea 2r + ⌊c/4⌋. */
export const N8 = 8;
export const LINE8 = 4;
export const lineOfCell = (cell: number) => Math.floor(cell / LINE8);

/**
 * Simula la secuencia de celdas y clasifica cada fallo: obligatorio (primera vez que se toca la línea), de capacidad
 * (también fallaría una caché totalmente asociativa LRU del mismo tamaño) o de conflicto (el resto).
 */
export function simulate8(seq: number[], lines: number, ways: number): CacheEvent[] {
  const cache = new LRUCache(lines, ways);
  const full = new LRUCache(lines, lines);
  const seen = new Set<number>();
  return seq.map((cell) => {
    const line = lineOfCell(cell);
    const r = cache.access(line);
    const rf = full.access(line);
    let kind: MissKind = 'hit';
    if (!r.hit) kind = !seen.has(line) ? 'compulsory' : !rf.hit ? 'capacity' : 'conflict';
    seen.add(line);
    return { cell, line, kind, evicted: r.evicted, sets: cache.snapshot() };
  });
}

export type Order8 = 'rows' | 'cols' | 'tiles';

export function order8(kind: Order8): number[] {
  const out: number[] = [];
  if (kind === 'rows') for (let r = 0; r < N8; r++) for (let c = 0; c < N8; c++) out.push(r * N8 + c);
  else if (kind === 'cols') for (let c = 0; c < N8; c++) for (let r = 0; r < N8; r++) out.push(r * N8 + c);
  else
    for (let R = 0; R < N8; R += 4)
      for (let C = 0; C < N8; C += 4) for (let c = C; c < C + 4; c++) for (let r = R; r < R + 4; r++) out.push(r * N8 + c);
  return out;
}

/** Nombre corto de la línea L de la matriz 8 x 8: «f3 c0-3» es la fila 3, columnas 0 a 3. */
export const lineName8 = (line: number) => `f${Math.floor(line / 2)} ${line % 2 === 0 ? 'c0-3' : 'c4-7'}`;

/* ------------------------------------------------------------------ */
/* Matmul de n x n float64 por bloques                                 */
/* ------------------------------------------------------------------ */

export type MMVariant = 'ijk' | 'ikj' | 'blocked';

/**
 * Las tres matrices van seguidas en memoria, en orden por filas, con líneas de 64 B = 8 float64 (como en la celda
 * de Python de la lección): la entrada (i, j) de la matriz m (0 = A, 1 = B, 2 = C) está en la línea
 * m·n²/8 + i·n/8 + ⌊j/8⌋.
 */
export function mmLine(n: number, m: number, i: number, j: number) {
  return (m * n * n) / 8 + (i * n) / 8 + Math.floor(j / 8);
}

/** Recorre la traza llamando a `step` al final de cada macropaso con su descripción. */
export function mmTrace(
  n: number,
  variant: MMVariant,
  b: number,
  access: (line: number) => void,
  step: (info: { i: number; j: number; k: number; bi?: number; bj?: number; bk?: number }) => void,
) {
  const A = (i: number, k: number) => access(mmLine(n, 0, i, k));
  const B = (k: number, j: number) => access(mmLine(n, 1, k, j));
  const C = (i: number, j: number) => access(mmLine(n, 2, i, j));
  if (variant === 'ijk') {
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        for (let k = 0; k < n; k++) {
          A(i, k);
          B(k, j);
        }
        C(i, j);
        step({ i, j, k: -1 });
      }
  } else if (variant === 'ikj') {
    for (let i = 0; i < n; i++)
      for (let k = 0; k < n; k++) {
        A(i, k);
        for (let j = 0; j < n; j++) {
          B(k, j);
          C(i, j);
        }
        step({ i, j: -1, k });
      }
  } else {
    for (let ii = 0; ii < n; ii += b)
      for (let jj = 0; jj < n; jj += b)
        for (let kk = 0; kk < n; kk += b) {
          for (let i = ii; i < Math.min(ii + b, n); i++)
            for (let k = kk; k < Math.min(kk + b, n); k++) {
              A(i, k);
              for (let j = jj; j < Math.min(jj + b, n); j++) {
                B(k, j);
                C(i, j);
              }
            }
          step({ i: ii, j: jj, k: kk, bi: ii, bj: jj, bk: kk });
        }
  }
}

/** Fallos totales de una variante (sin guardar instantáneas). */
export function mmMisses(n: number, variant: MMVariant, b: number, lines: number, ways: number) {
  const c = new LRUCache(lines, ways);
  mmTrace(n, variant, b, (l) => c.access(l), () => {});
  return c.misses;
}

export interface MMFrame {
  misses: number;
  resident: Uint8Array;
  info: { i: number; j: number; k: number; bi?: number; bj?: number; bk?: number };
}

/** Instantánea al final de cada macropaso: fallos acumulados y líneas residentes. */
export function mmFrames(n: number, variant: MMVariant, b: number, lines: number, ways: number): MMFrame[] {
  const c = new LRUCache(lines, ways);
  const total = (3 * n * n) / 8;
  const frames: MMFrame[] = [];
  mmTrace(
    n,
    variant,
    b,
    (l) => c.access(l),
    (info) => {
      const resident = new Uint8Array(total);
      for (const s of c.sets) for (const l of s.keys()) resident[l] = 1;
      frames.push({ misses: c.misses, resident, info });
    },
  );
  return frames;
}

/* ------------------------------------------------------------------ */
/* Datos de la ejecución de referencia del laboratorio                 */
/* ------------------------------------------------------------------ */

/**
 * Cifras copiadas de la salida de las celdas locales de la lección en su ejecución de referencia (i9-14900HX y
 * RTX 4060 Laptop, en un equipo compartido con otros procesos). Si ejecutas el laboratorio, tus cifras serán otras.
 */
export const REF = {
  // celda «Topología y latencias con pointer chasing»: mediana de 7 (ns) con ciclos de 32 KiB, 512 KiB, 4 MiB y 256 MiB
  latency: { L1: 2.05, L2: 3.7, L3: 18.6, DRAM: 136.06 },
  cpu: {
    // celda «Pico práctico, kernels medidos y roofline»
    B: 64, // GB/s, triad con 32 B por elemento (con la lectura previa de la línea escrita)
    peak: { float64: 164, float32: 322 } as Record<string, number>, // GFLOP/s, np.matmul n = 4096
    // [nombre, intensidad (flops/B, tráfico real), GFLOP/s medidos], float64
    kernels: [
      ['dot', 0.125, 7.4],
      ['matvec', 0.25, 12.9],
      ['stencil', 0.25, 13.0],
      ['n=32', 2, 8.0],
      ['n=64', 4, 11.9],
      ['n=128', 8, 12.4],
      ['n=256', 16, 62.3],
      ['n=512', 32, 115.2],
      ['n=1024', 64, 83.5],
      ['n=2048', 128, 128.2],
      ['n=4096', 256, 162.0],
    ] as [string, number, number][],
  },
  gpu: {
    // celda «El roofline de la GPU (si hay CUDA)»
    B: 204, // GB/s, triad float32 (12 B por elemento: no se cuenta lectura previa de la línea escrita)
    peak: { float64: 200, float32: 6097, float16: 28478 } as Record<string, number>,
  },
};

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/** Duración humana a partir de segundos: s, min, h, días, años. */
export function humanTime(sec: number): string {
  const f = (v: number) => (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2));
  if (sec < 60) return `${f(sec)} s`;
  if (sec < 3600) return `${f(sec / 60)} min`;
  if (sec < 86400) return `${f(sec / 3600)} h`;
  if (sec < 86400 * 365) return `${f(sec / 86400)} días`;
  return `${f(sec / (86400 * 365))} años`;
}
