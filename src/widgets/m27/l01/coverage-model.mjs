/** Modelo para el widget: r es el generador rng(seed) del kit. */
const Z = 1.959963984540054;

function wilson(k, n) {
  const p = k/n, den = 1+Z*Z/n;
  const center = (p+Z*Z/(2*n))/den;
  const half = Z*Math.sqrt(p*(1-p)/n+Z*Z/(4*n*n))/den;
  return [center-half, center+half];
}

export function simulateCoverage({ kind, n, repetitions, seed, rng }) {
  if (!['homocedastica', 'heterocedastica', 'colas'].includes(kind) ||
      !Number.isInteger(n) || n < 4 || !Number.isInteger(repetitions) || repetitions < 2)
    throw new Error('Modelo, muestra o número de réplicas inválido');
  const random = rng(seed), x = new Float64Array(n), y = new Float64Array(n);
  const slopes = new Float64Array(repetitions);
  let classic = 0, hc0 = 0, classicOnly = 0, hcOnly = 0, squaredError = 0;
  for (let sample = 0; sample < repetitions; sample++) {
    let sx = 0, sy = 0;
    for (let i = 0; i < n; i++) {
      x[i] = random.normal();
      let error;
      if (kind === 'colas') {
        // t₃/√3: varianza uno, pero cuarto momento infinito.
        let s = 0;
        while (s === 0) {
          const a = random.normal(), b = random.normal(), c = random.normal();
          s = a*a+b*b+c*c;
        }
        error = random.normal()/Math.sqrt(s);
      } else {
        error = random.normal();
        if (kind === 'heterocedastica') error *= x[i];
      }
      y[i] = 1 + x[i] + error;
      sx += x[i]; sy += y[i];
    }
    const mx = sx/n, my = sy/n;
    let xx = 0, xy = 0;
    for (let i = 0; i < n; i++) {
      const xc = x[i]-mx;
      xx += xc*xc; xy += xc*(y[i]-my);
    }
    if (xx <= 1e-14) throw new Error('Diseño singular en una réplica');
    const slope = xy/xx, intercept = my-slope*mx;
    let sse = 0, meat = 0;
    for (let i = 0; i < n; i++) {
      const residual = y[i]-intercept-slope*x[i], xc = x[i]-mx;
      sse += residual*residual; meat += xc*xc*residual*residual;
    }
    const classicalSE = Math.sqrt(sse/(n-2)/xx), robustSE = Math.sqrt(meat)/xx;
    const hitClassic = Math.abs(slope-1) <= Z*classicalSE;
    const hitHC0 = Math.abs(slope-1) <= Z*robustSE;
    classic += Number(hitClassic); hc0 += Number(hitHC0);
    classicOnly += Number(hitClassic && !hitHC0);
    hcOnly += Number(hitHC0 && !hitClassic);
    slopes[sample] = slope;
    squaredError += (slope-1)**2;
  }
  const difference = (hc0-classic)/repetitions;
  return {
    slopes, repetitions, n, classicCoverage: classic/repetitions, hc0Coverage: hc0/repetitions,
    classicInterval: wilson(classic, repetitions), hc0Interval: wilson(hc0, repetitions),
    pairedDifference: difference,
    pairedDifferenceSE: Math.sqrt(((classicOnly+hcOnly)/repetitions-difference*difference)/repetitions),
    scaledMSE: n*squaredError/repetitions,
    classicLimit: kind === 'heterocedastica' ? 0.7421913594639308 : .95,
  };
}
