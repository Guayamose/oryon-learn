/** Varianza de las sumas de un AR(1) estacionario con varianza marginal uno. */
export function sumVariances(rho: number, periods: number): number[] {
  const variances: number[] = [];
  let variance = 0;
  let previousCovariances = 0;
  for (let n = 1; n <= periods; n++) {
    variance += 1 + 2 * previousCovariances;
    variances.push(variance);
    previousCovariances = rho * (1 + previousCovariances);
  }
  return variances;
}
