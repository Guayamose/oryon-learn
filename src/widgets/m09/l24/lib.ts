/*
  Modelos compartidos por los interactivos de m09-l24 (GPU I: arquitectura y modelo CUDA).
  Cada función reproduce un modelo que el texto de la lección describe y que una celda de Python
  implementa igual; nada de lo que dibujan los widgets sale de números elegidos a mano.
*/

// ---------------------------------------------------------------------------------------------
// Límites de la capacidad de cómputo 8.9 (CUDA C++ Programming Guide, tablas de capacidades
// de cómputo; comprobados en la RTX 4060 Laptop con cudaGetDeviceProperties y con
// cuOccupancyMaxActiveBlocksPerMultiprocessor en el laboratorio).
// ---------------------------------------------------------------------------------------------
export const CC89 = {
  warpSize: 32,
  maxThreadsPerBlock: 1024,
  maxWarpsPerSM: 48,
  maxBlocksPerSM: 24,
  regsPerSM: 65536,
  regAllocUnit: 256, // registros por warp, en múltiplos de 256
  partitions: 4, // particiones (bloques de proceso) por SM, cada una con su banco de 64 KB
  maxRegsPerThread: 255,
  smemPerSM: 100 * 1024,
  smemPerBlockMax: 99 * 1024,
  smemReservedPerBlock: 1024,
  smemAllocUnit: 128,
};

export interface Occupancy {
  warpsPerBlock: number;
  byWarps: number;
  byBlocks: number;
  byRegs: number;
  bySmem: number;
  blocks: number;
  warps: number;
  occupancy: number;
  limiter: 'warps' | 'bloques' | 'registros' | 'memoria compartida';
  valid: boolean;
}

const ceilTo = (x: number, u: number) => Math.ceil(x / u) * u;

/** Bloques residentes por SM y ocupación para CC 8.9, como la calculadora de ocupación de NVIDIA. */
export function occupancy(threads: number, regsPerThread: number, smemPerBlock: number): Occupancy {
  const c = CC89;
  const wpb = Math.ceil(threads / c.warpSize);
  const valid = threads >= 1 && threads <= c.maxThreadsPerBlock && regsPerThread <= c.maxRegsPerThread && smemPerBlock <= c.smemPerBlockMax;
  const byWarps = Math.floor(c.maxWarpsPerSM / wpb);
  const byBlocks = c.maxBlocksPerSM;
  const regsPerWarp = ceilTo(Math.max(1, regsPerThread) * c.warpSize, c.regAllocUnit);
  // el banco de registros está repartido entre las 4 particiones del SM (16384 cada una) y un warp vive en una:
  // los warps que caben por registros son 4·⌊16384 / registros por warp⌋
  const byRegs = Math.floor((c.partitions * Math.floor(c.regsPerSM / c.partitions / regsPerWarp)) / wpb);
  const smemBlock = ceilTo(smemPerBlock + c.smemReservedPerBlock, c.smemAllocUnit);
  const bySmem = Math.floor(c.smemPerSM / smemBlock);
  const blocks = valid ? Math.min(byWarps, byBlocks, byRegs, bySmem) : 0;
  const lims: [Occupancy['limiter'], number][] = [
    ['warps', byWarps],
    ['bloques', byBlocks],
    ['registros', byRegs],
    ['memoria compartida', bySmem],
  ];
  let limiter: Occupancy['limiter'] = 'warps';
  for (const [k, v] of lims) if (v === blocks) { limiter = k; break; }
  const warps = blocks * wpb;
  return { warpsPerBlock: wpb, byWarps, byBlocks, byRegs, bySmem, blocks, warps, occupancy: warps / c.maxWarpsPerSM, limiter, valid };
}

// ---------------------------------------------------------------------------------------------
// Coalescencia: sectores de 32 bytes que pide un warp.
// ---------------------------------------------------------------------------------------------
export interface WarpAccess {
  addrs: (number | null)[]; // dirección en bytes de cada carril (null si el carril está inactivo)
  sectors: number[]; // sectores distintos (índice = dirección / 32), ordenados
  lines: number[]; // líneas de 128 B distintas
  usefulBytes: number;
  efficiency: number; // bytes útiles / bytes traídos
}

/** Accesos de un warp a x[offset + lane * stride] con elementos de `elem` bytes. */
export function warpAccess(stride: number, offset: number, elem = 4, active = 32): WarpAccess {
  const addrs: (number | null)[] = [];
  const sec = new Set<number>();
  const lin = new Set<number>();
  for (let t = 0; t < 32; t++) {
    if (t >= active) { addrs.push(null); continue; }
    const a = (offset + t * stride) * elem;
    addrs.push(a);
    for (let b = a; b < a + elem; b += 32 - (b % 32)) sec.add(Math.floor(b / 32));
    lin.add(Math.floor(a / 128));
  }
  const sectors = [...sec].sort((x, y) => x - y);
  const lines = [...lin].sort((x, y) => x - y);
  const usefulBytes = active * elem;
  return { addrs, sectors, lines, usefulBytes, efficiency: sectors.length ? usefulBytes / (32 * sectors.length) : 0 };
}

// ---------------------------------------------------------------------------------------------
// Planificador de warps: un modelo de una partición de SM.
// Cada warp repite: una carga (1 ciclo de emisión) cuyo resultado llega L ciclos después y,
// cuando llega, c instrucciones aritméticas que dependen de ella (1 ciclo de emisión cada una).
// Cada ciclo el planificador emite como mucho una instrucción de un warp listo. Dos políticas:
//   'gto' (codiciosa, greedy-then-oldest): sigue con el warp del ciclo anterior mientras esté listo;
//         si no, el listo que lleva más tiempo sin emitir.
//   'lrr' (rotatoria, loose round-robin): siempre el listo que lleva más tiempo sin emitir.
// ---------------------------------------------------------------------------------------------
export type Slot = 'alu' | 'load' | 'wait' | 'ready' | 'idle';
export type SchedPolicy = 'gto' | 'lrr';

