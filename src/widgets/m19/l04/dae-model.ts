import { rng, type Vec2 } from '@/widgets/kit';

export const POINTS: Vec2[] = Array.from({ length: 100 }, (_, i) => {
  const t = (i / 99) * 4 * Math.PI;
  const radius = 0.2 + 2.1 * i / 99;
  return [radius * Math.cos(t), radius * Math.sin(t)];
});

/** Media posterior exacta para la distribución empírica y ruido gaussiano. */
export function optimalReconstruction(x: Vec2, sigma: number): Vec2 {
  const logits = POINTS.map((p) => -((p[0] - x[0]) ** 2 + (p[1] - x[1]) ** 2) / (2 * sigma ** 2));
  const maximum = Math.max(...logits);
  const weights = logits.map((v) => Math.exp(v - maximum));
  const normalizer = weights.reduce((a, b) => a + b, 0);
  return [weights.reduce((sum, w, i) => sum + w * POINTS[i][0], 0) / normalizer,
    weights.reduce((sum, w, i) => sum + w * POINTS[i][1], 0) / normalizer];
}

const H = 64;
const N = H * 2 + H + 2 * H + 2;
const B1 = 2 * H;
const W2 = 3 * H;
const B2 = 5 * H;
const BATCH = 64;

export interface DaeModel { weights: Float64Array }
export interface DaeTrainer extends DaeModel {
  first: Float64Array;
  second: Float64Array;
  step: number;
  random: ReturnType<typeof rng>;
}

/** Red residual 2 → 64 tanh → 2; sus salidas predicen la corrección al ruido. */
export function createTrainer(seed: number): DaeTrainer {
  const random = rng(seed);
  const weights = new Float64Array(N);
  for (let i = 0; i < 2 * H; i++) weights[i] = random.normal(0, 0.7);
  for (let i = W2; i < B2; i++) weights[i] = random.normal(0, 0.04);
  return { weights, first: new Float64Array(N), second: new Float64Array(N), step: 0, random };
}

export function predict(model: DaeModel, x: Vec2): Vec2 {
  const w = model.weights;
  let dx = w[B2];
  let dy = w[B2 + 1];
  for (let i = 0; i < H; i++) {
    const h = Math.tanh(w[2 * i] * x[0] + w[2 * i + 1] * x[1] + w[B1 + i]);
    dx += w[W2 + 2 * i] * h;
    dy += w[W2 + 2 * i + 1] * h;
  }
  return [x[0] + dx, x[1] + dy];
}

/** SGD con Adam, retropropagación manual y ruido independiente por observación. */
export function trainBatch(model: DaeTrainer, sigma: number): void {
  const w = model.weights;
  const grad = new Float64Array(N);
  const hidden = new Float64Array(H);
  for (let b = 0; b < BATCH; b++) {
    const p = POINTS[model.random.int(0, POINTS.length - 1)];
    const nx = sigma * model.random.normal();
    const ny = sigma * model.random.normal();
    const x = p[0] + nx;
    const y = p[1] + ny;
    let dx = w[B2];
    let dy = w[B2 + 1];
    for (let i = 0; i < H; i++) {
      const h = Math.tanh(w[2 * i] * x + w[2 * i + 1] * y + w[B1 + i]);
      hidden[i] = h;
      dx += w[W2 + 2 * i] * h;
      dy += w[W2 + 2 * i + 1] * h;
    }
    // La corrección buscada es el negativo del ruido.
    const gx = (dx + nx) / BATCH;
    const gy = (dy + ny) / BATCH;
    grad[B2] += gx;
    grad[B2 + 1] += gy;
    for (let i = 0; i < H; i++) {
      const h = hidden[i];
      grad[W2 + 2 * i] += gx * h;
      grad[W2 + 2 * i + 1] += gy * h;
      const gh = (gx * w[W2 + 2 * i] + gy * w[W2 + 2 * i + 1]) * (1 - h * h);
      grad[2 * i] += gh * x;
      grad[2 * i + 1] += gh * y;
      grad[B1 + i] += gh;
    }
  }
  model.step++;
  const c1 = 1 - 0.9 ** model.step;
  const c2 = 1 - 0.999 ** model.step;
  for (let i = 0; i < N; i++) {
    model.first[i] = 0.9 * model.first[i] + 0.1 * grad[i];
    model.second[i] = 0.999 * model.second[i] + 0.001 * grad[i] * grad[i];
    w[i] -= 0.003 * (model.first[i] / c1) / (Math.sqrt(model.second[i] / c2) + 1e-8);
  }
}

/** MSE por coordenada en corrupciones nuevas de los mismos puntos, sin actualizar pesos. */
export function validate(model: DaeModel, sigma: number): { network: number; optimal: number; identity: number } {
  const random = rng(701);
  let network = 0;
  let optimal = 0;
  let identity = 0;
  const n = 400;
  for (let i = 0; i < n; i++) {
    const p = POINTS[random.int(0, POINTS.length - 1)];
    const x: Vec2 = [p[0] + sigma * random.normal(), p[1] + sigma * random.normal()];
    const actual = predict(model, x);
    const exact = optimalReconstruction(x, sigma);
    network += (actual[0] - p[0]) ** 2 + (actual[1] - p[1]) ** 2;
    optimal += (exact[0] - p[0]) ** 2 + (exact[1] - p[1]) ** 2;
    identity += (x[0] - p[0]) ** 2 + (x[1] - p[1]) ** 2;
  }
  return { network: network / (2 * n), optimal: optimal / (2 * n), identity: identity / (2 * n) };
}
