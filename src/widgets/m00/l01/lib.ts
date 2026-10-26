/*
  Utilidades compartidas por los interactivos de m00-l01 (entornos reproducibles, resolución de dependencias y la
  pila CUDA). Versiones y especificadores al estilo PEP 440 (subconjunto), un resolvedor de juguete con traza para
  animarlo, el modelo de compatibilidad driver / wheel / GPU y piezas visuales comunes.
*/
import { createElement, useEffect, useState, type CSSProperties, type ReactNode } from 'react';

/* ------------------------------------------------------------------ */
/* Ganchos                                                             */
/* ------------------------------------------------------------------ */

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

/* ------------------------------------------------------------------ */
/* Estados y colores                                                   */
/* ------------------------------------------------------------------ */

export type Status = 'ok' | 'warn' | 'bad' | 'idle';

export const STATUS_COLOR: Record<Status, string> = {
  ok: 'var(--status-good)',
  warn: 'var(--status-warning)',
  bad: 'var(--status-critical)',
  idle: 'var(--ink-3)',
};

/** Relleno suave de un color (para fondos de tarjetas y chips). */
export const soft = (color: string, pct = 14) => `color-mix(in srgb, ${color} ${pct}%, transparent)`;

export const mono: CSSProperties = {
  fontFamily: 'var(--font-mono)',
  fontSize: '0.78rem',
  fontVariantNumeric: 'tabular-nums',
  fontVariantLigatures: 'none',
  fontFeatureSettings: '"liga" 0, "calt" 0',
};

/** Pastilla de estado con punto de color. */
export function StatusPill({ status, children }: { status: Status; children: ReactNode }) {
  const c = STATUS_COLOR[status];
  return createElement(
    'span',
    {
      style: {
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.35rem',
        padding: '0.1rem 0.5rem',
        borderRadius: 999,
        background: soft(c, 16),
        color: 'var(--ink)',
        font: '600 0.72rem var(--font-sans)',
        whiteSpace: 'nowrap',
      } as CSSProperties,
    },
    createElement('span', { 'aria-hidden': true, style: { width: 7, height: 7, borderRadius: 999, background: c, flex: 'none' } }),
    children,
  );
}

/* ------------------------------------------------------------------ */
/* Versiones y especificadores (subconjunto de PEP 440)                */
/* ------------------------------------------------------------------ */

export type Version = number[];

export const parseVersion = (s: string): Version => s.split('.').map((p) => Number(p));

export function cmpVersion(a: Version, b: Version): number {
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d !== 0) return d < 0 ? -1 : 1;
  }
  return 0;
}

/** ¿Cumple `v` una cláusula como ">=1.24", "<2", "==1.6", "!=2.0", "~=1.4"? */
function clause(v: Version, c: string): boolean {
  const m = /^(~=|==|!=|>=|<=|>|<)\s*([0-9.]+)$/.exec(c.trim());
  if (!m) return true;
  const [, op, raw] = m;
  const w = parseVersion(raw);
  const d = cmpVersion(v, w);
  switch (op) {
    case '>=':
      return d >= 0;
    case '<=':
      return d <= 0;
    case '>':
      return d > 0;
    case '<':
      return d < 0;
    case '==':
      return d === 0;
    case '!=':
      return d !== 0;
    case '~=': {
      // ~=X.Y equivale a >=X.Y, ==X.*
      const prefix = w.slice(0, Math.max(1, w.length - 1));
      return d >= 0 && prefix.every((p, i) => (v[i] ?? 0) === p);
    }
  }
  return true;
}

/** Un especificador es una lista de cláusulas separadas por comas; la cadena vacía no restringe. */
export function satisfies(version: string, spec: string): boolean {
  if (!spec.trim()) return true;
  const v = parseVersion(version);
  return spec.split(',').every((c) => clause(v, c));
}

/* ------------------------------------------------------------------ */
/* Resolvedor de juguete con traza                                     */
/* ------------------------------------------------------------------ */

