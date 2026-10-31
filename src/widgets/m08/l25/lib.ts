// Utilidades de m08-l25: alquiler de esquís, simulación de políticas de caché y pasos de la caché LRU.
import { rng } from '@/widgets/kit';

export const px = (x: number) => Math.round(x * 100) / 100;

export function num(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  const r = Number(x.toFixed(digits));
  const v = Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r;
  return v.toFixed(digits).replace('-', '−');
}

/** Número armónico H_k = 1 + 1/2 + ... + 1/k. */
export function harmonic(k: number): number {
  let s = 0;
  for (let i = 1; i <= k; i++) s += 1 / i;
  return s;
}

// ---------------------------------------------------------------------------------------------------------------
// Alquiler de esquís (versión discreta): alquilar cuesta 1 por día, comprar cuesta B.
// La estrategia determinista «k» alquila los días 1..k−1 y compra al empezar el día k.
// ---------------------------------------------------------------------------------------------------------------

/** Coste de comprar al empezar el día k si la temporada dura D días. */
export const detCost = (k: number, D: number, B: number) => (D < k ? D : k - 1 + B);
export const optCost = (D: number, B: number) => Math.min(D, B);

/** Ratio aleatorizado óptimo de la versión discreta: 1 / (1 − (1 − 1/B)^B). */
export const randRatio = (B: number) => 1 / (1 - (1 - 1 / B) ** B);
export const detRatio = (B: number) => 2 - 1 / B;
export const E_RATIO = Math.E / (Math.E - 1);

/** Distribución óptima del día de compra: p_i = (c/B)(1 − 1/B)^(B − i), i = 1..B (índice 0 = día 1). */
export function optimalDist(B: number): number[] {
  const c = randRatio(B);
  return Array.from({ length: B }, (_, j) => (c / B) * (1 - 1 / B) ** (B - (j + 1)));
}
export const uniformDist = (B: number) => Array.from({ length: B }, () => 1 / B);

/** Coste esperado de una estrategia aleatorizada (p[j] = probabilidad de comprar el día j + 1). */
export function expectedCost(p: number[], D: number, B: number): number {
  let s = 0;
  p.forEach((pj, j) => (s += pj * detCost(j + 1, D, B)));
  return s;
}

/** Muestra un día de compra de la distribución p con un uniforme u en [0, 1). */
export function sampleDay(p: number[], u: number): number {
  let acc = 0;
  for (let j = 0; j < p.length; j++) {
    acc += p[j];
    if (u < acc) return j + 1;
  }
  return p.length;
}

// ---------------------------------------------------------------------------------------------------------------
// Paginado: trazas y políticas.
// ---------------------------------------------------------------------------------------------------------------

export type TraceKind = 'loop' | 'zipf' | 'scan' | 'uniform' | 'custom';

export function makeTrace(kind: TraceKind, n: number, k: number, seed: number): number[] {
  const R = rng(seed);
  const out: number[] = [];
  if (kind === 'loop') {
    for (let t = 0; t < n; t++) out.push((t % (k + 1)) + 1);
  } else if (kind === 'zipf') {
    const N = 4 * k;
    const w = Array.from({ length: N }, (_, i) => 1 / (i + 1));
    const Z = w.reduce((a, b) => a + b, 0);
    for (let t = 0; t < n; t++) {
      let u = R.uniform() * Z;
      let i = 0;
      while (i < N - 1 && u >= w[i]) u -= w[i++];
      out.push(i + 1);
    }
  } else if (kind === 'scan') {
    // conjunto caliente de k − 1 páginas y, cada 2k accesos, un escaneo de k páginas nuevas que no se repiten
    const hot = Math.max(1, k - 1);
    let fresh = 10;
    while (out.length < n) {
      for (let i = 0; i < 2 * k && out.length < n; i++) out.push(1 + R.int(0, hot - 1));
      for (let i = 0; i < k && out.length < n; i++) out.push(fresh++);
    }
  } else {
    for (let t = 0; t < n; t++) out.push(1 + R.int(0, 2 * k - 1));
  }
  return out;
}

export function parseTrace(s: string): number[] {
  return s
    .split(/[^0-9]+/)
    .filter((x) => x.length > 0)
    .map((x) => Math.min(99, parseInt(x, 10)))
    .slice(0, 160);
}

