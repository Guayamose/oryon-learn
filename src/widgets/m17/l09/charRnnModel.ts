export type CharRnnWeights = {
  vocab: string[];
  bos_index: number;
  eos_index: number;
  params: { E: number[][]; Wx: number[][]; Wh: number[][]; bh: number[]; Wy: number[][]; by: number[] };
};

/** Misma convención por filas que el laboratorio: E[token] @ Wx + h @ Wh + bh. */
export function transition(model: CharRnnWeights, previous: number[], token: number): number[] {
  const { E, Wx, Wh, bh } = model.params;
  return bh.map((bias, j) => {
    let sum = bias;
    for (let k = 0; k < E[token].length; k++) sum += E[token][k] * Wx[k][j];
    for (let k = 0; k < previous.length; k++) sum += previous[k] * Wh[k][j];
    return Math.tanh(sum);
  });
}

export function distribution(model: CharRnnWeights, state: number[]): number[] {
  const { Wy, by } = model.params;
  const logits = by.map((bias, j) => {
    let sum = bias;
    for (let k = 0; k < state.length; k++) sum += state[k] * Wy[k][j];
    return sum;
  });
  const maximum = Math.max(...logits);
  const weights = logits.map(logit => Math.exp(logit - maximum));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return weights.map(weight => weight / total);
}

export function consumePrefix(model: CharRnnWeights, prefix: string): { state: number[]; unknown: number } {
  let state = transition(model, model.params.bh.map(() => 0), model.bos_index);
  let unknown = 0;
  for (const character of Array.from(prefix.normalize('NFC').toLowerCase())) {
    const index = model.vocab.indexOf(character);
    if (index < 0) unknown++;
    state = transition(model, state, index < 0 ? 0 : index);
  }
  return { state, unknown };
}

export function choose(probabilities: number[], uniform: number): number {
  let cumulative = 0;
  for (let i = 0; i < probabilities.length; i++) {
    cumulative += probabilities[i];
    if (uniform < cumulative) return i;
  }
  return probabilities.length - 1;
}
