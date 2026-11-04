export const TOKENS = ['La', 'trama', 'fue', 'genial'];
export const POLICY = [0.60, 0.45, 0.70, 0.55];
export const REFERENCE = [0.50, 0.60, 0.50, 0.50];
export const VALUES = [0.60, 0.50, 0.35, 0.20, 0.30, 0];

/** Rewards/terminal/mask tienen igual longitud; values incluye V(siguiente) al final. */
export function gae(rewards: number[], values: number[], mask: boolean[], terminal: boolean[], gamma: number, lambda: number) {
  if (values.length !== rewards.length + 1 || mask.length !== rewards.length || terminal.length !== rewards.length)
    throw new Error('Dimensiones incompatibles');
  const result = Array(rewards.length).fill(0) as number[];
  let carry = 0;
  for (let t = rewards.length - 1; t >= 0; t--) {
    if (!mask[t]) { carry = 0; continue; }
    const delta = rewards[t] + gamma * (terminal[t] ? 0 : values[t + 1]) - values[t];
    const nextActive = t + 1 < mask.length && mask[t + 1] && !terminal[t];
    carry = delta + (nextActive ? gamma * lambda * carry : 0);
    result[t] = carry;
  }
  return result;
}

export function makeRollout(beta: number, gamma: number, lambda: number, length: number, eos: boolean) {
  if (!Number.isInteger(length) || length < 1 || length > TOKENS.length || !Number.isFinite(beta) || beta < 0 || !Number.isFinite(gamma) || gamma < 0 || gamma > 1 || !Number.isFinite(lambda) || lambda < 0 || lambda > 1)
    throw new Error('Parámetros del rollout inválidos');
  const mask = Array.from({ length: 5 }, (_, i) => i < length);
  const terminal = mask.map((active, i) => active && eos && i === length - 1);
  const logRatios = POLICY.map((p, i) => Math.log(p / REFERENCE[i]));
  const rewards = Array.from({ length: 5 }, (_, i) => mask[i] ? -beta * logRatios[i] + (i === length - 1 ? 1.2 : 0) : 0);
  const advantages = gae(rewards, VALUES, mask, terminal, gamma, lambda);
  return { mask, terminal, logRatios, rewards, advantages };
}

/** Dinámica ilustrativa: no representa mediciones de un entrenamiento. */
export function controller(target: number, horizon: number, adaptive: boolean, steps = 80) {
  if (!Number.isFinite(target) || target <= 0 || !Number.isFinite(horizon) || horizon <= 0 || !Number.isInteger(steps) || steps < 0)
    throw new Error('Objetivo, horizonte o pasos inválidos');
  const response = 0.25, rewardPressure = 1.2, batch = 10;
  let kl = 0.2, beta = 1;
  const output = [{ step: 0, kl, beta, reward: Math.log1p(kl) }];
  for (let step = 1; step <= steps; step++) {
    const error = Math.max(-0.2, Math.min(0.2, kl / target - 1));
    if (adaptive) beta *= 1 + error * Math.min(batch / horizon, 1);
    kl += response * (rewardPressure / (1 + beta) - kl);
    output.push({ step, kl, beta, reward: Math.log1p(kl) });
  }
  return output;
}
