// Utilidades y datos de los interactivos de p08-l04.

/** Un punto del plano aprender/olvidar: x = cambio en lo general (más a la derecha, conserva más), y = dominio. */
export interface FrontierPoint {
  id: string;
  label: string;
  /** valores de los filtros de esta fuente (por ejemplo, rango, tasa y módulos) */
  facets: Record<string, string>;
  x: number;
  y: number;
  xLo?: number;
  xHi?: number;
  yLo?: number;
  yHi?: number;
  /** cambio en cada tarea general, para elegir cuál mirar */
  perTask?: Record<string, { v: number; lo: number; hi: number }>;
}

export interface FrontierSource {
  key: string;
  title: string;
  provenance: string;
  xLabel: string;
  yLabel: string;
  /** unidad del eje x y del umbral: puntos porcentuales de cambio o puntuación absoluta */
  xKind: 'delta-pp' | 'score';
  facets: { key: string; label: string }[];
  points: FrontierPoint[];
  baseX?: number;
  baseY?: number;
}

/** Puntos no dominados: nadie tiene a la vez más dominio y más conservación (con alguna desigualdad estricta). */
export function pareto<T extends { x: number; y: number; id: string }>(pts: T[]): T[] {
  return pts.filter(
    (a) => !pts.some((b) => b.id !== a.id && b.x >= a.x && b.y >= a.y && (b.x > a.x || b.y > a.y)),
  );
}

/**
 * Biderman et al. (2024), «LoRA Learns Less and Forgets Less», tablas S5 a S8 (versión 2 de arXiv).
 * Llama-2-7B con ajuste de instrucciones; LoRA en todos los módulos con α = 2r.
 * y: HumanEval pass@1 (código) o GSM8K (matemáticas); x: media de HellaSwag, ARC-Challenge y WinoGrande.
 */
const EPOCHS = [1, 2, 4, 8, 16];
const BIDERMAN = {
  code: {
    target: {
      'LoRA r=16': [0.197, 0.275, 0.358, 0.338, 0.324],
      'LoRA r=64': [0.249, 0.339, 0.417, 0.392, 0.405],
      'LoRA r=256': [0.299, 0.385, 0.498, 0.437, 0.466],
      'Ajuste completo': [0.302, 0.464, 0.47, 0.497, 0.416],
    },
    forget: {
      'LoRA r=16': [0.653, 0.648, 0.652, 0.646, 0.609],
      'LoRA r=64': [0.652, 0.651, 0.632, 0.58, 0.51],
      'LoRA r=256': [0.655, 0.659, 0.631, 0.552, 0.517],
      'Ajuste completo': [0.595, 0.579, 0.512, 0.446, 0.414],
    },
  },
  math: {
    target: {
      'LoRA r=16': [0.447, 0.528, 0.58, 0.578, 0.569],
      'LoRA r=64': [0.527, 0.588, 0.624, 0.624, 0.595],
      'LoRA r=256': [0.557, 0.607, 0.625, 0.634, 0.594],
      'Ajuste completo': [0.604, 0.641, 0.642, 0.619, 0.599],
    },
    forget: {
      'LoRA r=16': [0.628, 0.617, 0.616, 0.616, 0.596],
      'LoRA r=64': [0.617, 0.609, 0.608, 0.586, 0.568],
      'LoRA r=256': [0.613, 0.607, 0.599, 0.584, 0.567],
      'Ajuste completo': [0.598, 0.599, 0.59, 0.572, 0.559],
    },
  },
} as const;

function bidermanSource(which: 'code' | 'math'): FrontierSource {
  const d = BIDERMAN[which];
  const points: FrontierPoint[] = [];
  for (const method of Object.keys(d.target) as (keyof typeof d.target)[]) {
    EPOCHS.forEach((ep, i) => {
      points.push({
        id: `${method}-${ep}`,
        label: `${method}, ${ep} ${ep === 1 ? 'época' : 'épocas'}`,
        facets: { method, epochs: String(ep) },
        x: 100 * d.forget[method][i],
        y: 100 * d.target[method][i],
      });
    });
  }
  return {
    key: which === 'code' ? 'biderman-code' : 'biderman-math',
    title: which === 'code' ? 'Biderman et al., código' : 'Biderman et al., matemáticas',
    provenance:
      which === 'code'
        ? 'Biderman et al. (2024), tablas S5 y S6: Llama-2-7B ajustado con Magicoder-Evol-Instruct-110K.'
        : 'Biderman et al. (2024), tablas S7 y S8: Llama-2-7B ajustado con MetaMathQA.',
    xLabel: 'Media de HellaSwag, ARC-Challenge y WinoGrande (%)',
    yLabel: which === 'code' ? 'HumanEval pass@1 (%)' : 'GSM8K (%)',
    xKind: 'score',
    facets: [
      { key: 'method', label: 'Método' },
      { key: 'epochs', label: 'Épocas' },
    ],
    points,
  };
}