export interface Release {
  version: string;
  /** dependencias: nombre del paquete → especificador */
  deps: Record<string, string>;
  /** mes de publicación (1 = enero); para simular un índice que cambia con el tiempo */
  month: number;
}

export type Index = Record<string, Release[]>;

export interface Requirement {
  pkg: string;
  spec: string;
  /** quién la impone: "raíz" o "vizlib 1.6" */
  from: string;
}

export type TraceEvent =
  | { kind: 'try'; pkg: string; version: string; depth: number }
  | { kind: 'reject'; pkg: string; version: string; reason: string; depth: number }
  | { kind: 'choose'; pkg: string; version: string; depth: number; adds: Requirement[] }
  | { kind: 'exhausted'; pkg: string; depth: number }
  | { kind: 'undo'; pkg: string; version: string; depth: number }
  | { kind: 'done'; assignment: Record<string, string> }
  | { kind: 'fail'; conflicts: string[] };

export interface ResolveResult {
  trace: TraceEvent[];
  assignment: Record<string, string> | null;
  tried: number;
  backtracks: number;
  conflicts: string[];
}

const fmtReq = (r: Requirement) => `${r.from} exige ${r.pkg}${r.spec || ' (cualquiera)'}`;

/**
 * Búsqueda en profundidad con retroceso cronológico: decide los paquetes en el orden en que se descubren y prueba
 * sus versiones de la más nueva a la más antigua. Una versión se descarta si viola alguna restricción ya impuesta o
 * si alguna de sus dependencias contradice una versión ya elegida. Registra cada paso para poder animarlo.
 * `available(pkg)` devuelve las versiones candidatas (ya filtradas por fecha y, si se usa un lockfile, por él).
 */
export function resolveTrace(root: Requirement[], available: (pkg: string) => Release[], maxEvents = 4000): ResolveResult {
  const trace: TraceEvent[] = [];
  let tried = 0;
  let backtracks = 0;
  const conflicts = new Set<string>();
  const chosen: Record<string, string> = {};
  const reqs: Requirement[] = [...root];
  const order: string[] = [];
  for (const r of root) if (!order.includes(r.pkg)) order.push(r.pkg);

  const solve = (depth: number): boolean => {
    if (trace.length > maxEvents) return false;
    const pkg = order.find((p) => !(p in chosen));
    if (!pkg) return true;
    for (const rel of available(pkg)) {
      tried++;
      trace.push({ kind: 'try', pkg, version: rel.version, depth });
      const violated = reqs.find((r) => r.pkg === pkg && !satisfies(rel.version, r.spec));
      if (violated) {
        const reason = fmtReq(violated);
        conflicts.add(reason);
        trace.push({ kind: 'reject', pkg, version: rel.version, reason, depth });
        continue;
      }
      const clash = Object.entries(rel.deps).find(([d, s]) => d in chosen && !satisfies(chosen[d], s));
      if (clash) {
        const reason = `${pkg} ${rel.version} exige ${clash[0]}${clash[1]}, pero ya se eligió ${clash[0]} ${chosen[clash[0]]}`;
        conflicts.add(`${pkg} ${rel.version} exige ${clash[0]}${clash[1]}`);
        trace.push({ kind: 'reject', pkg, version: rel.version, reason, depth });
        continue;
      }
      const adds: Requirement[] = Object.entries(rel.deps).map(([d, s]) => ({ pkg: d, spec: s, from: `${pkg} ${rel.version}` }));
      const orderLen = order.length;
      chosen[pkg] = rel.version;
      reqs.push(...adds);
      for (const a of adds) if (!order.includes(a.pkg)) order.push(a.pkg);
      trace.push({ kind: 'choose', pkg, version: rel.version, depth, adds });
      if (solve(depth + 1)) return true;
      // deshacer
      delete chosen[pkg];
      reqs.splice(reqs.length - adds.length, adds.length);
      order.splice(orderLen);
      backtracks++;
      trace.push({ kind: 'undo', pkg, version: rel.version, depth });
    }
    trace.push({ kind: 'exhausted', pkg, depth });
    return false;
  };

  const ok = solve(0);
  if (ok) {
    trace.push({ kind: 'done', assignment: { ...chosen } });
    return { trace, assignment: { ...chosen }, tried, backtracks, conflicts: [] };
  }
  const list = [...conflicts];
  trace.push({ kind: 'fail', conflicts: list });
  return { trace, assignment: null, tried, backtracks, conflicts: list };
}

