// Utilidades compartidas por los interactivos de m08-l07 (hashing): tablas con encadenamiento y direccionamiento abierto,
// funciones hash de juguete (polinómica, con base secreta, SipHash-2-4), cuckoo y familias universales pequeñas.
import { rng } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Mezcla de enteros (hash «ideal» de las simulaciones)                */
/* ------------------------------------------------------------------ */

/** Mezcla de 32 bits tipo murmur: dos enteros a un entero sin signo bien repartido. */
export function mix(a: number, b: number): number {
  let x = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b + 0x7f4a7c15) | 0, 0xc2b2ae35);
  x ^= x >>> 15;
  x = Math.imul(x, 0x2c1b3c6d);
  x ^= x >>> 12;
  x = Math.imul(x, 0x297a2d39);
  x ^= x >>> 15;
  return x >>> 0;
}

export const fmtInt = (x: number) => Math.round(x).toLocaleString('es-ES').replace(/ /g, ' ');
export const minus = (s: string) => s.replace('-', '−');

/* ------------------------------------------------------------------ */
/* Tablas: encadenamiento, sondeo lineal y Robin Hood                  */
/* ------------------------------------------------------------------ */

export type Scheme = 'chain' | 'linear' | 'robin';
export type Deletion = 'none' | 'tomb' | 'shift';

export interface Table {
  m: number;
  scheme: Scheme;
  /** celdas (direccionamiento abierto): id de clave, -1 vacía, -2 lápida */
  key: Int32Array;
  /** distancia de cada clave a su celda de origen */
  dist: Int32Array;
  /** cubetas (encadenamiento): ids en orden de inserción */
  buckets: number[][];
  home: Int32Array;
  live: number;
  tombs: number;
}

/** Celda de origen de cada identificador de clave: un hash uniforme e independiente (el modelo ideal). */
export function makeHomes(m: number, N: number, seed: number): Int32Array {
  const r = rng(seed);
  const h = new Int32Array(N);
  for (let i = 0; i < N; i++) h[i] = Math.floor(r.uniform() * m);
  return h;
}

function newTable(scheme: Scheme, m: number, home: Int32Array): Table {
  return {
    m,
    scheme,
    key: new Int32Array(scheme === 'chain' ? 0 : m).fill(-1),
    dist: new Int32Array(scheme === 'chain' ? 0 : m),
    buckets: scheme === 'chain' ? Array.from({ length: m }, () => []) : [],
    home,
    live: 0,
    tombs: 0,
  };
}

/** Inserta el identificador id (no presente). */
export function insertKey(t: Table, id: number): void {
  const { m, home } = t;
  t.live++;
  if (t.scheme === 'chain') {
    t.buckets[home[id]].push(id);
    return;
  }
  let i = home[id];
  if (t.scheme === 'linear') {
    let d = 0;
    while (t.key[i] >= 0) {
      i = (i + 1) % m;
      d++;
    }
    if (t.key[i] === -2) t.tombs--;
    t.key[i] = id;
    t.dist[i] = d;
    return;
  }
  // Robin Hood: el que lleva más recorrido se queda la celda
  let cur = id;
  let d = 0;
  for (;;) {
    if (t.key[i] < 0) {
      t.key[i] = cur;
      t.dist[i] = d;
      return;
    }
    if (t.dist[i] < d) {
      const other = t.key[i];
      const od = t.dist[i];
      t.key[i] = cur;
      t.dist[i] = d;
      cur = other;
      d = od;
    }
    i = (i + 1) % m;
    d++;
  }
}

/** Posición de la clave id (celda), o -1. */
function findCell(t: Table, id: number): number {
  let i = t.home[id];
  for (let k = 0; k < t.m; k++) {
    if (t.key[i] === id) return i;
    if (t.key[i] === -1) return -1;
    i = (i + 1) % t.m;
  }
  return -1;
}