export type PolicyId = 'LRU' | 'FIFO' | 'LFU' | 'MARK' | 'OPT';

export interface CacheStep {
  page: number;
  hit: boolean;
  evicted: number | null;
  /** contenido por ranura (null = vacía); la ranura de una página no cambia mientras está en caché */
  slots: (number | null)[];
  /** anotación por ranura: antigüedad (LRU), orden de llegada (FIFO), frecuencia (LFU), marca (MARK), próximo uso (OPT) */
  notes: string[];
  /** ranura escrita en este paso (−1 si acierto) */
  wrote: number;
  misses: number;
}

/** Simula una política sobre la traza con caché de k ranuras. Devuelve un paso por petición. */
export function simulate(policy: PolicyId, trace: number[], k: number, seed = 1): CacheStep[] {
  const R = rng(seed);
  const slots: (number | null)[] = Array(k).fill(null);
  const lastUse = new Map<number, number>();
  const arrival = new Map<number, number>();
  const freq = new Map<number, number>();
  const marked = new Set<number>();
  const n = trace.length;
  // próximo uso de cada posición (para Belady)
  const nextUse: number[] = Array(n).fill(Infinity);
  const seen = new Map<number, number>();
  for (let t = n - 1; t >= 0; t--) {
    nextUse[t] = seen.get(trace[t]) ?? Infinity;
    seen.set(trace[t], t);
  }
  const nextOf = new Map<number, number>();
  let misses = 0;
  const steps: CacheStep[] = [];
  for (let t = 0; t < n; t++) {
    const p = trace[t];
    let idx = slots.indexOf(p);
    const hit = idx >= 0;
    let evicted: number | null = null;
    let wrote = -1;
    if (!hit) {
      misses++;
      let free = slots.indexOf(null);
      if (free < 0) {
        const inCache = slots as number[];
        let victim = 0;
        if (policy === 'LRU') {
          victim = argBest(inCache, (q) => -(lastUse.get(q) ?? -1));
        } else if (policy === 'FIFO') {
          victim = argBest(inCache, (q) => -(arrival.get(q) ?? -1));
        } else if (policy === 'LFU') {
          // menor frecuencia; a igualdad, la usada hace más tiempo
          victim = argBest(inCache, (q) => -(freq.get(q) ?? 0) * 1e6 - (lastUse.get(q) ?? -1));
        } else if (policy === 'OPT') {
          victim = argBest(inCache, (q) => nextOf.get(q) ?? Infinity);
        } else {
          let unmarked = inCache.map((q, i) => (marked.has(q) ? -1 : i)).filter((i) => i >= 0);
          if (unmarked.length === 0) {
            marked.clear();
            unmarked = inCache.map((_, i) => i);
          }
          victim = unmarked[Math.floor(R.uniform() * unmarked.length)];
        }
        evicted = slots[victim];
        if (evicted !== null) {
          freq.delete(evicted);
          marked.delete(evicted);
        }
        free = victim;
      }
      slots[free] = p;
      wrote = free;
      idx = free;
      arrival.set(p, t);
      freq.set(p, 0);
    }
    lastUse.set(p, t);
    freq.set(p, (freq.get(p) ?? 0) + 1);
    nextOf.set(p, nextUse[t]);
    if (policy === 'MARK') marked.add(p);
    const notes = slots.map((q) => {
      if (q === null) return '';
      if (policy === 'LRU') return `hace ${t - (lastUse.get(q) ?? t)}`;
      if (policy === 'FIFO') return `llegó ${arrival.get(q)! + 1}`;
      if (policy === 'LFU') return `${freq.get(q)}×`;
      if (policy === 'MARK') return marked.has(q) ? 'marcada' : '';
      const nu = nextOf.get(q) ?? Infinity;
      return Number.isFinite(nu) ? `en ${nu - t}` : 'nunca';
    });
    steps.push({ page: p, hit, evicted, slots: [...slots], notes, wrote, misses });
  }
  return steps;
}

function argBest(arr: number[], score: (q: number) => number): number {
  let best = 0;
  let bs = -Infinity;
  arr.forEach((q, i) => {
    const s = score(q);
    if (s > bs) {
      bs = s;
      best = i;
    }
  });
  return best;
}

