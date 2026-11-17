/** Distribución normal estándar: aproximación de erfc con error relativo pequeño. */
export function normalCdf(z: number) {
  const x = Math.abs(z) / Math.sqrt(2);
  const t = 1 / (1 + 0.5 * x);
  const tail = 0.5 * t * Math.exp(-x*x - 1.26551223 + t*(1.00002368+t*(0.37409196+t*(0.09678418+t*(-0.18628806+t*(0.27886807+t*(-1.13520398+t*(1.48851587+t*(-0.82215223+t*0.17087277)))))))));
  return z < 0 ? tail : 1-tail;
}
export function logEI(mu: number, sigma: number, best: number, margin = 0) {
  const delta = best - margin - mu;
  if (sigma <= 0) return delta > 0 ? Math.log(delta) : -Infinity;
  const z = delta / sigma;
  const logPhiDensity = -0.5*z*z - 0.5*Math.log(2*Math.PI);
  if (z < -1) {
    // Fracción continua del cociente de Mills: Phi(-x)/phi(x).
    const x = -z;
    let r = 0;
    for (let k = 120; k >= 1; k--) r = k/(x+r);
    return Math.log(sigma) + logPhiDensity + Math.log(r/(x+r));
  }
  return Math.log(sigma * (Math.exp(logPhiDensity) + z*normalCdf(z)));
}
export const ei = (mu: number, sigma: number, best: number, margin = 0) => Math.exp(logEI(mu, sigma, best, margin));
export const branin = (u: number, v: number) => {
  const x = 15*u-5, y = 15*v;
  return (y-5.1*x*x/(4*Math.PI**2)+5*x/Math.PI-6)**2 + 10*(1-1/(8*Math.PI))*Math.cos(x)+10;
};
