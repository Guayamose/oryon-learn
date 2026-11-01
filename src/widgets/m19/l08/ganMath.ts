import { rng } from '@/widgets/kit';

export type Loss = 'nonSaturating' | 'minimax';
export type Vec = [number, number];
export type Params = { w1: Float64Array; b1: Float64Array; w2: Float64Array; b2: Float64Array };
export type Network = { hidden: number; outputs: number; params: Params; m: Params; v: Params; iteration: number };
export type Arena = { generator: Network; discriminator: Network; random: ReturnType<typeof rng>; step: number };
export const MODE_RADIUS = 2;
export const MODE_SIGMA = 0.12;
export const MODES: Vec[] = Array.from({ length: 8 }, (_, i) => [MODE_RADIUS * Math.cos(i * Math.PI / 4), MODE_RADIUS * Math.sin(i * Math.PI / 4)]);
const keys = ['w1', 'b1', 'w2', 'b2'] as const;

function empty(hidden: number, outputs: number): Params {
  return { w1: new Float64Array(hidden * 2), b1: new Float64Array(hidden), w2: new Float64Array(hidden * outputs), b2: new Float64Array(outputs) };
}
function makeNetwork(random: ReturnType<typeof rng>, hidden: number, outputs: number): Network {
  const params = empty(hidden, outputs);
  for (let j = 0; j < params.w1.length; j++) params.w1[j] = random.normal(0, Math.sqrt(1 / 2));
  for (let j = 0; j < params.w2.length; j++) params.w2[j] = random.normal(0, Math.sqrt(1 / hidden));
  return { hidden, outputs, params, m: empty(hidden, outputs), v: empty(hidden, outputs), iteration: 0 };
}
export function createArena(seed = 1908): Arena {
  const random = rng(seed);
  return { generator: makeNetwork(random, 24, 2), discriminator: makeNetwork(random, 32, 1), random, step: 0 };
}
export function forward(network: Network, x: Vec) {
  const { hidden, outputs, params: p } = network;
  const h = new Float64Array(hidden);
  const y = new Float64Array(outputs);
  for (let j = 0; j < hidden; j++) h[j] = Math.tanh(p.w1[2 * j] * x[0] + p.w1[2 * j + 1] * x[1] + p.b1[j]);
  for (let o = 0; o < outputs; o++) {
    let value = p.b2[o];
    for (let j = 0; j < hidden; j++) value += p.w2[o * hidden + j] * h[j];
    y[o] = value;
  }
  return { h, y };
}

/** Acumula gradientes de parámetros y devuelve derivadas respecto a la entrada. */
export function backward(network: Network, x: Vec, h: Float64Array, upstream: number[], gradients: Params | null): Vec {
  const { hidden, outputs, params: p } = network;
  const input: Vec = [0, 0];
  for (let o = 0; o < outputs; o++) {
    if (gradients) gradients.b2[o] += upstream[o];
    for (let j = 0; j < hidden; j++) if (gradients) gradients.w2[o * hidden + j] += upstream[o] * h[j];
  }
  for (let j = 0; j < hidden; j++) {
    let dh = 0;
    for (let o = 0; o < outputs; o++) dh += upstream[o] * p.w2[o * hidden + j];
    const da = dh * (1 - h[j] * h[j]);
    if (gradients) {
      gradients.w1[2 * j] += da * x[0];
      gradients.w1[2 * j + 1] += da * x[1];
      gradients.b1[j] += da;
    }
    input[0] += da * p.w1[2 * j];
    input[1] += da * p.w1[2 * j + 1];
  }
  return input;
}
export const sigmoid = (x: number) => x >= 0 ? 1 / (1 + Math.exp(-x)) : Math.exp(x) / (1 + Math.exp(x));
export const softplus = (x: number) => Math.max(x, 0) + Math.log1p(Math.exp(-Math.abs(x)));
export const generatorLoss = (logit: number, loss: Loss) => loss === 'minimax' ? -softplus(logit) : softplus(-logit);
export const generatorDerivative = (logit: number, loss: Loss) => loss === 'minimax' ? -sigmoid(logit) : sigmoid(logit) - 1;
const sampleZ = (random: ReturnType<typeof rng>): Vec => [random.normal(), random.normal()];
const sampleReal = (random: ReturnType<typeof rng>): Vec => {
  const center = MODES[random.int(0, 7)];
  return [center[0] + random.normal(0, MODE_SIGMA), center[1] + random.normal(0, MODE_SIGMA)];
};
export function samples(seed: number, count: number, mode: 'noise' | 'real'): Vec[] {
  const random = rng(seed);
  return Array.from({ length: count }, () => mode === 'noise' ? sampleZ(random) : sampleReal(random));
}
export function generated(network: Network, z: Vec): Vec {
  const y = forward(network, z).y;
  return [y[0], y[1]];
}
function adam(net: Network, grad: Params, rate: number) {
  const beta1 = 0.5, beta2 = 0.999;
  net.iteration++;
  const c1 = 1 - beta1 ** net.iteration, c2 = 1 - beta2 ** net.iteration;
  for (const key of keys) for (let i = 0; i < net.params[key].length; i++) {
    const g = grad[key][i];
    net.m[key][i] = beta1 * net.m[key][i] + (1 - beta1) * g;
    net.v[key][i] = beta2 * net.v[key][i] + (1 - beta2) * g * g;
    net.params[key][i] -= rate * (net.m[key][i] / c1) / (Math.sqrt(net.v[key][i] / c2) + 1e-8);
  }
}
export function trainStep(arena: Arena, kind: Loss, dRate: number, gRate: number, dSteps: number, batch = 64) {
  const { generator: g, discriminator: d, random } = arena;
  for (let step = 0; step < dSteps; step++) {
    const grad = empty(d.hidden, d.outputs);
    for (let i = 0; i < batch; i++) {
      const real = sampleReal(random);
      const fake = generated(g, sampleZ(random));
      const rd = forward(d, real), fd = forward(d, fake);
      backward(d, real, rd.h, [(sigmoid(rd.y[0]) - 1) / batch], grad);
      backward(d, fake, fd.h, [sigmoid(fd.y[0]) / batch], grad);
    }
    adam(d, grad, dRate);
  }
  const grad = empty(g.hidden, g.outputs);
  for (let i = 0; i < batch; i++) {
    const z = sampleZ(random);
    const gf = forward(g, z);
    const x: Vec = [gf.y[0], gf.y[1]];
    const df = forward(d, x);
    const dx = backward(d, x, df.h, [generatorDerivative(df.y[0], kind) / batch], null);
    backward(g, z, gf.h, dx, grad);
  }
  adam(g, grad, gRate);
  arena.step++;
}
export function inputGradient(d: Network, x: Vec, kind: Loss): Vec {
  const f = forward(d, x);
  return backward(d, x, f.h, [generatorDerivative(f.y[0], kind)], null);
}
