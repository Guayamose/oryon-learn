export const reference = [.5, .3, .2];
export const initialRewards = [1, .4, -.2];

export function sigmoid(x: number) {
  return x >= 0 ? 1 / (1 + Math.exp(-x)) : Math.exp(x) / (1 + Math.exp(x));
}
export function softplus(x: number) {
  return Math.max(x, 0) + Math.log1p(Math.exp(-Math.abs(x)));
}
export function softmax(logits: number[]) {
  const m = Math.max(...logits), exps = logits.map(x => Math.exp(x - m));
  const total = exps.reduce((a, b) => a + b, 0);
  return exps.map(x => x / total);
}
export function gibbs(rewards: number[], beta: number) {
  const logits = rewards.map((r, i) => Math.log(reference[i]) + r / beta);
  const max = Math.max(...logits);
  const logZ = max + Math.log(logits.reduce((sum, x) => sum + Math.exp(x - max), 0));
  const probabilities = softmax(logits);
  const implicit = probabilities.map((p, i) => beta * Math.log(p / reference[i]));
  return { probabilities, logZ, implicit };
}
export function example(beta: number, rewards: number[], winner: number, loser: number) {
  const result = gibbs(rewards, beta);
  const difference = result.implicit[winner] - result.implicit[loser];
  return { ...result, difference, preference: sigmoid(difference), loss: softplus(-difference) };
}
export function trajectory(beta: number, steps = 60, rate = .2) {
  const initial = 1;
  let theta = initial;
  return Array.from({ length: steps + 1 }, (_, step) => {
    const p = softmax([0, theta, 2 * theta]);
    const row = { step, theta, chosen: Math.log(p[1]), rejected: Math.log(p[0]), other: p[2], margin: beta * (theta - initial) };
    theta += rate * beta * sigmoid(-row.margin);
    return row;
  });
}
