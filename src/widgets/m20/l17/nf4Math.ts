/** Mapas de QLoRA, apéndice E, y bitsandbytes get_4bit_type. */
export const NF4 = [-1, -0.6961928009986877, -0.5250730514526367, -0.39491748809814453,
  -0.28444138169288635, -0.18477343022823334, -0.09105003625154495, 0,
  0.07958029955625534, 0.16093020141124725, 0.24611230194568634, 0.33791524171829224,
  0.44070982933044434, 0.5626170039176941, 0.7229568362236023, 1];
export const INT4 = Array.from({ length: 15 }, (_, i) => (i - 7) / 7);
export const FP4 = [-1, -2 / 3, -1 / 2, -1 / 3, -1 / 4, -1 / 6, -1 / 192, 0,
  1 / 192, 1 / 6, 1 / 4, 1 / 3, 1 / 2, 2 / 3, 1];

export function quantize(values: number[], levels: number[]) {
  const scale = Math.max(0, ...values.map(Math.abs));
  const normalized = values.map(v => scale ? v / scale : 0);
  const indexes = normalized.map(v => {
    let best = 0;
    for (let i = 1; i < levels.length; i++) if (Math.abs(levels[i] - v) < Math.abs(levels[best] - v)) best = i;
    return best;
  });
  const reconstructed = indexes.map(i => scale * levels[i]);
  const mse = values.reduce((sum, v, i) => sum + (v - reconstructed[i]) ** 2, 0) / values.length;
  return { scale, normalized, indexes, reconstructed, mse };
}
