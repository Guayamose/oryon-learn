/** Momentos poblacionales del SCM explicado en ProximalBridge. */
export function proximalPopulation(a: number, b: number) {
  const rho = 0.8;
  const tau = 1.2;
  const va = 1 + rho * rho;
  const numerator = a / va;
  const denominator = a * b / va;
  return {
    truth: tau,
    crude: tau + rho / va,
    adjustedW: tau + rho / (va + b * b),
    adjustedBoth: tau + rho / (va + a * a + b * b),
    numerator,
    denominator,
    firstStage: a * b / (va + a * a),
    proximal: a !== 0 && b !== 0 ? tau : null,
    bridgeW: a !== 0 && b !== 0 ? numerator / denominator : null,
  };
}
