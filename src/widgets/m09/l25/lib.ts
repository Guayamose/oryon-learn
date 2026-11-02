// Utilidades y datos de referencia de los interactivos de m09-l25.
// Todas las cifras medidas salen de la ejecución de referencia de los laboratorios de la lección (celdas runtime=local)
// en la RTX 4060 Laptop del curso; las que no son medidas son modelos explícitos descritos en el texto.

import { rng } from '@/widgets/kit';

export type RoofKernel = { name: string; short: string; group: 'mem' | 'mm' | 'blas' | 'soft'; prec: 'fp64' | 'fp32' | 'tf32' | 'fp16' | 'bf16'; Ig: number | null; Is: number | null; gflops: number; label?: boolean; left?: boolean; wide?: boolean };

// REF-INICIO (generado a partir de la salida de las celdas de la ejecución de referencia)
export const REF = {
  // ancho de banda de memoria global (suma de vectores de 2^26 floats, 12 bytes por elemento), GB/s
  bandwidth: 212.0,
  // microbenchmark de bancos: miles de millones de lecturas de memoria compartida por segundo, según el stride
  banks: [{"stride": 0, "degree": 1, "greads": 915}, {"stride": 1, "degree": 1, "greads": 905}, {"stride": 2, "degree": 2, "greads": 913}, {"stride": 3, "degree": 1, "greads": 778}, {"stride": 4, "degree": 4, "greads": 353}, {"stride": 8, "degree": 8, "greads": 206}, {"stride": 16, "degree": 16, "greads": 118}, {"stride": 32, "degree": 32, "greads": 59}, {"stride": 33, "degree": 1, "greads": 972}, {"stride": 64, "degree": 32, "greads": 53}, {"stride": 65, "degree": 1, "greads": 882}],
  // matmul n = 2048 en float32: kernel ingenuo y por tiles (registros por hilo y bloques por SM que da el driver)
  naiveGflops: 659.0,
  tiled: [{"T": 8, "regs": 40, "blocksPerSM": 24, "gflops": 541}, {"T": 16, "regs": 38, "blocksPerSM": 6, "gflops": 729}, {"T": 32, "regs": 38, "blocksPerSM": 1, "gflops": 695}],
  // cadena sesgo-GELU-dropout-residuo con N = 2^25 float32: tiempos medidos (s) y coste mínimo por kernel (µs)
  fusion: {"d": 4096, "gapUs": 14.3, "measured": {"sep": 0.00555, "fus": 0.00181, "compile": 0.00219}},
  // roofline: techos (GB/s y GFLOP/s de cuBLAS con n = 2048) y kernels (intensidad del modelo de bytes del texto)
  roof: {
    bandwidth: 212.0,
    shared: {"b4": 3600, "b16": 6600},
    peaks: {"fp32": 6658, "tf32": 11652, "fp16": 19531, "bf16": 18790, "fp64": 166},
    kernels: [
      {"name": "suma de vectores", "short": "suma", "group": "mem", "prec": "fp32", "Ig": 0.0833, "Is": null, "gflops": 17.6, "label": true},
      {"name": "mm_ingenuo", "short": "ingenuo", "group": "mm", "prec": "fp32", "Ig": 341.3333, "Is": 0.25, "gflops": 659.0, "label": true, "left": true},
      {"name": "mm_tiles T = 8", "short": "tiles 8", "group": "mm", "prec": "fp32", "Ig": 341.3333, "Is": 0.25, "gflops": 541, "label": false},
      {"name": "mm_tiles T = 16", "short": "tiles 16", "group": "mm", "prec": "fp32", "Ig": 341.3333, "Is": 0.25, "gflops": 729, "label": false},
      {"name": "mm_tiles T = 32", "short": "tiles 32", "group": "mm", "prec": "fp32", "Ig": 341.3333, "Is": 0.25, "gflops": 695, "label": false},
      {"name": "mm_registros 4 × 4", "short": "registros 4×4", "group": "mm", "prec": "fp32", "Ig": 341.3333, "Is": 1, "gflops": 5054, "label": true, "left": true, "wide": true},
      {"name": "mm_registros 8 × 8", "short": "registros 8×8", "group": "mm", "prec": "fp32", "Ig": 341.3333, "Is": 2, "gflops": 4916, "label": true, "wide": true},
      {"name": "cuBLAS float32", "short": "cuBLAS float32", "group": "blas", "prec": "fp32", "Ig": 341.3333, "Is": null, "gflops": 6658, "label": false},
      {"name": "cuBLAS TF32", "short": "cuBLAS TF32", "group": "blas", "prec": "tf32", "Ig": 341.3333, "Is": null, "gflops": 11652, "label": false},
      {"name": "cuBLAS float16", "short": "cuBLAS float16", "group": "blas", "prec": "fp16", "Ig": 682.6667, "Is": null, "gflops": 19531, "label": true},
      {"name": "cuBLAS bfloat16", "short": "cuBLAS bfloat16", "group": "blas", "prec": "bf16", "Ig": 682.6667, "Is": null, "gflops": 18790, "label": false},
      {"name": "cuBLAS float64", "short": "cuBLAS float64", "group": "blas", "prec": "fp64", "Ig": 170.6667, "Is": null, "gflops": 166, "label": true},
      {"name": "softmax en cinco kernels", "short": "softmax ×5", "group": "soft", "prec": "fp32", "Ig": 0.1562, "Is": null, "gflops": 31.9, "label": true},
      {"name": "softmax fusionada a mano", "short": "softmax fusionada", "group": "soft", "prec": "fp32", "Ig": 0.625, "Is": null, "gflops": 118.5, "label": true, "left": true},
    ] as RoofKernel[],
  },
};
// REF-FIN

