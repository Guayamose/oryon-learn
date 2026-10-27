/*
  Utilidades compartidas por los interactivos de m00-l22 (seguimiento de experimentos y configuración).
  - Formato numérico con signo menos tipográfico, bytes y duraciones.
  - Ganchos de tamaño (ancho del contenedor, pantalla estrecha).
  - Modelo de procedencia: qué preguntas sobre un resultado se pueden responder con qué piezas registradas.
  - Resolución de configuraciones al estilo de Hydra: grupos, sobrescrituras, interpolación y validación.
  - Simulador del coste de registrar durante un entrenamiento de 100 000 pasos (CPU, cola de la GPU y escritor).
  La parte numérica no importa nada del kit, para poder probarla aparte con Node.
*/
import { useEffect, useLayoutEffect, useState } from 'react';

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/** Número con signo menos tipográfico y sin «−0». */
export function num(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN';
  const r = Number(x.toFixed(digits));
  const s = (Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r).toFixed(digits);
  return s.replace('-', '−');
}

/** Porcentaje a partir de una fracción: 0.153 → «15.3 %». */
export const pct = (f: number, digits = 1) => `${num(100 * f, digits)} %`;

/** Separador de miles con espacio fino que no parte línea: 100000 → «100 000». */
export function thousands(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** Bytes con prefijos decimales (como `du --si`). */
export function fmtBytes(b: number): string {
  if (b < 1e3) return `${Math.round(b)} B`;
  if (b < 1e6) return `${num(b / 1e3, b < 1e4 ? 1 : 0)} kB`;
  if (b < 1e9) return `${num(b / 1e6, b < 1e7 ? 1 : 0)} MB`;
  return `${num(b / 1e9, 2)} GB`;
}

/** Duración en milisegundos con la unidad más legible. */
export function fmtMs(ms: number, digits = 2): string {
  if (!Number.isFinite(ms)) return '∞';
  const a = Math.abs(ms);
  if (a >= 3.6e6) return `${num(ms / 3.6e6, 2)} h`;
  if (a >= 6e4) return `${num(ms / 6e4, 1)} min`;
  if (a >= 1000) return `${num(ms / 1000, digits)} s`;
  if (a >= 1) return `${num(ms, a >= 100 ? 0 : a >= 10 ? 1 : digits)} ms`;
  return `${num(ms * 1000, a * 1000 >= 100 ? 0 : 1)} µs`;
}

/** Coordenada de píxel redondeada a centésimas (evita discrepancias de hidratación entre Node y el navegador). */
export const px = (x: number) => Math.round(x * 100) / 100;

/** Estilo de texto de código: monoespaciado y sin ligaduras. */
export const MONO = { fontFamily: 'var(--font-mono)', fontVariantLigatures: 'none' as const };

/* ------------------------------------------------------------------ */
/* Ganchos de tamaño                                                   */
/* ------------------------------------------------------------------ */

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export function useNarrow(query = '(max-width: 560px)'): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia(query);
    const f = () => setNarrow(mq.matches);
    f();
    mq.addEventListener?.('change', f);
    return () => mq.removeEventListener?.('change', f);
  }, [query]);
  return narrow;
}

/**
 * Ancho del contenedor en píxeles (con un valor inicial estable para el servidor). Devuelve una ref de callback:
 * si el marco del interactivo vuelve a montar el contenedor (por ejemplo, al cambiar de disposición), se observa
 * el elemento nuevo y no el que quedó desconectado.
 */