export interface SchedSim {
  grid: Slot[][]; // grid[w][t]
  issued: ('alu' | 'load' | null)[]; // qué emite el planificador en cada ciclo
  aluUtil: number; // fracción de ciclos con instrucción aritmética (régimen estacionario)
}

export function simulateScheduler(W: number, L: number, c: number, cycles: number, warm = 0, policy: SchedPolicy = 'gto'): SchedSim {
  const total = cycles + warm;
  // estado: pending = instrucciones aritméticas que le quedan; readyAt = ciclo en que llega la carga
  const pending = new Array(W).fill(0);
  const readyAt = new Array(W).fill(0);
  const lastIssue = new Array(W).fill(-1);
  const grid: Slot[][] = Array.from({ length: W }, () => []);
  const issued: ('alu' | 'load' | null)[] = [];
  let alu = 0;
  let prev = -1;
  for (let t = 0; t < total; t++) {
    // warps listos: los que no esperan una carga
    let pick = -1;
    if (policy === 'gto' && prev >= 0 && readyAt[prev] <= t) pick = prev;
    else {
      for (let w = 0; w < W; w++) {
        if (readyAt[w] > t) continue;
        if (pick < 0 || lastIssue[w] < lastIssue[pick]) pick = w;
      }
    }
    prev = pick;
    const rec = t >= warm;
    for (let w = 0; w < W; w++) {
      let s: Slot;
      if (readyAt[w] > t) s = 'wait';
      else if (w === pick) s = pending[w] > 0 ? 'alu' : 'load';
      else s = 'ready';
      if (rec) grid[w].push(s);
    }
    if (pick >= 0) {
      lastIssue[pick] = t;
      if (pending[pick] > 0) {
        pending[pick] -= 1;
        if (rec) { alu += 1; issued.push('alu'); }
      } else {
        readyAt[pick] = t + 1 + L;
        pending[pick] = c;
        if (rec) issued.push('load');
      }
    } else if (rec) issued.push(null);
  }
  return { grid, issued, aluUtil: alu / cycles };
}

/** Cota de régimen estacionario (válida para cualquier política; la codiciosa la alcanza):
 *  cada warp aporta como mucho c ciclos de ALU por periodo de c + 1 + L. */
export function schedulerBound(W: number, L: number, c: number) {
  return Math.min(c / (c + 1), (W * c) / (c + 1 + L));
}

// ---------------------------------------------------------------------------------------------
// Canalización de copia y cómputo con streams (modelo de la celda «Simular la canalización»).
// Hay un motor de cómputo y uno o dos motores de copia (con uno, las copias en los dos sentidos
// comparten cola). Cada motor atiende sus operaciones en el orden en que se emitieron, una a una,
// y una operación no empieza hasta que termina la anterior de su stream:
//   inicio = max(fin de la anterior del stream, fin de la anterior del motor).
// Es el modelo con el que Mark Harris (NVIDIA, 2012) explica por qué el orden de emisión importa.
// ---------------------------------------------------------------------------------------------
export type Engine = 'h2d' | 'd2h' | 'k';
export type IssueOrder = 'chunk' | 'phase';
export interface PipeOp { chunk: number; stream: number; kind: Engine; dur: number; start: number; end: number; lane: number }

export function simulatePipeline(chunks: number, streams: number, tH2D: number, tK: number, tD2H: number, copyEngines: 1 | 2, order: IssueOrder = 'chunk'): { ops: PipeOp[]; makespan: number } {
  const ops: PipeOp[] = [];
  const dur = { h2d: tH2D / chunks, k: tK / chunks, d2h: tD2H / chunks };
  const laneOf = (k: Engine) => (k === 'k' ? 1 : copyEngines === 1 ? 0 : k === 'h2d' ? 0 : 2);
  const push = (i: number, kind: Engine) => ops.push({ chunk: i, stream: i % streams, kind, dur: dur[kind], start: 0, end: 0, lane: laneOf(kind) });
  if (order === 'chunk') {
    for (let i = 0; i < chunks; i++) for (const kind of ['h2d', 'k', 'd2h'] as Engine[]) push(i, kind);
  } else {
    for (const kind of ['h2d', 'k', 'd2h'] as Engine[]) for (let i = 0; i < chunks; i++) push(i, kind);
  }
  const streamEnd = new Array(streams).fill(0);
  const laneEnd = [0, 0, 0];
  for (const o of ops) {
    o.start = Math.max(streamEnd[o.stream], laneEnd[o.lane]);
    o.end = o.start + o.dur;
    streamEnd[o.stream] = o.end;
    laneEnd[o.lane] = o.end;
  }
  return { ops, makespan: Math.max(...ops.map((o) => o.end)) };
}

// ---------------------------------------------------------------------------------------------
// Divergencia: coste SIMT de un if-else en un warp.
// ---------------------------------------------------------------------------------------------
/** Ciclos de emisión: las ramas que algún carril toma se ejecutan una tras otra con máscara. */
export function divergenceCost(takeA: boolean[], a: number, b: number, common: number) {
  const nA = takeA.filter(Boolean).length;
  const nB = takeA.length - nA;
  const issued = (nA > 0 ? a : 0) + (nB > 0 ? b : 0) + common;
  const useful = nA * a + nB * b + takeA.length * common;
  return { nA, nB, issued, useful, efficiency: useful / (takeA.length * issued) };
}