export const BIDERMAN_CODE = bidermanSource('code');
export const BIDERMAN_MATH = bidermanSource('math');

/** Fila de frontera.json tal como la escribe la celda de selección del laboratorio. */
export interface LabRow {
  id: string;
  rank: number;
  lr: number;
  modules: string;
  gain: number;
  gainLo: number;
  gainHi: number;
  arcDrop: number;
  arcLo: number;
  arcHi: number;
  hsDrop: number;
  hsLo: number;
  hsHi: number;
  eligible: boolean;
}
export interface LabFile {
  meta: {
    escala: string;
    umbral_pp: number;
    n_dev: number;
    n_test: number;
    generales: Record<string, number>;
    elegida: string | null;
    prueba: { ganancia: number; lo: number; hi: number } | null;
    base?: { dominio: number };
  };
  rows: LabRow[];
}

const fin = (v: unknown) => typeof v === 'number' && Number.isFinite(v);

/** Valida un frontera.json (del laboratorio o subido por el lector) y lo convierte en fuente del interactivo. */
export function labSource(data: unknown, key: string, title: string, provenance: string): FrontierSource {
  const f = data as LabFile;
  if (!f || typeof f !== 'object' || !Array.isArray(f.rows) || !f.rows.length || !f.meta) throw new Error('Formato no reconocido');
  const seen = new Set<string>();
  const points = f.rows.map((r) => {
    const nums = [r.rank, r.lr, r.gain, r.gainLo, r.gainHi, r.arcDrop, r.arcLo, r.arcHi, r.hsDrop, r.hsLo, r.hsHi];
    if (typeof r.id !== 'string' || seen.has(r.id) || !nums.every(fin) || typeof r.modules !== 'string') throw new Error('Fila inválida');
    seen.add(r.id);
    // el eje x es el cambio (ajustada − base) en puntos: una caída de 3 pp es x = −3
    const perTask = {
      arc: { v: -r.arcDrop, lo: -r.arcHi, hi: -r.arcLo },
      hs: { v: -r.hsDrop, lo: -r.hsHi, hi: -r.hsLo },
    };
    const worst = perTask.arc.v <= perTask.hs.v ? perTask.arc : perTask.hs;
    return {
      id: r.id,
      label: `rango ${r.rank}, tasa ${r.lr}, ${r.modules}`,
      facets: { rank: String(r.rank), lr: String(r.lr), modules: r.modules },
      x: worst.v,
      xLo: worst.lo,
      xHi: worst.hi,
      y: 100 * r.gain,
      yLo: 100 * r.gainLo,
      yHi: 100 * r.gainHi,
      perTask,
    } satisfies FrontierPoint;
  });
  return {
    key,
    title,
    provenance,
    xLabel: 'Cambio en tareas generales (pp)',
    yLabel: 'Ganancia en desarrollo (pp)',
    xKind: 'delta-pp',
    facets: [
      { key: 'rank', label: 'Rango' },
      { key: 'lr', label: 'Tasa' },
      { key: 'modules', label: 'Módulos' },
    ],
    points,
  };
}

/** Función de distribución normal estándar (Abramowitz y Stegun 7.1.26, error < 1.5e-7). */
export function normCdf(z: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2);
  return z >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}

/** Normaliza como el laboratorio: minúsculas y solo palabras (\w+ de Unicode). */
export function words(s: string, normalize: boolean): string[] {
  if (!normalize) return s.split(/\s+/).filter(Boolean);
  return s.toLocaleLowerCase('en').match(/[\p{L}\p{N}_]+/gu) ?? [];
}

export function ngramSet(t: string[], n: number): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i + n <= t.length; i++) out.add(t.slice(i, i + n).join('\u0001'));
  return out;
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  const uni = a.size + b.size - inter;
  return uni === 0 ? 0 : inter / uni;
}