/** Índices donde empieza cada fase (tramos maximales con a lo sumo k páginas distintas). */
export function phaseStarts(trace: number[], k: number): number[] {
  const starts: number[] = [];
  let set = new Set<number>();
  trace.forEach((p, t) => {
    if (t === 0) {
      starts.push(0);
      set = new Set([p]);
      return;
    }
    if (!set.has(p) && set.size === k) {
      starts.push(t);
      set = new Set([p]);
    } else set.add(p);
  });
  return starts;
}

// ---------------------------------------------------------------------------------------------------------------
// Caché LRU con tabla hash y lista doblemente enlazada: micro-pasos de cada acceso.
// ---------------------------------------------------------------------------------------------------------------

export type MicroKind = 'lookup-hit' | 'lookup-miss' | 'unlink' | 'link-front' | 'evict-unlink' | 'hash-del' | 'hash-ins' | 'done';

export interface LruFrame {
  op: number; // índice del acceso
  key: string;
  kind: MicroKind;
  /** orden de la lista, de la cabeza (más reciente) a la cola (menos reciente) */
  list: string[];
  /** claves presentes en la tabla hash */
  table: string[];
  /** nodo resaltado */
  focus: string | null;
  /** nodo que sale (si hay desalojo) */
  evicted: string | null;
  /** punteros reescritos en este micro-paso y acumulados en el acceso */
  ptrs: number;
  ptrsOp: number;
  /** consultas a la tabla en este acceso */
  hashOps: number;
  hit: boolean;
  /** elementos que recorrería list.remove en una lista de Python (con el más reciente al final) */
  scan: number;
  text: string;
}

export function lruFrames(keys: string[], k: number): LruFrame[] {
  let list: string[] = [];
  const table = new Set<string>();
  const frames: LruFrame[] = [];
  keys.forEach((key, op) => {
    const hit = list.includes(key);
    // en una lista de Python con el más reciente al final, list.remove(key) recorre desde el más antiguo
    const pyList = [...list].reverse();
    const scan = hit ? pyList.indexOf(key) + 1 : 0;
    let ptrsOp = 0;
    let hashOps = 0;
    const push = (kind: MicroKind, focus: string | null, ptrs: number, text: string, evicted: string | null = null) => {
      ptrsOp += ptrs;
      frames.push({ op, key, kind, list: [...list], table: [...table].sort(), focus, evicted, ptrs, ptrsOp, hashOps, hit, scan, text });
    };
    hashOps++;
    if (hit) {
      push('lookup-hit', key, 0, `Acceso a ${key}: la tabla hash devuelve el puntero a su nodo en O(1). Es un acierto.`);
      const pos = list.indexOf(key);
      if (pos === 0) {
        push('done', key, 0, `${key} ya está en la cabeza: no hay que mover nada.`);
        return;
      }
      list = list.filter((x) => x !== key);
      push('unlink', key, 2, `Se desengancha el nodo ${key}: su anterior apunta a su siguiente y viceversa. 2 punteros, sin recorrer la lista.`);
      list = [key, ...list];
      push('link-front', key, 4, `Se engancha ${key} tras el centinela de cabeza: 4 punteros. Ahora es el más reciente.`);
    } else {
      push('lookup-miss', null, 0, `Acceso a ${key}: la tabla hash no lo tiene. Es un fallo y hay que traerlo.`);
      if (list.length >= k) {
        const victim = list[list.length - 1];
        list = list.slice(0, -1);
        push('evict-unlink', victim, 2, `La caché está llena: el nodo anterior al centinela de cola es ${victim}, el menos reciente. Se desengancha (2 punteros).`, victim);
        hashOps++;
        table.delete(victim);
        push('hash-del', null, 0, `Se borra la clave ${victim} de la tabla hash, en O(1). Por eso cada nodo guarda su clave.`, victim);
      }
      list = [key, ...list];
      push('link-front', key, 4, `Se crea el nodo ${key} y se engancha en la cabeza: 4 punteros.`);
      hashOps++;
      table.add(key);
      push('hash-ins', key, 0, `Se inserta ${key} → nodo en la tabla hash. Acceso terminado con un número fijo de operaciones.`);
    }
  });
  return frames;
}