/** Estado del tablero tras aplicar los `n` primeros eventos de la traza. */
export interface BoardState {
  chosen: Record<string, string>;
  /** versiones descartadas en el intento en curso, con el motivo */
  rejected: Record<string, Record<string, string>>;
  trying: { pkg: string; version: string } | null;
  last: TraceEvent | null;
  tried: number;
  backtracks: number;
  reqs: Requirement[];
  /** decisiones vigentes, en orden */
  stack: { pkg: string; version: string }[];
}

export function boardAt(root: Requirement[], trace: TraceEvent[], n: number): BoardState {
  const chosen: Record<string, string> = {};
  const rejected: Record<string, Record<string, string>> = {};
  let trying: BoardState['trying'] = null;
  let tried = 0;
  let backtracks = 0;
  const reqs: Requirement[] = [...root];
  const added: Requirement[][] = [];
  const stack: { pkg: string; version: string }[] = [];
  for (let i = 0; i < n && i < trace.length; i++) {
    const e = trace[i];
    if (e.kind === 'try') {
      tried++;
      trying = { pkg: e.pkg, version: e.version };
    } else if (e.kind === 'reject') {
      (rejected[e.pkg] ??= {})[e.version] = e.reason;
      trying = null;
    } else if (e.kind === 'choose') {
      chosen[e.pkg] = e.version;
      reqs.push(...e.adds);
      added.push(e.adds);
      stack.push({ pkg: e.pkg, version: e.version });
      trying = null;
      // al elegir un paquete, los descartes de paquetes que aún no se han decidido dejan de ser válidos
      for (const p of Object.keys(rejected)) if (!(p in chosen)) delete rejected[p];
    } else if (e.kind === 'undo') {
      delete chosen[e.pkg];
      stack.pop();
      const a = added.pop() ?? [];
      reqs.splice(reqs.length - a.length, a.length);
      backtracks++;
      trying = null;
      for (const p of Object.keys(rejected)) if (p !== e.pkg && !(p in chosen)) delete rejected[p];
      (rejected[e.pkg] ??= {})[e.version] = 'su subárbol no tiene solución: se deshace';
    } else if (e.kind === 'exhausted') {
      trying = null;
    }
  }
  return { chosen, rejected, trying, last: n > 0 ? trace[Math.min(n, trace.length) - 1] : null, tried, backtracks, reqs, stack };
}

/* ------------------------------------------------------------------ */
/* Pila CUDA: driver, wheel y GPU                                      */
/* ------------------------------------------------------------------ */

export interface Driver {
  id: string;
  /** versión del driver de Windows */
  version: string;
  /** versión de CUDA más alta que soporta (la que imprime nvidia-smi) */
  cuda: string;
  note: string;
}

/** Mínimos de Windows de la tabla 4 de las notas de la versión del CUDA Toolkit (NVIDIA); 596.49 medido en el portátil del curso. */
export const DRIVERS: Driver[] = [
  { id: '520', version: '520.06', cuda: '11.8', note: 'mínimo de CUDA 11.8' },
  { id: '527', version: '527.41', cuda: '12.0', note: 'mínimo de CUDA 12.0' },
  { id: '551', version: '551.61', cuda: '12.4', note: 'mínimo de CUDA 12.4' },
  { id: '560', version: '560.76', cuda: '12.6', note: 'mínimo de CUDA 12.6' },
  { id: '570', version: '570.65', cuda: '12.8', note: 'mínimo de CUDA 12.8' },
  { id: '576', version: '576.02', cuda: '12.9', note: 'mínimo de CUDA 12.9' },
  { id: '596', version: '596.49', cuda: '13.2', note: 'el del portátil del curso' },
];

