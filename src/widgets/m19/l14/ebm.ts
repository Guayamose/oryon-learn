export type Pair = [number, number];
export type TrainingFrame = { step: number; before: number[]; positive: number[]; negative: number[]; positive_points: Pair[]; negative_points: Pair[]; mean_positive_before: number; mean_positive_after_positive: number; mean_negative_before_negative: number; mean_negative_after_negative: number };
export type EBM = { data_seed: number; batch_seed: number; chain_seed: number; base_lambda: number; radius: number; centers: Pair[]; lr: number; weight_decay: number; train_count: number; batch_size: number; steps: number; chain_steps: number; step_size: number; restart_probability: number; restart_std: number; data_definition: string; data_points: Pair[]; persistent_buffer: Pair[]; frames: TrainingFrame[]; gradient_error: number };

const records = import.meta.glob<EBM>('./ebm-trained.json', { eager: true, import: 'default' });
export const trained = Object.values(records)[0];

export function energy(x: number, y: number, weights: number[], model: EBM): number {
  let result = 0.5 * model.base_lambda * (x * x + y * y);
  const scale = 2 * model.radius * model.radius;
  for (let i = 0; i < weights.length; i++) {
    const dx = x - model.centers[i][0], dy = y - model.centers[i][1];
    result -= weights[i] * Math.exp(-(dx * dx + dy * dy) / scale);
  }
  return result;
}

export function gradient(x: number, y: number, weights: number[], model: EBM): Pair {
  let gx = model.base_lambda * x, gy = model.base_lambda * y;
  const r2 = model.radius * model.radius;
  for (let i = 0; i < weights.length; i++) {
    const dx = x - model.centers[i][0], dy = y - model.centers[i][1];
    const f = weights[i] * Math.exp(-(dx * dx + dy * dy) / (2 * r2)) / r2;
    gx += f * dx; gy += f * dy;
  }
  return [gx, gy];
}
