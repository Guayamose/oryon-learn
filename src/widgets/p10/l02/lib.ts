/*
  Utilidades compartidas por los interactivos de p10-l02 (la caché KV).
  Todas las fórmulas son recuentos exactos del algoritmo descrito en la lección, no mediciones.
*/

/** Filas que procesa cada proyección por posición para producir G tokens desde un prompt de P. */
export function rowsWithout(P: number, G: number) {
  return G * P + (G * (G - 1)) / 2;
}
export function rowsWith(P: number, G: number) {
  return G === 0 ? 0 : P + G - 1;
}

/**
 * Pares (consulta, clave) que puntúa la atención causal. Sin caché, el paso que ve t posiciones
 * calcula los t(t+1)/2 pares del triángulo; con caché, el prefill calcula P(P+1)/2 y cada paso
 * posterior, con t posiciones válidas, calcula t pares (una consulta frente a toda la caché).
 */
export function pairsWithout(P: number, G: number) {
  let s = 0;
  for (let i = 0; i < G; i++) {
    const t = P + i;
    s += (t * (t + 1)) / 2;
  }
  return s;
}
export function pairsWith(P: number, G: number) {
  if (G === 0) return 0;
  let s = (P * (P + 1)) / 2;
  for (let i = 1; i < G; i++) s += P + i;
  return s;
}

export interface ModelPreset {
  key: string;
  label: string;
  layers: number;
  dModel: number;
  qHeads: number;
  kvHeads: number;
  headDim: number;
  ffn: number;
  vocab: number;
  /** parámetros totales según la ficha del modelo (para comparar bytes de pesos y de caché) */
  params: number;
}

/*
  Configuraciones tomadas de los config.json publicados:
  SmolLM2-135M (HuggingFaceTB), Llama 2 7B (meta-llama/Llama-2-7b-hf), Llama 3 8B (meta-llama/Meta-Llama-3-8B).
*/
export const PRESETS: ModelPreset[] = [
  { key: 'smol', label: 'SmolLM2-135M', layers: 30, dModel: 576, qHeads: 9, kvHeads: 3, headDim: 64, ffn: 1536, vocab: 49152, params: 134.5e6 },
  { key: 'llama2', label: 'Llama 2 7B', layers: 32, dModel: 4096, qHeads: 32, kvHeads: 32, headDim: 128, ffn: 11008, vocab: 32000, params: 6.74e9 },
  { key: 'llama3', label: 'Llama 3 8B', layers: 32, dModel: 4096, qHeads: 32, kvHeads: 8, headDim: 128, ffn: 14336, vocab: 128256, params: 8.03e9 },
];

/** Parámetros de las matrices de un bloque (Q, K, V, O y MLP con puerta). */
export function blockLinearParams(m: ModelPreset, kvHeads: number) {
  return m.dModel * m.qHeads * m.headDim * 2 + 2 * m.dModel * kvHeads * m.headDim + 3 * m.dModel * m.ffn;
}

/** Bytes de K y V por token de una secuencia: 2 · L · H_kv · d_h · b. */
export function kvBytesPerToken(layers: number, kvHeads: number, headDim: number, bytes = 2) {
  return 2 * layers * kvHeads * headDim * bytes;
}

/*
  Modelo de coste por llamada (interactivo 4). Cada clase de operación se acota con su propio roofline y las
  clases se suman, porque en una ejecución eager son kernels distintos que no se solapan:
    proyecciones y MLP: max(FLOP / F, bytes de pesos / β)
    productos de atención: max(FLOP / F, bytes de K y V leídos / β)
    puntuaciones materializadas (solo eager): bytesPorPuntuación · L · H_q · filas · t / β
  y la llamada no puede durar menos que el suelo τ de lanzar sus kernels desde Python: max(τ, GPU).
*/
export interface CostParams {
  m: ModelPreset;
  batch: number;
  /** suelo por llamada, en segundos */
  tau: number;
  /** FLOP/s efectivos */
  flops: number;
  /** bytes/s efectivos */
  bw: number;
  /** bytes movidos por cada puntuación materializada (0 con atención fusionada) */
  scoreBytes: number;
}

/** Tiempo de una llamada que procesa `rows` posiciones por secuencia y ve `t` claves (t ≥ rows). */
export function callTime(c: CostParams, rows: number, t: number) {
  const { m, batch: B } = c;
  const nLin = m.layers * blockLinearParams(m, m.kvHeads);
  const weights = 2 * (nLin + m.vocab * m.dModel);
  const linFlop = 2 * nLin * B * rows + 2 * m.vocab * m.dModel * B;
  const lin = Math.max(linFlop / c.flops, weights / c.bw);
  // QKᵀ y AV: con una fila se lee toda la caché; con el prefijo entero se calcula el cuadrado completo
  const attnFlop = 4 * m.layers * m.qHeads * m.headDim * B * rows * t;
  const kvRead = B * kvBytesPerToken(m.layers, m.kvHeads, m.headDim) * t;
  const attn = Math.max(attnFlop / c.flops, kvRead / c.bw);
  const scores = (c.scoreBytes * m.layers * m.qHeads * B * rows * t) / c.bw;
  return Math.max(c.tau, lin + attn + scores);
}

/** Tiempos totales acumulados para generar G = 1..Gmax tokens desde un prompt de P, sin y con caché. */
export function cumulativeTimes(c: CostParams, P: number, Gmax: number) {
  const sin: number[] = [];
  const con: number[] = [];
  let a = 0;
  let b = 0;
  for (let i = 0; i < Gmax; i++) {
    const t = P + i;
    a += callTime(c, t, t);
    b += i === 0 ? callTime(c, P, P) : callTime(c, 1, t);
    sin.push(a);
    con.push(b);
  }
  return { sin, con };
}

/**
 * FLOP con prefijo SI y tres cifras significativas: 950 FLOP, 12.3 GFLOP, 124 TFLOP.
 * (Los superíndices Unicode no existen en la fuente monoespaciada de las lecturas.)
 */
export function fmtFlop(x: number) {
  if (!Number.isFinite(x)) return '∞';
  const prefixes = ['', 'k', 'M', 'G', 'T', 'P', 'E'];
  let k = 0;
  let v = Math.abs(x);
  while (v >= 1000 && k < prefixes.length - 1) { v /= 1000; k++; }
  const digits = v >= 100 ? 0 : v >= 10 ? 1 : 2;
  return `${k === 0 ? Math.round(v) : v.toFixed(digits)} ${prefixes[k]}FLOP`;
}

/** Entero con separación de miles por un espacio fino: 32 768. */
export function grp(n: number) {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** Divisores de n en orden creciente (cabezas KV admisibles para H_q cabezas de consulta). */
export function divisors(n: number) {
  const out: number[] = [];
  for (let i = 1; i <= n; i++) if (n % i === 0) out.push(i);
  return out;
}