export function useWidth<T extends HTMLElement>(initial = 640): [(el: T | null) => void, number] {
  const [el, setEl] = useState<T | null>(null);
  const [w, setW] = useState(initial);
  useIsoLayoutEffect(() => {
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => setW(Math.max(240, Math.round(el.getBoundingClientRect().width)));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [setEl, w];
}

/* ------------------------------------------------------------------ */
/* Procedencia: piezas registradas y preguntas que responden           */
/* ------------------------------------------------------------------ */

export type TreeState = 'clean' | 'diff' | 'nodiff';
export type ConfigState = 'resolved' | 'cli' | 'none';

export interface Provenance {
  commit: boolean;
  tree: TreeState;
  config: ConfigState;
  seed: boolean;
  env: boolean;
  hw: boolean;
  data: boolean;
}

export type PieceId = 'commit' | 'tree' | 'config' | 'seed' | 'env' | 'hw' | 'data';
/** Estado de una respuesta: la hay, no la hay, o la hay pero es falsa (y nada lo delata). */
export type Answer = 'ok' | 'none' | 'false';

export interface Verdict {
  status: Answer;
  why: string;
}

export interface Question {
  id: string;
  text: string;
  needs: PieceId[];
  judge: (p: Provenance) => Verdict;
}

const worst = (vs: Verdict[]): Verdict => vs.find((v) => v.status === 'false') ?? vs.find((v) => v.status === 'none') ?? vs[vs.length - 1];

const judgeCode = (p: Provenance): Verdict => {
  if (!p.commit) return { status: 'none', why: 'Sin commit, el código es «el que hubiera en la carpeta aquel día». Nadie puede reconstruirlo.' };
  if (p.tree === 'nodiff')
    return {
      status: 'false',
      why: 'El commit está, pero el árbol tenía cambios sin confirmar y no se guardaron: el código registrado no es el que se ejecutó. Es peor que no tener nada, porque parece una respuesta.',
    };
  if (p.tree === 'diff') return { status: 'ok', why: 'Commit más `diff.patch`: `git apply` sobre ese commit reconstruye el código exacto que se ejecutó.' };
  return { status: 'ok', why: 'El árbol estaba limpio: el commit identifica el código exacto.' };
};

const judgeConfig = (p: Provenance): Verdict => {
  if (p.config === 'none') return { status: 'none', why: 'Sin configuración registrada, el «lr 3e-4» de la leyenda es lo que alguien escribió a mano al hacer la figura.' };
  if (p.config === 'resolved') return { status: 'ok', why: '`config.yaml` guarda cada valor efectivo, también los que nadie escribió porque venían por defecto.' };
  const code = judgeCode(p);
  if (code.status === 'ok')
    return { status: 'ok', why: 'Solo están las sobrescrituras de la línea de comandos. Los valores por defecto hay que leerlos en el código de ese commit: se puede, pero es frágil.' };
  if (code.status === 'false')
    return { status: 'false', why: 'Las sobrescrituras están, pero los valores por defecto viven en un código que no es el registrado: el resto de hiperparámetros que reconstruyas puede ser falso.' };
  return { status: 'none', why: 'Hay sobrescrituras, pero los valores por defecto estaban en un código que nadie puede identificar.' };
};

const judgeSeed = (p: Provenance): Verdict => {
  if (!p.seed) return { status: 'none', why: 'Sin semillas no sabes si las dos curvas son réplicas con distinta semilla, la misma ejecución lanzada dos veces o dos ejecuciones con algo más cambiado.' };
  const c = judgeConfig(p);
  if (c.status !== 'ok') return { status: c.status, why: `Las semillas están, pero no basta: para saber que solo cambia la semilla hay que comparar el resto de la configuración. ${c.why}` };
  return { status: 'ok', why: 'Configuración idéntica salvo `seed`: la separación entre las dos curvas de un mismo lr mide la variabilidad entre semillas.' };
};

const judgeData = (p: Provenance): Verdict =>
  p.data
    ? { status: 'ok', why: 'La huella (sha256 del fichero o del manifiesto) identifica la versión exacta de los datos.' }
    : { status: 'none', why: '`train.parquet` se regeneró el miércoles con otro filtro. Sin huella no sabes cuál de las dos versiones se usó.' };

const judgeEnv = (p: Provenance): Verdict =>
  p.env
    ? { status: 'ok', why: 'El hash de `uv.lock` y las versiones fijan el entorno: `uv sync --frozen` lo reinstala.' }
    : { status: 'none', why: 'Sin `uv.lock` ni versiones, relanzar instala lo que haya hoy; una versión nueva de PyTorch puede cambiar núcleos y valores por defecto.' };

const judgeHw = (p: Provenance): Verdict =>
  p.hw
    ? { status: 'ok', why: 'GPU, driver y versión de CUDA y cuDNN registrados: se puede repetir en el mismo hardware o explicar una diferencia de rendimiento.' }
    : { status: 'none', why: 'Sin GPU ni driver no puedes saber si la diferencia viene de otro hardware: los núcleos y su orden de reducción cambian entre arquitecturas y versiones.' };

export const QUESTIONS: Question[] = [
  { id: 'code', text: '¿Qué código produjo cada curva?', needs: ['commit', 'tree'], judge: judgeCode },
  { id: 'hparams', text: '¿Con qué hiperparámetros, todos, se entrenó cada una?', needs: ['config', 'commit', 'tree'], judge: judgeConfig },
  { id: 'seeds', text: '¿Las dos curvas de cada lr difieren solo en la semilla?', needs: ['seed', 'config'], judge: judgeSeed },
  { id: 'data', text: '¿Con qué versión de los datos?', needs: ['data'], judge: judgeData },
  {
    id: 'rerun',
    text: '¿Puedo relanzarla y obtener un resultado estadísticamente equivalente?',
    needs: ['commit', 'tree', 'config', 'data', 'env'],
    judge: (p) => {
      const v = worst([judgeCode(p), judgeConfig(p), judgeData(p), judgeEnv(p)]);
      return v.status === 'ok' ? { status: 'ok', why: 'Código, configuración, datos y entorno identificados: otra ejecución dará una curva de la misma distribución.' } : v;
    },
  },
  {
    id: 'bits',
    text: '¿Y la misma curva bit a bit?',
    needs: ['commit', 'tree', 'config', 'data', 'env', 'seed', 'hw'],
    judge: (p) => {
      const v = worst([judgeCode(p), judgeConfig(p), judgeData(p), judgeEnv(p), p.seed ? { status: 'ok', why: '' } : { status: 'none', why: 'Sin semilla, cada relanzamiento muestrea otra inicialización y otro orden de lotes.' }, judgeHw(p)]);
      return v.status === 'ok'
        ? { status: 'ok', why: 'Todo identificado. Aun así, bit a bit exige además algoritmos deterministas en la GPU: la procedencia es necesaria, no suficiente.' }
        : v;
    },
  },
];

export const PROV_PRESETS: Record<'full' | 'usual' | 'name', { label: string; p: Provenance }> = {
  full: { label: 'Registro completo', p: { commit: true, tree: 'diff', config: 'resolved', seed: true, env: true, hw: true, data: true } },
  usual: { label: 'Lo habitual', p: { commit: true, tree: 'nodiff', config: 'cli', seed: false, env: false, hw: false, data: false } },
  name: { label: 'Solo el nombre del fichero', p: { commit: false, tree: 'clean', config: 'none', seed: false, env: false, hw: false, data: false } },
};

/** Curva de validación sintética de una ejecución (pasos en miles). */
export function valCurve(lr: number, seed: number, n = 41): [number, number][] {
  const fast = lr > 5e-4;
  const floor = fast ? 1.86 : 1.81;
  const tau = fast ? 2.2 : 4.6;
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const t = (20 * i) / (n - 1);
    const wob = 0.018 * Math.sin(0.9 * t + 1.7 * seed + (fast ? 0.6 : 0)) * Math.exp(-t / 14) + (seed ? 0.012 : -0.006) * (1 - Math.exp(-t / 3));
    pts.push([t, floor + 1.55 * Math.exp(-t / tau) + wob]);
  }
  return pts;
}

/* ------------------------------------------------------------------ */
/* Resolución de configuraciones                                       */
/* ------------------------------------------------------------------ */

export type Kind = 'int' | 'float' | 'bool' | 'str';
export type Value = number | boolean | string | null;
export type Mode = 'plain' | 'struct' | 'typed';
export type Origin = 'default' | 'group' | 'cli' | 'interp';

interface FieldSpec {
  kind: Kind;
  def: Value;
  /** interpolación al estilo de OmegaConf: ruta del valor del que depende */
  interp?: string;
}
type Spec = Record<string, FieldSpec>;

export const GROUPS: Record<string, Record<string, Spec>> = {
  model: {
    mlp: { name: { kind: 'str', def: 'mlp' }, width: { kind: 'int', def: 512 }, depth: { kind: 'int', def: 4 }, dropout: { kind: 'float', def: 0.1 } },
    transformer: {
      name: { kind: 'str', def: 'transformer' },
      d_model: { kind: 'int', def: 256 },
      n_layers: { kind: 'int', def: 6 },
      n_heads: { kind: 'int', def: 8 },
      dropout: { kind: 'float', def: 0.1 },
    },
  },
  data: {
    cifar10: { name: { kind: 'str', def: 'cifar10' }, batch_size: { kind: 'int', def: 128 }, augment: { kind: 'bool', def: true }, path: { kind: 'str', def: 'data/cifar10' } },
    shakespeare: { name: { kind: 'str', def: 'shakespeare' }, batch_size: { kind: 'int', def: 64 }, seq_len: { kind: 'int', def: 256 }, path: { kind: 'str', def: 'data/shakespeare.txt' } },
  },
  optim: {
    adamw: { name: { kind: 'str', def: 'adamw' }, lr: { kind: 'float', def: 1e-3 }, weight_decay: { kind: 'float', def: 0.1 } },
    sgd: { name: { kind: 'str', def: 'sgd' }, lr: { kind: 'float', def: 0.1 }, momentum: { kind: 'float', def: 0.9 }, nesterov: { kind: 'bool', def: true } },
  },
};
export const GROUP_DEFAULTS: Record<string, string> = { model: 'mlp', data: 'cifar10', optim: 'adamw' };
const ROOT: Spec = { seed: { kind: 'int', def: 0 }, steps: { kind: 'int', def: 20000 } };
const SCHED: Spec = { warmup: { kind: 'int', def: 500 }, max_lr: { kind: 'float', def: null, interp: 'optim.lr' } };
/** orden de presentación de las secciones */
const SECTIONS = ['seed', 'steps', 'model', 'data', 'optim', 'sched'];

export interface Leaf {
  path: string;
  value: Value;
  kind: Kind;
  /** tipo declarado en el esquema (null si la clave no está en el esquema) */
  declared: Kind | null;
  origin: Origin;
  source: string;
  /** problema latente: no impide arrancar, pero algo está mal */
  latent?: string;
}

export interface Issue {
  token: string;
  message: string;
}

export interface Resolved {
  leaves: Leaf[];
  groups: Record<string, string>;
  errors: Issue[];
  latent: Issue[];
  hash: string;
}

/** Inferencia de tipo de un valor de la línea de comandos, como la gramática de sobrescrituras de Hydra. */
export function inferValue(raw: string): { value: Value; kind: Kind } {
  const s = raw.trim();
  if (/^(["']).*\1$/.test(s)) return { value: s.slice(1, -1), kind: 'str' };
  if (/^[+-]?\d+$/.test(s)) return { value: parseInt(s, 10), kind: 'int' };
  if (/^[+-]?(\d+\.\d*|\.\d+|\d+)([eE][+-]?\d+)?$/.test(s)) return { value: parseFloat(s), kind: 'float' };
  if (/^(true|false)$/i.test(s)) return { value: s.toLowerCase() === 'true', kind: 'bool' };
  if (/^null$/i.test(s)) return { value: null, kind: 'str' };
  return { value: s, kind: 'str' };
}

/** Conversión estricta al tipo declarado; null si no es convertible. */
export function convert(raw: string, kind: Kind): Value | undefined {
  const v = inferValue(raw);
  if (kind === 'str') return typeof v.value === 'string' ? v.value : raw.trim();
  if (kind === 'int') return v.kind === 'int' ? v.value : undefined;
  if (kind === 'float') return v.kind === 'int' || v.kind === 'float' ? Number(v.value) : undefined;
  if (kind === 'bool') return v.kind === 'bool' ? v.value : undefined;
  return undefined;
}

function levenshtein(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

function suggest(path: string, known: string[]): string {
  let best = '';
  let bd = 3;
  for (const k of known) {
    const dd = levenshtein(path, k);
    if (dd < bd) {
      bd = dd;
      best = k;
    }
  }
  return best ? ` ¿Querías decir \`${best}\`?` : '';
}

/** FNV-1a de 32 bits en hexadecimal: una huella corta y estable (no criptográfica). */
export function fnv1a(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

export function fmtValue(v: Value, kind: Kind): string {
  if (v === null) return 'null';
  if (typeof v === 'string') return `'${v}'`;
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (kind === 'float' || !Number.isInteger(v)) {
    if (v !== 0 && (Math.abs(v) < 1e-2 || Math.abs(v) >= 1e5)) return v.toExponential().replace('e-', 'e-').replace('e+', 'e+');
    return Number.isInteger(v) ? v.toFixed(1) : String(v);
  }
  return String(v);
}

export function resolveConfig(cmd: string, mode: Mode): Resolved {
  const tokens = cmd.trim().split(/\s+/).filter(Boolean);
  const errors: Issue[] = [];
  const latent: Issue[] = [];
  const groups = { ...GROUP_DEFAULTS };

  // 1. elecciones de grupo (Hydra las aplica antes de componer)
  const rest: string[] = [];
  for (const t of tokens) {
    const m = /^([A-Za-z_]\w*)=([\w.-]+)$/.exec(t);
    if (m && m[1] in GROUPS) {
      if (m[2] in GROUPS[m[1]]) groups[m[1]] = m[2];
      else errors.push({ token: t, message: `El grupo \`${m[1]}\` no tiene la opción \`${m[2]}\`. Opciones: ${Object.keys(GROUPS[m[1]]).map((o) => `\`${o}\``).join(', ')}.` });
    } else rest.push(t);
  }

  // 2. composición: config.yaml + un fichero por grupo
  const leaves = new Map<string, Leaf>();
  const put = (path: string, f: FieldSpec, origin: Origin, source: string) => leaves.set(path, { path, value: f.def, kind: f.kind, declared: f.kind, origin, source });
  for (const [k, f] of Object.entries(ROOT)) put(k, f, 'default', 'config.yaml');
  for (const g of ['model', 'data', 'optim']) for (const [k, f] of Object.entries(GROUPS[g][groups[g]])) put(`${g}.${k}`, f, 'group', `${g}/${groups[g]}.yaml`);
  for (const [k, f] of Object.entries(SCHED)) put(`sched.${k}`, f, f.interp ? 'interp' : 'default', 'config.yaml');
  const interps = new Map<string, string>([['sched.max_lr', 'optim.lr']]);
  const known = () => [...leaves.keys()];
  const otherGroupHas = (path: string) => {
    const [g, k] = path.split('.');
    if (!(g in GROUPS) || !k) return '';
    const opts = Object.keys(GROUPS[g]).filter((o) => o !== groups[g] && k in GROUPS[g][o]);
    return opts.length ? ` La declara \`${g}/${opts[0]}\`, pero el grupo \`${g}\` es \`${groups[g]}\`.` : '';
  };

  // 3. sobrescrituras de valores, en orden
  for (const t of rest) {
    const m = /^(\+\+|\+|~)?([A-Za-z_][\w.]*)(?:=(.*))?$/.exec(t);
    if (!m || (m[1] !== '~' && m[3] === undefined)) {
      errors.push({ token: t, message: 'Sintaxis no reconocida: se espera `clave=valor`, `+clave=valor`, `++clave=valor` o `~clave`.' });
      continue;
    }
    const [, pre = '', path, raw = ''] = m;
    const exists = leaves.has(path);
    const isNode = !exists && known().some((k) => k.startsWith(`${path}.`));
    if (isNode) {
      errors.push({ token: t, message: `\`${path}\` es un nodo con hijos, no un valor; sobrescribe una de sus claves (\`${path}.…\`).` });
      continue;
    }
    if (pre === '~') {
      if (!exists) errors.push({ token: t, message: `No se puede borrar \`${path}\`: no existe.` });
      else if (mode === 'typed') errors.push({ token: t, message: `\`${path}\` es un campo del esquema: en una configuración tipada no se puede borrar.` });
      else {
        leaves.delete(path);
        interps.delete(path);
        latent.push({ token: t, message: `Se borra \`${path}\`: el código que la lea fallará (o usará otro valor por defecto) durante el entrenamiento.` });
      }
      continue;
    }
    if (!exists) {
      if (mode === 'typed') {
        errors.push({ token: t, message: `\`${path}\` no está en el esquema.${otherGroupHas(path) || suggest(path, known())}${pre ? ' Una dataclass no admite claves nuevas: hay que declararlas.' : ''}` });
        continue;
      }
      if (mode === 'struct' && !pre) {
        errors.push({ token: t, message: `\`${path}\` no existe.${otherGroupHas(path) || suggest(path, known())} Para añadirla a propósito, \`+${path}=${raw}\`.` });
        continue;
      }
      const v = mode === 'plain' ? { value: raw, kind: 'str' as Kind } : inferValue(raw);
      const hintTxt = otherGroupHas(path) || suggest(path, known());
      leaves.set(path, { path, value: v.value, kind: v.kind, declared: null, origin: 'cli', source: 'línea de comandos', latent: pre ? undefined : 'clave nueva: nadie la lee' });
      if (!pre) latent.push({ token: t, message: `\`${path}\` no existía y se ha creado en silencio.${hintTxt} El código seguirá leyendo el valor de siempre.` });
      continue;
    }
    if (pre === '+' && mode !== 'plain') {
      errors.push({ token: t, message: `\`${path}\` ya existe: \`+\` solo añade claves nuevas. Usa \`${path}=${raw}\` (o \`++\` para «añadir o sobrescribir»).` });
      continue;
    }
    const leaf = leaves.get(path)!;
    const declared = leaf.declared;
    interps.delete(path);
    if (mode === 'typed' && declared) {
      const v = convert(raw, declared);
      if (v === undefined) {
        errors.push({ token: t, message: `\`${path}\` es \`${declared}\` y \`${raw}\` no se puede convertir a \`${declared}\`.` });
        continue;
      }
      leaves.set(path, { ...leaf, value: v, kind: declared, origin: 'cli', source: 'línea de comandos', latent: undefined });
      continue;
    }
    const v = mode === 'plain' ? { value: raw as Value, kind: 'str' as Kind } : inferValue(raw);
    let lat: string | undefined;
    if (declared && v.kind !== declared && !(declared === 'float' && v.kind === 'int')) {
      lat = `es ${v.kind}, se esperaba ${declared}`;
      latent.push({ token: t, message: `\`${path}\` queda como \`${v.kind}\` ${fmtValue(v.value, v.kind)} y el código espera \`${declared}\`: el fallo, si llega, llegará al usarla.` });
    }
    leaves.set(path, { ...leaf, value: v.value, kind: v.kind, origin: 'cli', source: 'línea de comandos', latent: lat });
  }

  // 4. interpolaciones
  for (const [path, from] of interps) {
    const src = leaves.get(from);
    const leaf = leaves.get(path);
    if (!leaf) continue;
    if (!src) {
      errors.push({ token: path, message: `\`${path}\` = \${${from}}, pero \`${from}\` no existe.` });
      continue;
    }
    leaves.set(path, { ...leaf, value: src.value, kind: src.kind, origin: 'interp', source: `\${${from}}`, latent: src.latent && src.kind !== leaf.declared ? `es ${src.kind}, se esperaba ${leaf.declared}` : undefined });
  }

  const ordered = [...leaves.values()].sort((a, b) => {
    const sa = SECTIONS.indexOf(a.path.split('.')[0]);
    const sb = SECTIONS.indexOf(b.path.split('.')[0]);
    return (sa < 0 ? 99 : sa) - (sb < 0 ? 99 : sb);
  });
  const canonical = JSON.stringify(ordered.map((l) => [l.path, l.value]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))));
  return { leaves: ordered, groups, errors, latent, hash: fnv1a(canonical) };
}

/* ------------------------------------------------------------------ */
/* Coste del registro: simulador de CPU, cola de GPU y escritor        */
/* ------------------------------------------------------------------ */

export type ModelSize = 'small' | 'medium' | 'large';
export const MODELS: Record<ModelSize, { label: string; P: number; tensors: number; g: number; c: number }> = {
  small: { label: '5 M', P: 5e6, tensors: 40, g: 8, c: 6 },
  medium: { label: '25 M', P: 25e6, tensors: 100, g: 30, c: 7 },
  large: { label: '100 M', P: 100e6, tensors: 200, g: 110, c: 9 },
};

/** Costes medidos en una RTX 4060 Laptop con Windows, PyTorch 2.11 y tensorboard 2.21 sin TensorFlow (ms y bytes). */
export const COST = {
  item: 0.013, // un .item() con la GPU ya parada
  tolist: 0.018, // .tolist() de un tensor de 8 valores
  stackCpu: 0.01, // lanzar torch.stack o la suma acumulada
  stackGpu: 0.005,
  tbMain: 0.04, // add_scalar en el hilo principal, sin contrapresión
  tbWriter: 0.3, // trabajo del hilo escritor por evento (reabre el fichero en cada registro)
  tbQueue: 10, // max_queue por defecto de SummaryWriter
  jsonlLine: 0.015,
  scalarBytesTB: 49,
  jsonlBase: 18,
  jsonlPerMetric: 32,
  histPerParam: 26.2e-6, // np.histogram (25 ns) más copia a la CPU (1.2 ns) por parámetro
  histBytes: 9978, // por tensor, con bins='tensorflow'
  imgEncode: 35, // add_image de una rejilla de 256×128 (PNG)
  imgBytes: 98623, // con ruido: cota superior
  imgGenFrac: 0.3, // generar las muestras: 0.3 pasos de GPU (supuesto)
  prepFrac: 0.1, // fracción del tiempo de CPU antes del primer núcleo del paso
  kernels: 120, // núcleos por paso
};

export interface LogCfg {
  model: ModelSize;
  scalars: boolean;
  nScalars: number;
  scalarEvery: number;
  scalarMode: 'item' | 'acc';
  writer: 'tb' | 'jsonl';
  hist: boolean;
  histEvery: number;
  img: boolean;
  imgEvery: number;
  /** max_queue de SummaryWriter */
  maxQueue?: number;
}

export type SegKind = 'launch' | 'wait' | 'scalar' | 'hist' | 'img' | 'block' | 'kernel' | 'gen';
export interface Seg {
  lane: 'cpu' | 'gpu';
  t0: number;
  t1: number;
  kind: SegKind;
  util?: number;
}

export interface SimResult {
  total: number;
  syncs: number;
  bytes: number;
  events: number;
  blockedMs: number;
  segs: Seg[];
  windowStart: number;
  windowEnd: number;
}

/**
 * Simula N pasos. Cada paso: trabajo de CPU previo (lote, zero_grad), luego K núcleos iguales; la CPU tarda a en lanzar
 * cada uno y la GPU b en ejecutarlo, en orden. Sin sincronizaciones la CPU se adelanta a la GPU; una sincronización
 * la obliga a esperar a que la cola se vacíe, y el trabajo de CPU que viene después deja la GPU parada (la burbuja).
 * El escritor de TensorBoard es un hilo con una cola de max_queue eventos: si se llena, el hilo principal espera.
 * El fin de K núcleos se calcula en forma cerrada: G_K = max(G + K b, C + a + K b, C + K a + b).
 */
export function simulate(cfg: LogCfg, N = 100000, window?: { step: number; before: number; after: number }): SimResult {
  const M = MODELS[cfg.model];
  const K = COST.kernels;
  const p = COST.prepFrac * M.c;
  const a = (M.c - p) / K;
  const b = M.g / K;
  let C = 0;
  let G = 0;
  let W = 0;
  let syncs = 0;
  let bytes = 0;
  let events = 0;
  let blockedMs = 0;
  const segs: Seg[] = [];
  const w0 = window ? window.step - window.before : -1;
  const w1 = window ? window.step + window.after : -1;
  let rec = false;
  let windowStart = 0;
  let windowEnd = 0;
  const cpu = (dt: number, kind: SegKind) => {
    if (rec && dt > 0) segs.push({ lane: 'cpu', t0: C, t1: C + dt, kind });
    C += dt;
  };
  const sync = () => {
    syncs++;
    if (G > C) {
      if (rec) segs.push({ lane: 'cpu', t0: C, t1: G, kind: 'wait' });
      C = G;
    }
  };
  const gpu = (dt: number, kind: SegKind) => {
    const s = Math.max(G, C);
    if (rec) segs.push({ lane: 'gpu', t0: s, t1: s + dt, kind });
    G = s + dt;
  };
  const queue = cfg.maxQueue ?? COST.tbQueue;
  /** n eventos al escritor de TensorBoard: coste en el hilo principal y cola de como mucho max_queue pendientes. */
  const enqueue = (n: number, service: number, kind: SegKind) => {
    events += n;
    const cap = queue * service;
    const t0 = C;
    let blocked = 0;
    const m0 = COST.tbMain;
    let i = 0;
    while (i < n) {
      if (service > m0 && W >= C + m0) {
        // forma cerrada para los r eventos restantes: el escritor va por delante y cada evento le añade
        // service mientras la CPU avanza m0; el primero que encuentra la cola llena es jb, y desde él
        // todos se bloquean y la CPU avanza exactamente service por evento
        const r = n - i;
        const jb = Math.max(1, Math.floor((cap - W + C + service) / (service - m0)) + 1);
        if (jb > r) {
          C += r * m0;
          W += r * service;
        } else {
          C += (jb - 1) * m0 + m0;
          W += (jb - 1) * service;
          blocked += W - C - cap;
          C = W - cap;
          W += service;
          blocked += (r - jb) * (service - m0);
          C += (r - jb) * service;
          W += (r - jb) * service;
        }
        break;
      }
      C += m0;
      if (W - C > cap) {
        blocked += W - C - cap;
        C = W - cap;
      }
      W = Math.max(W, C) + service;
      i++;
    }
    blockedMs += blocked;
    if (rec) {
      segs.push({ lane: 'cpu', t0, t1: C - blocked, kind });
      if (blocked > 0) segs.push({ lane: 'cpu', t0: C - blocked, t1: C, kind: 'block' });
    }
  };
  for (let s = 1; s <= N; s++) {
    rec = !!window && s >= w0 && s <= w1;
    if (rec && s === w0) windowStart = C;
    // un paso de entrenamiento
    cpu(p, 'launch');
    const C0 = C;
    const Gs = Math.max(G, C0 + a);
    const GK = Math.max(G + K * b, C0 + a + K * b, C0 + K * a + b);
    if (rec) {
      segs.push({ lane: 'cpu', t0: C0, t1: C0 + K * a, kind: 'launch' });
      segs.push({ lane: 'gpu', t0: Gs, t1: GK, kind: 'kernel', util: Math.min(1, (K * b) / Math.max(1e-9, GK - Gs)) });
    }
    C = C0 + K * a;
    G = GK;
    // escalares
    if (cfg.scalars) {
      const m = cfg.nScalars;
      if (cfg.scalarMode === 'acc') {
        cpu(COST.stackCpu, 'scalar');
        gpu(COST.stackGpu, 'kernel');
      }
      if (s % cfg.scalarEvery === 0) {
        // con .item() por métrica, la primera vacía la cola y las demás encuentran la GPU parada
        sync();
        if (cfg.scalarMode === 'item') {
          syncs += m - 1;
          cpu(m * COST.item, 'scalar');
        } else cpu(COST.tolist, 'scalar');
        if (cfg.writer === 'tb') {
          enqueue(m, COST.tbWriter, 'scalar');
          bytes += m * COST.scalarBytesTB;
        } else {
          events++;
          cpu(COST.jsonlLine, 'scalar');
          bytes += COST.jsonlBase + COST.jsonlPerMetric * m;
        }
      }
    }
    if (cfg.hist && s % cfg.histEvery === 0) {
      sync();
      cpu(M.P * COST.histPerParam, 'hist');
      enqueue(M.tensors, COST.tbWriter, 'hist');
      bytes += M.tensors * COST.histBytes;
    }
    if (cfg.img && s % cfg.imgEvery === 0) {
      gpu(COST.imgGenFrac * M.g, 'gen');
      sync();
      cpu(COST.imgEncode, 'img');
      enqueue(1, 1, 'img');
      bytes += COST.imgBytes;
    }
    if (rec && s === w1) windowEnd = Math.max(C, G);
  }
  return { total: Math.max(C, G), syncs, bytes, events, blockedMs, segs, windowStart, windowEnd };
}
