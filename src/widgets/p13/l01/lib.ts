import type { Vec2 } from '@/widgets/kit';
import { r2 } from '@/widgets/kit';

// ---------------------------------------------------------------------------
// Geometría del empuje en T (unidades de gym-pusht: 1 px = 1 mm, y hacia abajo en pantalla)
// ---------------------------------------------------------------------------

/** Contorno del T en su propio marco (barra de 120 × 30 y pie de 30 × 90). */
export const T_OUTLINE: Vec2[] = [
  [-60, 0],
  [60, 0],
  [60, 30],
  [15, 30],
  [15, 120],
  [-15, 120],
  [-15, 30],
  [-60, 30],
];
export const GOAL_POSE: [number, number, number] = [256, 256, Math.PI / 4];
export const AGENT_R = 15;
export const ARENA = 512;

export function placeT(pose: readonly number[] | [number, number, number]): Vec2[] {
  const [x, y, th] = pose;
  const c = Math.cos(th);
  const s = Math.sin(th);
  return T_OUTLINE.map(([u, v]) => [x + c * u - s * v, y + s * u + c * v]);
}

// Rejilla de 2 px dentro del T (la misma que usa el laboratorio para medir la cobertura)
const BOXES = [
  [0, 15, 60, 15],
  [0, 75, 15, 45],
];
const GRID: Vec2[] = [];
for (const [cx, cy, hx, hy] of BOXES)
  for (let x = cx - hx + 1; x < cx + hx; x += 2) for (let y = cy - hy + 1; y < cy + hy; y += 2) GRID.push([x, y]);

const insideT = (u: number, v: number) => BOXES.some(([cx, cy, hx, hy]) => Math.abs(u - cx) <= hx && Math.abs(v - cy) <= hy);

/** Fracción del T actual que cae dentro del T objetivo (la cobertura de gym-pusht). */
export function coverage(pose: readonly number[]): number {
  const [x, y, th] = pose;
  const [gx, gy, gt] = GOAL_POSE;
  const c = Math.cos(th);
  const s = Math.sin(th);
  const cg = Math.cos(gt);
  const sg = Math.sin(gt);
  let n = 0;
  for (const [u, v] of GRID) {
    const wx = x + c * u - s * v - gx;
    const wy = y + s * u + c * v - gy;
    if (insideT(cg * wx + sg * wy, -sg * wx + cg * wy)) n++;
  }
  return n / GRID.length;
}

export interface PushEpisode {
  agent: number[][];
  pose: number[][];
  action: number[][];
}
interface PushStats {
  n: number;
  T_mean: number;
  T_sd: number;
  pause_mean: number;
  path_mean: number;
  path_sd: number;
  T_all: number[];
}
export interface AlohaEpisode {
  rg: number[];
  lg: number[];
  rw: number[];
  re: number[];
}
interface AlohaStats {
  grasp_mean: number;
  grasp_sd: number;
  grasp_min: number;
  grasp_max: number;
  still: number;
  n: number;
}
export interface DemoData {
  pusht: { human: PushEpisode[]; scripted: PushEpisode[]; stats: { human: PushStats; scripted: PushStats } };
  aloha: { human: AlohaEpisode[]; scripted: AlohaEpisode[]; stats: { human: AlohaStats; scripted: AlohaStats } };
}

/** Cadena de puntos SVG ya redondeada (evita avisos de hidratación). */
export const svgPoints = (pts: Vec2[], scale = 1) => pts.map(([a, b]) => `${r2(a * scale)},${r2(b * scale)}`).join(' ');

// ---------------------------------------------------------------------------
// Desalineación temporal: experto proporcional, cámara asíncrona y regresión de la ganancia
// ---------------------------------------------------------------------------

export const H = 0.1; // periodo de control (s)
export const K_GAIN = 6; // ganancia del experto (1/s)
export const RHO = 1 - K_GAIN * H;
const N = 120;
const PHASE = 0.013; // fase de la cámara respecto al reloj de control (s)
const GOALS = [6, -5, 2, -7, 7, -2, 4, -6];

export interface Pair {
  t: number;
  xAtAction: number;
  s: number;
  xSeen: number;
  o: number;
  a: number;
}

export function simulateAlignment(tau: number, fps: number) {
  const g = (k: number) => GOALS[Math.floor(k / 15) % GOALS.length];
  const xs: number[] = [0];
  const as: number[] = [];
  for (let k = 0; k < N; k++) {
    const a = K_GAIN * (g(k) - xs[k]);
    as.push(a);
    xs.push(xs[k] + a * H);
  }
  const xAt = (t: number) => {
    const k = Math.min(N - 1, Math.max(0, Math.floor(t / H + 1e-9)));
    return xs[k] + as[k] * (t - k * H);
  };
  const frames: Vec2[] = [];
  for (let j = 0; PHASE + j / fps <= N * H; j++) {
    const s = PHASE + j / fps;
    frames.push([s, xAt(s)]);
  }
  const pairs: Pair[] = [];
  let j = -1;
  for (let k = 0; k < N; k++) {
    const t = k * H;
    while (j + 1 < frames.length && frames[j + 1][0] + tau <= t + 1e-9) j++;
    if (j < 0) continue;
    const [s, xSeen] = frames[j];
    pairs.push({ t, xAtAction: xs[k], s, xSeen, o: g(k) - xSeen, a: as[k] });
  }
  let num = 0;
  let den = 0;
  let lag = 0;
  for (const p of pairs) {
    num += p.a * p.o;
    den += p.o * p.o;
    lag += p.t - p.s;
  }
  const w = den > 0 ? num / den : K_GAIN;
  // despliegue: la política aprendida recibe el estado en su instante correcto
  const ys: number[] = [0];
  for (let k = 0; k < N; k++) ys.push(ys[k] + w * (g(k) - ys[k]) * H);
  const clampY = (v: number) => Math.max(-14, Math.min(14, v));
  let se = 0;
  let sl = 0;
  let sg = 0;
  for (let k = 0; k < N; k++) {
    se += (g(k) - xs[k]) ** 2;
    sl += (g(k) - ys[k]) ** 2;
    sg += (ys[k] - xs[k]) ** 2;
  }
  const goalSteps: Vec2[] = [];
  for (let k = 0; k < N; k += 15) goalSteps.push([k * H, g(k)], [Math.min(N, k + 15) * H, g(k)]);
  return {
    w,
    meanLag: pairs.length ? lag / pairs.length : 0,
    frames,
    pairs,
    trajectory: xs.map((x, k) => [k * H, x] as Vec2),
    goalSteps,
    rollExpert: xs.map((x, k) => [k * H, x] as Vec2),
    rollLearned: ys.map((y, k) => [k * H, clampY(y)] as Vec2),
    rmseExpert: Math.sqrt(se / N),
    rmseLearned: Math.min(999, Math.sqrt(sl / N)),
    // separación media cuadrática entre la trayectoria de la política aprendida y la del experto (el error de imitación)
    rmseGap: Math.min(999, Math.sqrt(sg / N)),
  };
}
