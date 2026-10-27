/*
  Utilidades compartidas por los interactivos de m00-l23 (anatomía de un proyecto de investigación y git).
  - Formato numérico con signo menos tipográfico, ganchos de tamaño.
  - Aleatoriedad determinista: normales que dependen solo de una tupla de enteros (semilla, commit, repetición),
    para modelar una «semilla fija» que da siempre el mismo valor en el mismo commit.
  - Modelo de bisección sobre un historial lineal de 64 commits con una regresión en un punto desconocido:
    medida ruidosa de la métrica, máquina de estados de git bisect (good, bad, skip) y simulación de Monte Carlo
    de la probabilidad de señalar al culpable correcto, con su valor teórico exacto en el caso gaussiano.
  La parte numérica no importa nada del kit, para poder probarla aparte con Node.
*/
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

/* ------------------------------------------------------------------ */
/* Formato y tamaño                                                    */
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

/** Coordenada de píxel redondeada a centésimas (evita discrepancias de hidratación). */
export const px = (x: number) => Math.round(x * 100) / 100;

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

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** Ancho en píxeles del elemento referenciado (se actualiza al redimensionar). */
export function useWidth<T extends HTMLElement>(initial = 640): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(initial);
  useIsoLayoutEffect(() => {
    if (!ref.current || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((e) => setW(Math.max(240, Math.round(e[0].contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/* ------------------------------------------------------------------ */
/* Aleatoriedad determinista                                           */
/* ------------------------------------------------------------------ */

/** Mezcla una tupla de enteros en una semilla de 32 bits (FNV-1a más el finalizador de MurmurHash3). */
export function hashSeed(...parts: number[]): number {
  let h = 2166136261 >>> 0;
  for (const p of parts) {
    h = Math.imul(h ^ (p >>> 0), 16777619) >>> 0;
    h = Math.imul(h ^ ((p / 4294967296) >>> 0), 16777619) >>> 0;
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

/** mulberry32: uniforme en [0, 1). */
export function makeRng(seed: number) {
  let a = seed >>> 0;
  const u = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { u };
}

/** Normal estándar que depende solo de la tupla: la misma tupla da siempre el mismo valor. */
export function gauss(...parts: number[]): number {
  const r = makeRng(hashSeed(...parts));
  let x = r.u();
  while (x === 0) x = r.u();
  return Math.sqrt(-2 * Math.log(x)) * Math.cos(2 * Math.PI * r.u());
}

/** Hash corto de commit (7 hexadecimales) estable para cada índice. */
export const shortHash = (i: number, salt = 23) => hashSeed(salt, i).toString(16).padStart(8, '0').slice(0, 7);

/** Función de distribución de la normal estándar (Abramowitz y Stegun 7.1.26, error < 1.5e-7). */
export function Phi(x: number): number {
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
  return x >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}

/* ------------------------------------------------------------------ */
/* Modelo de bisección                                                 */
/* ------------------------------------------------------------------ */

/** Commits del historial: el 0 es el último bueno conocido y el NC − 1 (HEAD) el primero malo conocido. */
export const NC = 64;
/** Precisión de validación (%) antes y después de la regresión. */
export const MU_GOOD = 92.0;
export const DELTA = 0.6;
export const MU_BAD = MU_GOOD - DELTA;

export type NoiseMode = 'exact' | 'random' | 'fixed' | 'seeds';

export interface EvalCfg {
  mode: NoiseMode;
  /** desviación típica de una evaluación, en puntos */
  sigma: number;
  /** repeticiones promediadas (semillas aleatorias) o número de semillas fijas */
  reps: number;
  /** fracción del ruido común a todos los commits evaluados con la misma semilla */
  rho: number;
}

export interface HistorySpec {
  seed: number;
  culprit: number;
  broken: boolean[];
}

/** Historial con el culpable en 1..NC−1 y, si se pide, cuatro commits que no se pueden evaluar. */
export function makeHistory(seed: number, withBroken: boolean): HistorySpec {
  const r = makeRng(hashSeed(seed, 911));
  const culprit = 1 + Math.floor(r.u() * (NC - 1));
  const broken = Array(NC).fill(false) as boolean[];
  if (withBroken) {
    // a veces uno pegado al culpable, que es donde más estorba, y tres al azar
    if (r.u() < 0.4) {
      const near = culprit + (r.u() < 0.5 ? -1 : 1);
      if (near > 0 && near < NC - 1) broken[near] = true;
    }
    let k = 0;
    while (k < 3) {
      const i = 1 + Math.floor(r.u() * (NC - 2));
      if (i !== culprit && !broken[i]) {
        broken[i] = true;
        k++;
      }
    }
  }
  return { seed, culprit, broken };
}

export const trueLevel = (h: HistorySpec, i: number) => (i >= h.culprit ? MU_BAD : MU_GOOD);

/**
  Una evaluación del commit i. `counter` distingue evaluaciones sucesivas cuando la semilla es aleatoria.
  - exact: la métrica sin ruido.
  - random: media de `reps` evaluaciones con semillas nuevas, independientes entre sí y entre commits.
  - fixed: una semilla fija; ruido = ρ·(parte común a todos los commits) + √(1 − ρ²)·(parte propia del commit).
    Repetir la evaluación devuelve exactamente el mismo número.
  - seeds: media de `reps` semillas fijas (0, 1, ..., reps − 1), cada una con la estructura anterior.
*/
export function measure(h: HistorySpec, i: number, cfg: EvalCfg, counter: number): number {
  const mu = trueLevel(h, i);
  const { mode, sigma, rho } = cfg;
  if (mode === 'exact' || sigma === 0) return mu;
  const reps = Math.max(1, Math.round(cfg.reps));
  const idio = Math.sqrt(Math.max(0, 1 - rho * rho));
  if (mode === 'random') {
    let s = 0;
    for (let k = 0; k < reps; k++) s += gauss(h.seed, 7, counter, k);
    return mu + (sigma * s) / reps;
  }
  const nSeeds = mode === 'fixed' ? 1 : reps;
  let s = 0;
  for (let k = 0; k < nSeeds; k++) s += rho * gauss(h.seed, 1, k) + idio * gauss(h.seed, 2, i, k);
  return mu + (sigma * s) / nSeeds;
}

/** Número de ejecuciones del script de evaluación que cuesta una medida. */
export const runsPerMeasure = (cfg: EvalCfg) => (cfg.mode === 'exact' || cfg.mode === 'fixed' ? 1 : Math.max(1, Math.round(cfg.reps)));

export type Verdict = 'good' | 'bad' | 'skip';

export interface BisectStep {
  commit: number;
  value: number | null;
  verdict: Verdict;
}

export interface BisectState {
  lo: number; // último bueno conocido
  hi: number; // primer malo conocido
  skipped: boolean[];
  log: BisectStep[];
}

export const initState = (): BisectState => ({ lo: 0, hi: NC - 1, skipped: Array(NC).fill(false) as boolean[], log: [] });

/** Commit que propone git bisect: el del medio del intervalo, o el más cercano a él que no se haya omitido. */
export function proposal(s: BisectState): number | null {
  if (s.hi - s.lo <= 1) return null;
  const mid = Math.floor((s.lo + s.hi) / 2);
  for (let d = 0; d < NC; d++) {
    for (const c of [mid - d, mid + d]) {
      if (c > s.lo && c < s.hi && !s.skipped[c]) return c;
    }
  }
  return null;
}

export function applyStep(s: BisectState, step: BisectStep): BisectState {
  const log = [...s.log, step];
  if (step.verdict === 'skip') {
    const skipped = [...s.skipped];
    skipped[step.commit] = true;
    return { ...s, skipped, log };
  }
  if (step.verdict === 'good') return { ...s, lo: Math.max(s.lo, step.commit), log };
  return { ...s, hi: Math.min(s.hi, step.commit), log };
}

export type Outcome = { kind: 'found'; commit: number } | { kind: 'ambiguous'; candidates: number[] } | null;

export function outcome(s: BisectState): Outcome {
  if (s.hi - s.lo <= 1) return { kind: 'found', commit: s.hi };
  if (proposal(s) === null) {
    const c: number[] = [];
    for (let i = s.lo + 1; i <= s.hi; i++) c.push(i);
    return { kind: 'ambiguous', candidates: c };
  }
  return null;
}

/** Decisión automática de un script de git bisect run: 125 si no se puede evaluar; si no, comparar con el umbral. */
export const autoVerdict = (h: HistorySpec, value: number | null, tau: number): Verdict => (value === null ? 'skip' : value >= tau ? 'good' : 'bad');

/** Umbral calibrado: punto medio de las medidas de los dos extremos con la misma configuración. */
export function calibratedTau(h: HistorySpec, cfg: EvalCfg): { tau: number; m0: number; m1: number } {
  const m0 = measure(h, 0, cfg, 1_000_000);
  const m1 = measure(h, NC - 1, cfg, 1_000_001);
  return { tau: (m0 + m1) / 2, m0, m1 };
}

/** Recorre una bisección automática completa. */
export function runBisect(h: HistorySpec, cfg: EvalCfg, tau: number, counter0 = 0): { state: BisectState; out: Outcome; counter: number } {
  let s = initState();
  let counter = counter0;
  for (let guard = 0; guard < 4 * NC; guard++) {
    const c = proposal(s);
    if (c === null) break;
    const value = h.broken[c] ? null : measure(h, c, cfg, counter++);
    s = applyStep(s, { commit: c, value, verdict: autoVerdict(h, value, tau) });
  }
  return { state: s, out: outcome(s), counter };
}

export interface McResult {
  success: number;
  ambiguous: number;
  meanSteps: number;
  meanRuns: number;
}

/** Monte Carlo: historias independientes (culpable y ruido nuevos) con la misma configuración. */
export function simulate(cfg: EvalCfg, opts: { calibrated: boolean; tau: number; withBroken: boolean; trials: number; seed: number }): McResult {
  let ok = 0;
  let amb = 0;
  let steps = 0;
  for (let t = 0; t < opts.trials; t++) {
    const h = makeHistory(hashSeed(opts.seed, t, 31), opts.withBroken);
    const tau = opts.calibrated ? calibratedTau(h, cfg).tau : opts.tau;
    const { state, out } = runBisect(h, cfg, tau);
    steps += state.log.length;
    if (out?.kind === 'found' && out.commit === h.culprit) ok++;
    // un conjunto de candidatos no cuenta como acierto: hay que mirarlos a mano
    if (out?.kind === 'ambiguous') amb++;
  }
  const extra = opts.calibrated ? 2 : 0;
  return { success: ok / opts.trials, ambiguous: amb / opts.trials, meanSteps: steps / opts.trials, meanRuns: (steps / opts.trials + extra) * runsPerMeasure(cfg) };
}

/**
  Probabilidad exacta de acierto con semillas aleatorias, umbral fijo y sin commits rotos: para cada culpable, el
  camino correcto de la bisección es conocido y acertar exige acertar en cada uno de sus commits intermedios, de forma
  independiente. Se promedia sobre el culpable, uniforme en 1..NC−1.
*/
export function theorySuccess(cfg: EvalCfg, tau: number): number {
  const r = runsPerMeasure(cfg);
  const sd = cfg.sigma / Math.sqrt(r);
  const pGood = cfg.mode === 'exact' || sd === 0 ? (MU_GOOD >= tau ? 0 : 1) : Phi((tau - MU_GOOD) / sd); // bueno visto como malo
  const pBad = cfg.mode === 'exact' || sd === 0 ? (MU_BAD >= tau ? 1 : 0) : 1 - Phi((tau - MU_BAD) / sd); // malo visto como bueno
  let tot = 0;
  for (let c = 1; c < NC; c++) {
    let lo = 0;
    let hi = NC - 1;
    let P = 1;
    while (hi - lo > 1) {
      const m = Math.floor((lo + hi) / 2);
      if (m >= c) {
        P *= 1 - pBad;
        hi = m;
      } else {
        P *= 1 - pGood;
        lo = m;
      }
    }
    tot += P;
  }
  return tot / (NC - 1);
}