export interface Wheel {
  id: string;
  label: string;
  /** null = wheel solo CPU */
  cuda: string | null;
  /** arquitecturas con código máquina (SASS) incluido, como compute capability ×10 */
  sm: number[];
  index: string;
}

/** Matriz de soporte de PyTorch 2.11 (RFC pytorch/pytorch#172663); cu128 comprobada con torch.cuda.get_arch_list(). */
export const WHEELS: Wheel[] = [
  { id: 'cpu', label: 'torch 2.11 (solo CPU)', cuda: null, sm: [], index: 'PyPI en Windows, o /whl/cpu' },
  { id: 'cu126', label: 'torch 2.11+cu126', cuda: '12.6', sm: [50, 60, 70, 75, 80, 86, 90], index: 'download.pytorch.org/whl/cu126' },
  { id: 'cu128', label: 'torch 2.11+cu128', cuda: '12.8', sm: [75, 80, 86, 90, 100, 120], index: 'download.pytorch.org/whl/cu128' },
  { id: 'cu130', label: 'torch 2.11+cu130', cuda: '13.0', sm: [75, 80, 86, 90, 100, 120], index: 'download.pytorch.org/whl/cu130' },
];

export interface Gpu {
  id: string;
  name: string;
  /** compute capability ×10; 0 = sin GPU NVIDIA */
  cc: number;
  arch: string;
  /** última rama del driver que soporta la GPU (R580 para Maxwell, Pascal y Volta); undefined = sin límite */
  lastBranch?: number;
}

export const GPUS: Gpu[] = [
  { id: 'none', name: 'Sin GPU NVIDIA', cc: 0, arch: '' },
  { id: '1080', name: 'GTX 1080', cc: 61, arch: 'Pascal', lastBranch: 580 },
  { id: 'v100', name: 'Tesla V100', cc: 70, arch: 'Volta', lastBranch: 580 },
  { id: '2080', name: 'RTX 2080', cc: 75, arch: 'Turing' },
  { id: '3090', name: 'RTX 3090', cc: 86, arch: 'Ampere' },
  { id: '4060', name: 'RTX 4060 Laptop', cc: 89, arch: 'Ada Lovelace' },
  { id: 'h100', name: 'H100', cc: 90, arch: 'Hopper' },
  { id: '5090', name: 'RTX 5090', cc: 120, arch: 'Blackwell' },
];

export const ccStr = (cc: number) => `${Math.floor(cc / 10)}.${cc % 10}`;

/** Rama del driver (R580, R595...): la versión mayor redondeada a múltiplo de 5. */
export const driverBranch = (d: Driver) => Math.floor(Number(d.version.split('.')[0]) / 5) * 5;

/** ¿Reconoce este driver la GPU? Las ramas posteriores a la R580 ya no soportan Maxwell, Pascal ni Volta. */
export const driverSupportsGpu = (d: Driver, g: Gpu) => g.lastBranch === undefined || driverBranch(d) <= g.lastBranch;

/**
 * Código máquina que usará la GPU: el sm de mayor versión con la misma versión mayor y menor o igual versión menor
 * (los cubin son compatibles hacia delante solo dentro de una misma versión mayor). null si no hay ninguno.
 */
export function pickSass(sm: number[], cc: number): number | null {
  const ok = sm.filter((s) => Math.floor(s / 10) === Math.floor(cc / 10) && s % 10 <= cc % 10);
  return ok.length ? Math.max(...ok) : null;
}

/** Mínimo de driver (rama) para la compatibilidad de versión menor de cada versión mayor de CUDA. */
export const MINOR_COMPAT_MIN: Record<string, number> = { '11': 450, '12': 525, '13': 580 };

export function driverVsRuntime(d: Driver, wheelCuda: string): Status {
  if (cmpVersion(parseVersion(d.cuda), parseVersion(wheelCuda)) >= 0) return 'ok';
  const major = wheelCuda.split('.')[0];
  const dMajor = d.cuda.split('.')[0];
  if (major === dMajor && Number(d.version.split('.')[0]) >= (MINOR_COMPAT_MIN[major] ?? Infinity)) return 'warn';
  return 'bad';
}