/** Borra la clave id con la estrategia indicada. */
export function deleteKey(t: Table, id: number, how: Deletion): void {
  if (t.scheme === 'chain') {
    const b = t.buckets[t.home[id]];
    const k = b.indexOf(id);
    if (k >= 0) {
      b.splice(k, 1);
      t.live--;
    }
    return;
  }
  let i = findCell(t, id);
  if (i < 0) return;
  t.live--;
  if (how === 'tomb' && t.scheme === 'linear') {
    t.key[i] = -2;
    t.tombs++;
    return;
  }
  // desplazamiento hacia atrás: cada clave posterior que pueda acercarse a su origen se mueve al hueco
  const { m } = t;
  let j = i;
  for (;;) {
    t.key[i] = -1;
    t.dist[i] = 0;
    for (;;) {
      j = (j + 1) % m;
      if (t.key[j] === -1) return;
      if (t.key[j] === -2) continue;
      const gap = (j - i + m) % m;
      if (t.dist[j] >= gap) break;
    }
    t.key[i] = t.key[j];
    t.dist[i] = t.dist[j] - ((j - i + m) % m);
    i = j;
  }
}

/** Llena la tabla con los n primeros identificadores y, si se pide, borra una fracción (orden fijado por la semilla). */
export function buildTable(scheme: Scheme, m: number, home: Int32Array, n: number, del: Deletion, frac: number, seed: number): Table {
  const t = newTable(scheme, m, home);
  for (let id = 0; id < n; id++) insertKey(t, id);
  if (del !== 'none') {
    const order = Array.from({ length: n }, (_, i) => i);
    const r = rng(seed + 77);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(r.uniform() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const k = Math.floor(frac * n);
    for (let q = 0; q < k; q++) deleteKey(t, order[q], scheme === 'robin' ? 'shift' : del);
  }
  return t;
}

export interface Probes {
  succ: number;
  fail: number;
}

/** Sondeos medios (celdas o nodos examinados) de una búsqueda con éxito y de una búsqueda fallida, esta última promediada sobre todas las celdas de origen. */
export function measure(t: Table): Probes {
  const { m } = t;
  if (t.scheme === 'chain') {
    let s = 0;
    let c = 0;
    for (const b of t.buckets) {
      for (let k = 0; k < b.length; k++) s += k + 1;
      c += b.length;
    }
    return { succ: c ? s / c : 1, fail: c / m };
  }
  let s = 0;
  let c = 0;
  for (let i = 0; i < m; i++) {
    if (t.key[i] >= 0) {
      s += t.dist[i] + 1;
      c++;
    }
  }
  let f = 0;
  for (let st = 0; st < m; st++) f += failCount(t, st);
  return { succ: c ? s / c : 1, fail: f / m };
}

/** Número de celdas inspeccionadas por una búsqueda fallida que empieza en la celda st (sin reservar memoria). */
export function failCount(t: Table, st: number): number {
  let i = st;
  let d = 0;
  for (let k = 1; k <= t.m; k++) {
    if (t.key[i] === -1) return k;
    if (t.scheme === 'robin' && t.key[i] >= 0 && t.dist[i] < d) return k;
    i = (i + 1) % t.m;
    d++;
  }
  return t.m;
}

/** Celdas inspeccionadas por una búsqueda fallida que empieza en la celda st. */
export function failProbes(t: Table, st: number): number[] {
  const out: number[] = [];
  let i = st;
  let d = 0;
  for (let k = 0; k < t.m; k++) {
    out.push(i);
    if (t.key[i] === -1) break;
    if (t.scheme === 'robin' && t.key[i] >= 0 && t.dist[i] < d) break;
    i = (i + 1) % t.m;
    d++;
  }
  return out;
}

/** Longitud de la mayor racha de celdas ocupadas (vivas o lápidas), circular. */
export function longestRun(t: Table): number {
  if (t.scheme === 'chain') return t.buckets.reduce((a, b) => Math.max(a, b.length), 0);
  const { m } = t;
  let start = -1;
  for (let i = 0; i < m; i++) if (t.key[i] === -1) {
    start = i;
    break;
  }
  if (start < 0) return m;
  let best = 0;
  let cur = 0;
  for (let k = 1; k <= m; k++) {
    if (t.key[(start + k) % m] !== -1) {
      cur++;
      if (cur > best) best = cur;
    } else cur = 0;
  }
  return best;
}

/* Fórmulas teóricas (hashing uniforme y límite m → ∞) */
export const thChainSucc = (a: number) => 1 + a / 2;
export const thChainFail = (a: number) => a;
export const thLinSucc = (a: number) => (1 + 1 / (1 - a)) / 2;
export const thLinFail = (a: number) => (1 + 1 / ((1 - a) * (1 - a))) / 2;
export const thUniFail = (a: number) => 1 / (1 - a);

/* ------------------------------------------------------------------ */
/* Funciones hash de cadenas (hash flooding)                           */
/* ------------------------------------------------------------------ */

/** Hash polinómico fijo mod 2^32 con base 31 (el de String.hashCode de Java): conocido por cualquiera. */
export function polyFixed(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return h >>> 0;
}

const P31 = 2147483647n; // 2^31 - 1

/** Hash polinómico módulo el primo 2^31 - 1 con base secreta: dos cadenas distintas de longitud ≤ L colisionan con probabilidad ≤ (L - 1)/p. */
export function polyKeyed(s: string, base: number): number {
  const b = BigInt(base);
  let h = 0n;
  for (let i = 0; i < s.length; i++) h = (h * b + BigInt(s.charCodeAt(i))) % P31;
  return Number(h);
}

const M64 = (1n << 64n) - 1n;
const rotl = (x: bigint, b: bigint) => ((x << b) | (x >> (64n - b))) & M64;

/** SipHash-2-4 de Aumasson y Bernstein sobre los bytes de una cadena ASCII, con clave de 128 bits (k0, k1). */
export function sipHash24(s: string, k0: bigint, k1: bigint): bigint {
  let v0 = k0 ^ 0x736f6d6570736575n;
  let v1 = k1 ^ 0x646f72616e646f6dn;
  let v2 = k0 ^ 0x6c7967656e657261n;
  let v3 = k1 ^ 0x7465646279746573n;
  const round = () => {
    v0 = (v0 + v1) & M64;
    v1 = rotl(v1, 13n) ^ v0;
    v0 = rotl(v0, 32n);
    v2 = (v2 + v3) & M64;
    v3 = rotl(v3, 16n) ^ v2;
    v0 = (v0 + v3) & M64;
    v3 = rotl(v3, 21n) ^ v0;
    v2 = (v2 + v1) & M64;
    v1 = rotl(v1, 17n) ^ v2;
    v2 = rotl(v2, 32n);
  };
  const n = s.length;
  const full = n - (n % 8);
  for (let i = 0; i < full; i += 8) {
    let mm = 0n;
    for (let k = 7; k >= 0; k--) mm = (mm << 8n) | BigInt(s.charCodeAt(i + k) & 255);
    v3 ^= mm;
    round();
    round();
    v0 ^= mm;
  }
  let last = BigInt(n & 255) << 56n;
  for (let k = n - 1; k >= full; k--) last |= BigInt(s.charCodeAt(k) & 255) << BigInt(8 * (k - full));
  v3 ^= last;
  round();
  round();
  v0 ^= last;
  v2 ^= 0xffn;
  round();
  round();
  round();
  round();
  return (v0 ^ v1 ^ v2 ^ v3) & M64;
}

export type FloodHash = 'fixed' | 'secret' | 'sip';
export type FloodKeys = 'random' | 'forged';

/** Claves del atacante: 2^k cadenas distintas de 2k caracteres que comparten el hash polinómico fijo (bloques «Aa» y «BB»). */
export function forgedKey(i: number, k = 11): string {
  let s = '';
  for (let b = k - 1; b >= 0; b--) s += (i >> b) & 1 ? 'BB' : 'Aa';
  return s;
}

const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
export function randomKey(r: { uniform: () => number }, len = 8): string {
  let s = '';
  for (let i = 0; i < len; i++) s += LETTERS[Math.floor(r.uniform() * 26)];
  return s;
}

export const NMAX = 2048;

/** Lista de NMAX claves: una mezcla reproducible de claves legítimas y fabricadas (frac = fracción del atacante). */
export function keySet(kind: FloodKeys, frac: number, seed: number): string[] {
  const r = rng(seed);
  const out: string[] = [];
  let a = 0;
  for (let i = 0; i < NMAX; i++) {
    if (kind === 'forged' && r.uniform() < frac && a < NMAX) out.push(forgedKey(a++));
    else out.push(randomKey(r) + i.toString(36));
  }
  return out;
}

export interface FloodRun {
  /** hash completo de cada clave (entero sin signo de 32 bits para el índice) */
  h: number[];
}

/** Hashes de las claves con la función elegida (secreto derivado de la semilla). */
export function hashAll(fn: FloodHash, keys: string[], secretSeed: number): number[] {
  if (fn === 'fixed') return keys.map((k) => {
    const h = polyFixed(k);
    return (h ^ (h >>> 16)) >>> 0;
  });
  const r = rng(secretSeed);
  if (fn === 'secret') {
    const base = 1000003 + Math.floor(r.uniform() * 2000000000);
    return keys.map((k) => polyKeyed(k, base % 2147483647) >>> 0);
  }
  const k0 = (BigInt(Math.floor(r.uniform() * 4294967296)) << 32n) | BigInt(Math.floor(r.uniform() * 4294967296));
  const k1 = (BigInt(Math.floor(r.uniform() * 4294967296)) << 32n) | BigInt(Math.floor(r.uniform() * 4294967296));
  return keys.map((k) => Number(sipHash24(k, k0, k1) & 0xffffffffn));
}

/** Tamaño de la tabla para n elementos: potencia de dos con factor de carga ≤ 0.75 (como HashMap de Java). */
export function tableSize(n: number): number {
  let m = 16;
  while (m * 0.75 < n) m *= 2;
  return m;
}

export interface FloodResult {
  m: number;
  comparisons: number;
  longest: number;
  /** histograma de longitudes de cadena en bins: 0,1,2,...,7, 8-15, 16-31, ... */
  hist: number[];
}

/** Inserta los n primeros elementos en una tabla con encadenamiento (insertar = recorrer la cadena para ver si ya está). */
export function floodInsert(h: number[], n: number): FloodResult {
  const m = tableSize(n);
  const len = new Int32Array(m);
  let comps = 0;
  for (let i = 0; i < n; i++) {
    const b = h[i] & (m - 1);
    comps += len[b];
    len[b]++;
  }
  let longest = 0;
  for (let b = 0; b < m; b++) if (len[b] > longest) longest = len[b];
  const hist = new Array(12).fill(0);
  for (let b = 0; b < m; b++) hist[binOf(len[b])]++;
  return { m, comparisons: comps, longest, hist };
}

export function binOf(l: number): number {
  if (l < 8) return l;
  return Math.min(11, 8 + Math.floor(Math.log2(l)) - 3);
}
export function binLabel(b: number): string {
  if (b < 8) return String(b);
  const lo = 2 ** (b - 8 + 3);
  return b === 11 ? `≥${lo}` : `${lo}-${2 * lo - 1}`;
}

/* ------------------------------------------------------------------ */
/* Cuckoo                                                              */
/* ------------------------------------------------------------------ */

export const CUCKOO_R = 8;

export const cuckooH = (seed: number, id: number, which: 0 | 1, r = CUCKOO_R) => mix(seed * 2 + which, id) % r;

export interface CuckooFrame {
  t1: number[];
  t2: number[];
  /** clave en la mano (a punto de colocarse) o -1 */
  hand: number;
  /** tabla y celda donde se va a colocar */
  tb: 0 | 1;
  idx: number;
  seed: number;
  note: string;
  kind: 'start' | 'evict' | 'done' | 'fail' | 'rebuild';
  evictions: number;
}

/** ¿Cabe el conjunto de claves 0..n-1 con estas funciones? Todo componente conexo del grafo cuckoo debe tener a lo sumo un ciclo. */
export function fits(n: number, seed: number, r = CUCKOO_R): boolean {
  const par = Array.from({ length: 2 * r }, (_, i) => i);
  const ed = new Array(2 * r).fill(0);
  const vt = new Array(2 * r).fill(1);
  const f = (x: number): number => {
    while (par[x] !== x) {
      par[x] = par[par[x]];
      x = par[x];
    }
    return x;
  };
  for (let id = 0; id < n; id++) {
    const a = f(cuckooH(seed, id, 0, r));
    const b = f(r + cuckooH(seed, id, 1, r));
    if (a === b) {
      ed[a]++;
      if (ed[a] > vt[a]) return false;
    } else {
      if (ed[a] + ed[b] + 1 > vt[a] + vt[b]) return false;
      par[b] = a;
      ed[a] += ed[b] + 1;
      vt[a] += vt[b];
    }
  }
  return true;
}

/** Construye (sin animar) la tabla con las n primeras claves; asume que caben. */
export function cuckooBuild(n: number, seed: number, r = CUCKOO_R): { t1: number[]; t2: number[] } {
  const t: [number[], number[]] = [new Array(r).fill(-1), new Array(r).fill(-1)];
  for (let id = 0; id < n; id++) {
    let cur = id;
    let tb: 0 | 1 = 0;
    for (let step = 0; step < 8 * r + 8; step++) {
      const i = cuckooH(seed, cur, tb, r);
      const old = t[tb][i];
      t[tb][i] = cur;
      if (old < 0) break;
      cur = old;
      tb = (1 - tb) as 0 | 1;
    }
  }
  return { t1: t[0], t2: t[1] };
}

export interface CuckooOp {
  frames: CuckooFrame[];
  ok: boolean;
  /** tablas y semilla finales (tras la reconstrucción si la hubo) */
  t1: number[];
  t2: number[];
  seed: number;
  rebuilds: number;
  evictions: number;
  /** claves que no caben ni con 2000 semillas */
  impossible: boolean;
}

/** Inserta la clave id (las anteriores 0..id-1 ya están): devuelve los fotogramas con cada desalojo y, si hay ciclo, la reconstrucción. */
export function cuckooInsert(t1In: number[], t2In: number[], id: number, seed: number, r = CUCKOO_R): CuckooOp {
  const t: [number[], number[]] = [t1In.slice(), t2In.slice()];
  const frames: CuckooFrame[] = [];
  const cap = 4 * r;
  let cur = id;
  let tb: 0 | 1 = 0;
  let ev = 0;
  const snap = (hand: number, tb2: 0 | 1, idx: number, kind: CuckooFrame['kind'], note: string): CuckooFrame => ({
    t1: t[0].slice(),
    t2: t[1].slice(),
    hand,
    tb: tb2,
    idx,
    seed,
    note,
    kind,
    evictions: ev,
  });
  frames.push(snap(cur, 0, cuckooH(seed, cur, 0, r), 'start', `La clave ${keyName(cur)} llama a la tabla 1, celda ${cuckooH(seed, cur, 0, r) + 1}.`));
  for (;;) {
    const i = cuckooH(seed, cur, tb, r);
    const old = t[tb][i];
    t[tb][i] = cur;
    if (old < 0) {
      frames.push(snap(-1, tb, i, 'done', `La celda estaba libre: ${keyName(cur)} se queda. ${ev === 0 ? 'Sin desalojos.' : `${ev} desalojo${ev > 1 ? 's' : ''} en total.`}`));
      return { frames, ok: true, t1: t[0], t2: t[1], seed, rebuilds: 0, evictions: ev, impossible: false };
    }
    ev++;
    if (ev > cap) {
      t[tb][i] = old; // deshace el último para mostrar el estado coherente
      frames.push(snap(cur, tb, i, 'fail', `${cap} desalojos sin terminar: la cadena entra en un ciclo. Hay que elegir otras funciones hash y reconstruir.`));
      break;
    }
    const nt = (1 - tb) as 0 | 1;
    frames.push(snap(old, nt, cuckooH(seed, old, nt, r), 'evict', `${keyName(cur)} desaloja a ${keyName(old)}, que pasa a la tabla ${nt + 1}, celda ${cuckooH(seed, old, nt, r) + 1}.`));
    cur = old;
    tb = nt;
  }
  // reconstrucción: nuevas semillas hasta que el grafo de las n+1 claves sea un pseudobosque
  const n = id + 1;
  let s = seed;
  let tries = 0;
  while (tries < 2000) {
    s++;
    tries++;
    if (fits(n, s, r)) {
      const b = cuckooBuild(n, s, r);
      frames.push({ t1: b.t1, t2: b.t2, hand: -1, tb: 0, idx: 0, seed: s, kind: 'rebuild', evictions: ev, note: `Reconstrucción con la semilla ${s} (${tries} intento${tries > 1 ? 's' : ''} hasta que las ${n} claves caben).` });
      return { frames, ok: false, t1: b.t1, t2: b.t2, seed: s, rebuilds: 1, evictions: ev, impossible: false };
    }
  }
  const last = frames[frames.length - 1];
  frames.push({ ...last, kind: 'rebuild', hand: -1, note: `Con ${n} claves no hay semilla que valga en 2000 intentos: la tabla está demasiado llena.` });
  return { frames, ok: false, t1: t1In, t2: t2In, seed, rebuilds: 0, evictions: ev, impossible: true };
}

export function keyName(id: number): string {
  return id < 26 ? String.fromCharCode(97 + id) : `k${id}`;
}

/** Fracción de cargas con éxito: probabilidad de que n = load·2r claves aleatorias quepan (Monte Carlo con pseudobosque). */
export function cuckooSuccess(r: number, load: number, trials: number, seed: number): number {
  const rr = rng(seed);
  const n = Math.round(load * 2 * r);
  let ok = 0;
  for (let t = 0; t < trials; t++) {
    const par = Array.from({ length: 2 * r }, (_, i) => i);
    const ed = new Array(2 * r).fill(0);
    const vt = new Array(2 * r).fill(1);
    const f = (x: number): number => {
      while (par[x] !== x) {
        par[x] = par[par[x]];
        x = par[x];
      }
      return x;
    };
    let good = true;
    for (let k = 0; k < n && good; k++) {
      const a = f(Math.floor(rr.uniform() * r));
      const b = f(r + Math.floor(rr.uniform() * r));
      if (a === b) {
        ed[a]++;
        if (ed[a] > vt[a]) good = false;
      } else {
        if (ed[a] + ed[b] + 1 > vt[a] + vt[b]) good = false;
        else {
          par[b] = a;
          ed[a] += ed[b] + 1;
          vt[a] += vt[b];
        }
      }
    }
    if (good) ok++;
  }
  return ok / trials;
}

/** Componentes del grafo cuckoo de las claves presentes: aristas (clave) entre la celda de la tabla 1 y la de la tabla 2. */
export function cuckooComponents(keys: number[], seed: number, r = CUCKOO_R): { comp: number[]; edges: number[]; verts: number[]; ncomp: number } {
  const par = Array.from({ length: 2 * r }, (_, i) => i);
  const f = (x: number): number => {
    while (par[x] !== x) {
      par[x] = par[par[x]];
      x = par[x];
    }
    return x;
  };
  for (const id of keys) par[f(cuckooH(seed, id, 0, r))] = f(r + cuckooH(seed, id, 1, r));
  const comp = Array.from({ length: 2 * r }, (_, i) => f(i));
  const edges = new Array(2 * r).fill(0);
  const verts = new Array(2 * r).fill(0);
  for (let v = 0; v < 2 * r; v++) verts[comp[v]]++;
  for (const id of keys) edges[comp[cuckooH(seed, id, 0, r)]]++;
  return { comp, edges, verts, ncomp: new Set(comp).size };
}

/* ------------------------------------------------------------------ */
/* Familias universales pequeñas (heatmap de colisión por pares)       */
/* ------------------------------------------------------------------ */

export type Family = 'cw' | 'noshift' | 'fixed';

export const FAMILY_LABEL: Record<Family, string> = {
  cw: 'Carter-Wegman',
  noshift: 'Sin término b',
  fixed: 'Una sola función',
};

/** Valores de h(x) para x en 0..p-1, para cada función de la familia. */
export function familyTables(fam: Family, p: number, m: number): Int32Array[] {
  const out: Int32Array[] = [];
  const push = (f: (x: number) => number) => {
    const a = new Int32Array(p);
    for (let x = 0; x < p; x++) a[x] = f(x);
    out.push(a);
  };
  if (fam === 'fixed') {
    push((x) => x % m);
    return out;
  }
  for (let a = 1; a < p; a++) {
    if (fam === 'noshift') push((x) => ((a * x) % p) % m);
    else for (let b = 0; b < p; b++) push((x) => ((a * x + b) % p) % m);
  }
  return out;
}

/** Matriz p×p de probabilidades exactas de colisión Pr[h(x) = h(y)] sobre la familia. */
export function collisionMatrix(tables: Int32Array[], p: number): Float64Array {
  const cnt = new Float64Array(p * p);
  for (const h of tables) {
    for (let x = 0; x < p; x++) {
      const hx = h[x];
      for (let y = x + 1; y < p; y++) if (h[y] === hx) cnt[x * p + y]++;
    }
  }
  const N = tables.length;
  for (let x = 0; x < p; x++) for (let y = x + 1; y < p; y++) {
    cnt[x * p + y] /= N;
    cnt[y * p + x] = cnt[x * p + y];
  }
  return cnt;
}