/* ---------------- memoria compartida ---------------- */

/** Bancos que toca un warp: palabras de 4 bytes, banco = dirección mod 32; grado = máximo de direcciones distintas por banco. */
export function bankAccess(addrs: number[]) {
  const sets: Set<number>[] = Array.from({ length: 32 }, () => new Set<number>());
  for (const a of addrs) sets[((a % 32) + 32) % 32].add(a);
  const perBank = sets.map((s) => s.size);
  return { perBank, degree: Math.max(1, ...perBank), distinct: new Set(addrs).size };
}

/* ---------------- ocupación (reglas de cómputo 8.9, RTX 4060) ---------------- */

export const SM = { maxThreads: 1536, maxBlocks: 24, regs: 65536, smem: 102400, smemReservedPerBlock: 1024, regUnit: 256 };

/** Bloques residentes por SM para el kernel por tiles T × T con los registros por hilo que informa el compilador. */
export function occupancyModel(T: number) {
  const row = REF.tiled.find((r) => r.T === T);
  const regs = row?.regs ?? 32;
  const threads = T * T;
  const warps = Math.ceil(threads / 32);
  const byThreads = Math.floor(SM.maxThreads / threads);
  const regsPerWarp = Math.ceil((regs * 32) / SM.regUnit) * SM.regUnit;
  const byRegs = Math.floor(Math.floor(SM.regs / regsPerWarp) / warps);
  const smem = 8 * T * T;
  const bySmem = Math.floor(SM.smem / (smem + SM.smemReservedPerBlock));
  const blocks = Math.min(SM.maxBlocks, byThreads, byRegs, bySmem);
  const limiter = blocks === SM.maxBlocks ? 'bloques por SM' : blocks === byThreads ? 'hilos por SM' : blocks === byRegs ? 'registros' : 'memoria compartida';
  return { blocks, occupancy: (blocks * threads) / SM.maxThreads, limiter };
}

/* ---------------- reducciones en float32 ---------------- */

/** Suma secuencial en float32: s = fl(s + x_i). */
export function sumSequential(x: Float32Array) {
  const s = new Float32Array(1);
  for (let i = 0; i < x.length; i++) s[0] = s[0] + x[i];
  return s[0];
}

/** Suma en árbol (por parejas, direccionamiento secuencial) en float32; n potencia de dos. */
export function sumTree(x: Float32Array) {
  const a = new Float32Array(x);
  for (let stride = a.length >> 1; stride > 0; stride >>= 1) for (let t = 0; t < stride; t++) a[t] = a[t] + a[t + stride];
  return a[0];
}

/** Cada warp de 32 valores suma en árbol y hace un atomicAdd; el orden de llegada es una permutación con semilla. */
export function sumAtomic(x: Float32Array, seed: number) {
  const nw = Math.max(1, x.length >> 5);
  const parts = new Float32Array(nw);
  for (let w = 0; w < nw; w++) parts[w] = sumTree(x.subarray(w * 32, w * 32 + 32));
  const order = Array.from({ length: nw }, (_, i) => i);
  const r = rng(seed);
  for (let i = nw - 1; i > 0; i--) {
    const j = Math.floor(r.uniform() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const acc = new Float32Array(1);
  for (const w of order) acc[0] = acc[0] + parts[w];
  return acc[0];
}

/** ulp de float32 en x (x > 0 normal). */
export function ulpOf(x: number) {
  return 2 ** (Math.floor(Math.log2(Math.abs(x))) - 23);
}

/* ---------------- fusión ---------------- */

export type FusionKernel = { name: string; read: number; write: number };

/** Bytes que lee y escribe cada kernel de la cadena sesgo → GELU → dropout → residuo, con N elementos y vector de sesgo de d. */
export function fusionPlan(n: number, d: number, s: number, mask: boolean): { sep: FusionKernel[]; fus: FusionKernel[] } {
  return {
    sep: [
      { name: 'x + b', read: s * (n + d), write: s * n },
      { name: 'GELU', read: s * n, write: s * n },
      { name: 'dropout', read: s * n, write: s * n + (mask ? n : 0) },
      { name: '+ residuo', read: 2 * s * n, write: s * n },
    ],
    fus: [{ name: 'fusionado', read: s * (2 * n + d), write: s * n }],
  };
}
