const Z = 1.959963984540054;
const T = { 8: 2.364624251592784, 15: 2.144786687917804, 30: 2.045229642132704, 50: 2.0095752371292392 };

function wilson(k, n) {
  const p = k / n, z2 = Z * Z, den = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / den;
  const half = Z * Math.sqrt(p * (1 - p) / n + z2 / (4 * n * n)) / den;
  return [center - half, center + half];
}

/** Simula OLS con intercepto, hipótesis nula β=0 y errores equicorrelados por grupo. */
export function simulateClusters({ groups, size, rhoX, rhoU, repetitions, seed, rng }) {
  if (!(groups in T) || size < 2 || rhoX < 0 || rhoX >= 1 || rhoU < 0 || rhoU >= 1 || repetitions < 2)
    throw new Error('Parámetros fuera del diseño de la simulación');
  const random = rng(seed), n = groups * size;
  const x = new Float64Array(n), y = new Float64Array(n);
  const gx = Math.sqrt(rhoX), ix = Math.sqrt(1-rhoX), gu = Math.sqrt(rhoU), iu = Math.sqrt(1-rhoU);
  const reject = [0,0,0];
  let factorSum = 0;
  for (let rep = 0; rep < repetitions; rep++) {
    let sx = 0, sy = 0;
    for (let g = 0; g < groups; g++) {
      const xGroup = random.normal(), uGroup = random.normal();
      for (let j = 0; j < size; j++) {
        const i = g * size + j;
        x[i] = gx*xGroup + ix*random.normal();
        y[i] = gu*uGroup + iu*random.normal();
        sx += x[i]; sy += y[i];
      }
    }
    const mx = sx / n, my = sy / n;
    let xx = 0, xy = 0;
    for (let i = 0; i < n; i++) { const xc = x[i]-mx; xx += xc*xc; xy += xc*(y[i]-my); }
    const b = xy / xx;
    let sse = 0, meatHC = 0, meatCluster = 0, centeredGroupSquares = 0;
    for (let g = 0; g < groups; g++) {
      let sumScore = 0, sumX = 0;
      for (let j = 0; j < size; j++) {
        const i = g*size+j, xc = x[i]-mx, e = y[i]-my-b*xc, score = xc*e;
        sse += e*e; meatHC += score*score; sumScore += score; sumX += xc;
      }
      meatCluster += sumScore*sumScore; centeredGroupSquares += sumX*sumX;
    }
    const se0 = Math.sqrt(sse / (n-2) / xx);
    const seHC = Math.sqrt(n/(n-2) * meatHC / (xx*xx));
    const seCR = Math.sqrt(groups/(groups-1) * (n-1)/(n-2) * meatCluster / (xx*xx));
    reject[0] += Number(Math.abs(b) > Z*se0);
    reject[1] += Number(Math.abs(b) > Z*seHC);
    reject[2] += Number(Math.abs(b) > T[groups]*seCR);
    factorSum += 1 + rhoU * (centeredGroupSquares/xx - 1);
  }
  return { rates: reject.map(k => k/repetitions), intervals: reject.map(k => wilson(k,repetitions)),
    approxFactor: 1+(size-1)*rhoX*rhoU, conditionalFactor: factorSum/repetitions, repetitions };
}
