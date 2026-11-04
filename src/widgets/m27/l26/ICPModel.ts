export type ICPObservation = { x: [number, number, number]; y: number; env: number };
export type ICPTest = { mask: number; pCoefficients: number; pVariances: number; pCombined: number };

export function icpSample(n: number, strength: number, normal: () => number): ICPObservation[] {
  const shifts1 = [-2, .2, 2], shifts2 = [1.5, -1.5, .5], shiftsD = [-2, 2, 0];
  const rows: ICPObservation[] = [];
  for (let env = 0; env < 3; env++) for (let i = 0; i < n; i++) {
    const x1 = normal() + strength*shifts1[env];
    const x2 = normal() + strength*shifts2[env];
    const y = 1.4*x1 - x2 + normal();
    const descendant = .8*y + normal() + strength*shiftsD[env];
    rows.push({ x: [x1,x2,descendant], y, env });
  }
  return rows;
}

type Regression = { rss: number; df: number };

// QR de Gram-Schmidt modificado con reortogonalización; evita ecuaciones normales.
function icpRegression(rows: ICPObservation[], mask: number): Regression | null {
  const variables = [0, 1, 2].filter(j => (mask & (1 << j)) !== 0);
  const columns = [rows.map(() => 1), ...variables.map(j => rows.map(row => row.x[j]))];
  const n = rows.length, p = columns.length;
  if (n <= p) return null;
  const q: number[][] = [];
  const r = Array.from({ length: p }, () => Array<number>(p).fill(0));
  for (let j = 0; j < p; j++) {
    const v = [...columns[j]];
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < j; i++) {
      const dot = q[i].reduce((s, a, k) => s + a * v[k], 0);
      r[i][j] += dot;
      for (let k = 0; k < n; k++) v[k] -= dot * q[i][k];
    }
    const norm = Math.sqrt(v.reduce((s, a) => s + a * a, 0));
    if (!(norm > 1e-10) || !Number.isFinite(norm)) return null;
    r[j][j] = norm;
    q.push(v.map(a => a / norm));
  }
  const qty = q.map(col => col.reduce((s, a, i) => s + a * rows[i].y, 0));
  const coefficients = Array<number>(p).fill(0);
  for (let j = p - 1; j >= 0; j--) {
    let v = qty[j];
    for (let k = j + 1; k < p; k++) v -= r[j][k] * coefficients[k];
    coefficients[j] = v / r[j][j];
  }
  const rss = rows.reduce((s, row, i) => {
    const predicted = coefficients.reduce((sum, value, j) => sum + value * columns[j][i], 0);
    return s + (row.y - predicted) ** 2;
  }, 0);
  return Number.isFinite(rss) && rss > 0 ? { rss, df: n - p } : null;
}

function icpLogGamma(z: number): number {
  const c = [0.9999999999998099, 676.5203681218851, -1259.1392167224028, 771.3234287776531, -176.6150291621406, 12.507343278686905, -0.13857109526572012, 9.984369578019572e-6, 1.5056327351493116e-7];
  if (z < .5) return Math.log(Math.PI) - Math.log(Math.sin(Math.PI * z)) - icpLogGamma(1 - z);
  const x = z - 1;
  let sum = c[0];
  for (let i = 1; i < c.length; i++) sum += c[i] / (x + i);
  const t = x + 7.5;
  return .5 * Math.log(2 * Math.PI) + (x + .5) * Math.log(t) - t + Math.log(sum);
}

function icpBetaFraction(a: number, b: number, x: number): number {
  const tiny = 1e-300;
  let c = 1, d = 1 - (a + b) * x / (a + 1);
  if (Math.abs(d) < tiny) d = tiny;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= 300; m++) {
    let aa = m * (b - m) * x / ((a + 2*m - 1) * (a + 2*m));
    d = 1 + aa*d; if (Math.abs(d) < tiny) d = tiny;
    c = 1 + aa/c; if (Math.abs(c) < tiny) c = tiny;
    d = 1/d; h *= d*c;
    aa = -(a+m)*(a+b+m)*x / ((a+2*m)*(a+2*m+1));
    d = 1 + aa*d; if (Math.abs(d) < tiny) d = tiny;
    c = 1 + aa/c; if (Math.abs(c) < tiny) c = tiny;
    d = 1/d;
    const delta = d*c;
    h *= delta;
    if (Math.abs(delta-1) < 3e-14) break;
  }
  return h;
}

function icpBeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const factor = Math.exp(icpLogGamma(a+b)-icpLogGamma(a)-icpLogGamma(b) + a*Math.log(x) + b*Math.log1p(-x));
  return Math.max(0, Math.min(1, x < (a+1)/(a+b+2)
    ? factor * icpBetaFraction(a,b,x)/a
    : 1 - factor * icpBetaFraction(b,a,1-x)/b));
}

function icpFTail(f: number, df1: number, df2: number) {
  return icpBeta(df2 / (df2 + df1*f), df2 / 2, df1 / 2);
}

/** F de coeficientes y dos F de varianza, con correcciones Bonferroni. */
export function icpTest(rows: ICPObservation[], mask: number): ICPTest | null {
  const groups = [0,1,2].map(e => rows.filter(row => row.env === e));
  const fits = groups.map(g => icpRegression(g, mask));
  const pooled = icpRegression(rows, mask);
  if (!pooled || fits.some(f => f === null)) return null;
  const g = fits as Regression[];
  const rss = g.reduce((s,f) => s+f.rss, 0), df2 = g.reduce((s,f) => s+f.df, 0);
  const p = 1 + [0,1,2].filter(j => (mask & (1<<j)) !== 0).length;
  const df1 = 2*p;
  const f = Math.max(0, (pooled.rss-rss) / df1 / (rss/df2));
  const pCoefficients = icpFTail(f, df1, df2);
  const varianceP = [1,2].map(j => {
    const ratio = (g[j].rss/g[j].df)/(g[0].rss/g[0].df);
    return Math.min(1, 2*Math.min(icpFTail(ratio,g[j].df,g[0].df), icpFTail(1/ratio,g[0].df,g[j].df)));
  });
  const pVariances = Math.min(1, 2*Math.min(...varianceP));
  const pCombined = Math.min(1, 2*Math.min(pCoefficients,pVariances));
  return { mask, pCoefficients, pVariances, pCombined };
}
