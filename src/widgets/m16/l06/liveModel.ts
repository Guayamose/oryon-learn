import { rng } from '../../kit/math';

// CNN reducida para explorar el entrenamiento sobre imágenes 8×8 de digits.
// La red de la lección usa más capas y opera con imágenes 28×28.
export type Model = { conv: Float64Array; cb: Float64Array; dense: Float64Array; db: Float64Array };
export type Gradients = Model;
const zeros = (): Model => ({ conv: new Float64Array(54), cb: new Float64Array(6), dense: new Float64Array(540), db: new Float64Array(10) });

export function createModel(seed = 16006): Model {
  const random = rng(seed), model = zeros();
  for (let i = 0; i < model.conv.length; i++) model.conv[i] = random.normal(0, Math.sqrt(2 / 9));
  for (let i = 0; i < model.dense.length; i++) model.dense[i] = random.normal(0, Math.sqrt(2 / 54));
  return model;
}

export function forward(model: Model, input: Float64Array) {
  const conv = new Float64Array(216), pooled = new Float64Array(54), selected = new Int16Array(54);
  for (let c = 0; c < 6; c++) for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) {
    let value = model.cb[c];
    for (let ky = 0; ky < 3; ky++) for (let kx = 0; kx < 3; kx++) value += model.conv[c * 9 + ky * 3 + kx] * input[(y + ky) * 8 + x + kx];
    conv[c * 36 + y * 6 + x] = Math.max(0, value);
  }
  for (let c = 0; c < 6; c++) for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) {
    const pi = c * 9 + y * 3 + x, base = c * 36 + y * 12 + x * 2;
    let best = base;
    for (const offset of [1, 6, 7]) if (conv[base + offset] > conv[best]) best = base + offset;
    pooled[pi] = conv[best]; selected[pi] = best;
  }
  const logits = new Float64Array(10);
  for (let k = 0; k < 10; k++) {
    logits[k] = model.db[k];
    for (let j = 0; j < 54; j++) logits[k] += model.dense[k * 54 + j] * pooled[j];
  }
  const max = Math.max(...logits), probabilities = Float64Array.from(logits, z => Math.exp(z - max));
  const sum = probabilities.reduce((a, b) => a + b, 0);
  for (let k = 0; k < 10; k++) probabilities[k] /= sum;
  return { conv, pooled, selected, logits, probabilities, logsumexp: max + Math.log(sum) };
}

/** Calcula gradientes medios exactos con ties de max pooling resueltos por primera posición. */
export function batchGradients(model: Model, inputs: Float64Array[], labels: number[]) {
  const g = zeros(); let loss = 0;
  for (let n = 0; n < inputs.length; n++) {
    const input = inputs[n], label = labels[n], { conv, pooled, selected, logits, probabilities, logsumexp } = forward(model, input);
    loss += logsumexp - logits[label];
    const dp = new Float64Array(54);
    for (let k = 0; k < 10; k++) {
      const dz = (probabilities[k] - (k === label ? 1 : 0)) / inputs.length;
      g.db[k] += dz;
      for (let j = 0; j < 54; j++) { g.dense[k * 54 + j] += dz * pooled[j]; dp[j] += dz * model.dense[k * 54 + j]; }
    }
    for (let j = 0; j < 54; j++) {
      const ci = selected[j]; if (conv[ci] <= 0) continue;
      const c = Math.floor(ci / 36), pos = ci % 36, y = Math.floor(pos / 6), x = pos % 6, dz = dp[j];
      g.cb[c] += dz;
      for (let ky = 0; ky < 3; ky++) for (let kx = 0; kx < 3; kx++) g.conv[c * 9 + ky * 3 + kx] += dz * input[(y + ky) * 8 + x + kx];
    }
  }
  return { loss: loss / inputs.length, gradients: g };
}

export function update(model: Model, gradients: Gradients, velocity: Model, learningRate: number, momentum = 0.9) {
  for (const key of ['conv', 'cb', 'dense', 'db'] as const) for (let i = 0; i < model[key].length; i++) {
    velocity[key][i] = momentum * velocity[key][i] + gradients[key][i];
    model[key][i] -= learningRate * velocity[key][i];
  }
}
export const createVelocity = zeros;
