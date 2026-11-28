import { useMemo, useState } from 'react';
import { Legend, Readout, Slider, Widget, num, pct, r2, rng, useWidth } from '@/widgets/kit';

const N = 120, K = 3, REPS = 600, SEED = 270602;
// scipy.stats.f.ppf(.95, 3, 116); contraste exacto normal homocedástico.
const F_CRITICAL = 2.6828094071218973;
type Summary = { vv: number; uu: number; vu: number; qv: number[]; qu: number[] };
const dot = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * b[i], 0);

function centered(a: number[]) {
  const mean = a.reduce((s, v) => s + v, 0) / a.length;
  return a.map(v => v - mean);
}

/** Suficientes estadísticos para cambiar la fuerza sin cambiar los shocks. */
function makeSamples(seed: number): Summary[] {
  const random = rng(seed);
  const normal = () => Array.from({ length: N }, () => random.normal());
  return Array.from({ length: REPS }, () => {
    const basis: number[][] = [];
    for (let j = 0; j < K; j++) {
      let z = centered(normal());
      for (const q of basis) {
        const factor = dot(z, q);
        z = z.map((v, i) => v - factor * q[i]);
      }
      const norm = Math.sqrt(dot(z, z));
      basis.push(z.map(v => v / norm));
    }
    const v = centered(normal()), e = centered(normal());
    const u = v.map((value, i) => .8 * value + .6 * e[i]);
    return { vv: dot(v, v), uu: dot(u, u), vu: dot(v, u),
      qv: basis.map(q => dot(q, v)), qu: basis.map(q => dot(q, u)) };
  });
}

function evaluate(data: Summary[], concentration: number) {
  const ols: number[] = [], iv: number[] = [];
  let coveredWald = 0, coveredAR = 0, firstF = 0;
  const signal = Math.sqrt(concentration);
  for (const { vv, uu, vu, qv, qu } of data) {
    const xx = concentration + 2 * signal * qv[0] + vv;
    const xu = signal * qu[0] + vu;
    const xq = qv.map((v, j) => v + (j === 0 ? signal : 0));
    const xpx = dot(xq, xq), xpu = dot(xq, qu);
    const d = xpu / xpx, b = 1 + d;
    const s2 = Math.max(0, (uu - 2 * d * xu + d * d * xx) / (N - 2));
    const se = Math.sqrt(s2 / xpx);
    const arNumerator = dot(qu, qu);
    const ar = (arNumerator / K) / ((uu - arNumerator) / (N - 1 - K));
    ols.push(1 + xu / xx); iv.push(b);
    if (Math.abs(b - 1) <= 1.959963984540054 * se) coveredWald++;
    if (ar <= F_CRITICAL) coveredAR++;
    firstF += (xpx / K) / ((xx - xpx) / (N - 1 - K));
  }
  const median = (xs: number[]) => {
    const s = [...xs].sort((a, b) => a - b);
    return (s[REPS / 2 - 1] + s[REPS / 2]) / 2;
  };
  return { ols, iv, medianOLS: median(ols), medianIV: median(iv),
    wald: coveredWald / REPS, ar: coveredAR / REPS, meanF: firstF / REPS };
}

/** Compara muestras IV débiles y cobertura de Wald y Anderson-Rubin. */
export default function WeakIVDistribution({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [strength, setStrength] = useState(5);
  const [seed, setSeed] = useState(SEED);
  const [ref, width] = useWidth<HTMLDivElement>(650, 260);
  const samples = useMemo(() => makeSamples(seed), [seed]);
  const result = useMemo(() => evaluate(samples, strength), [samples, strength]);
  const bins = 32, lower = -1, upper = 3.5;
  const histogram = (values: number[]) => Array.from({ length: bins }, (_, i) =>
    values.filter(value => value >= lower + i * (upper - lower) / bins
      && value < lower + (i + 1) * (upper - lower) / bins).length / REPS);
  const hOLS = histogram(result.ols), hIV = histogram(result.iv);
  const ymax = Math.max(.02, ...hOLS, ...hIV) * 1.12;
  const left = 45, right = width - 15, top = 15, bottom = 205;
  const sx = (v: number) => left + (v - lower) / (upper - lower) * (right - left);
  const sy = (v: number) => bottom - v / ymax * (bottom - top);
  const path = (hist: number[]) => hist.map((v, i) =>
    (i ? 'L' : 'M') + r2(sx(lower + (i + .5) * (upper - lower) / bins)) + ' ' + r2(sy(v))).join(' ');
  const outsideOLS = result.ols.filter(x => x < lower || x >= upper).length;
  const outsideIV = result.iv.filter(x => x < lower || x >= upper).length;
  const paragraph = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.55rem 0' };
  return <Widget layout="bottom" hint={english ? "Reduce concentration and compare tails and coverage; change the seed to repeat." : "Reduce la concentración y compara las colas y las coberturas; cambia la semilla para repetir."}
    onReset={() => { setStrength(5); setSeed(SEED); }}
    controls={<>
      <Slider label={english ? "Concentration parameter λ" : "Parámetro de concentración λ"} min={0} max={80} step={1} value={strength} onChange={setStrength} />
      <Slider label={english ? "Seed" : "Semilla"} min={SEED} max={SEED + 4} step={1} value={seed} onChange={setSeed} />
    </>}
    readouts={<>
      <Readout label={english ? "OLS median" : "Mediana OLS"} value={num(result.medianOLS, 3)} />
      <Readout label={english ? "2SLS median" : "Mediana MC2E"} value={num(result.medianIV, 3)} emphasis />
      <Readout label={english ? "Nominal 95% Wald coverage" : "Cobertura Wald nominal 95 %"} value={pct(result.wald, 1)} />
      <Readout label={english ? "Nominal 95% AR coverage" : "Cobertura AR nominal 95 %"} value={pct(result.ar, 1)} />
      <Readout label={english ? "Mean first-stage F" : "F medio de primera etapa"} value={num(result.meanF, 2)} />
    </>}>
    <p style={paragraph}>{english ? <> Each curve counts the fraction of {REPS} replicates in each interval; the vertical line marks the true effect, 1. Values outside the window do not disappear from the experiment: OLS {outsideOLS}, 2SLS {outsideIV}.</> : <> Cada curva cuenta la fracción de {REPS} réplicas que cae en cada intervalo; la línea vertical marca el efecto verdadero, 1. Los valores fuera de la ventana no desaparecen del experimento: OLS {outsideOLS}, MC2E {outsideIV}.</>}</p>
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg width="100%" height="250" viewBox={'0 0 ' + width + ' 250'} role="img" aria-label={english ? "OLS and 2SLS histograms across simulated replicates" : "Histogramas de OLS y MC2E en réplicas simuladas"}>
        <line x1={left} x2={right} y1={bottom} y2={bottom} stroke="var(--line)" />
        <line x1={left} x2={left} y1={top} y2={bottom} stroke="var(--line)" />
        <line x1={r2(sx(1))} x2={r2(sx(1))} y1={top} y2={bottom} stroke="var(--ink-2)" strokeDasharray="5 4" />
        <path d={path(hOLS)} fill="none" stroke="var(--viz-1)" strokeWidth="2.5" />
        <path d={path(hIV)} fill="none" stroke="var(--viz-2)" strokeWidth="2.5" />
        <text x={left - 4} y={top + 4} textAnchor="end" fontSize="10" fill="var(--ink-2)">{pct(ymax, 1)}</text>
        <text x={left - 4} y={bottom} textAnchor="end" fontSize="10" fill="var(--ink-2)">0</text>
        {[lower, 0, 1, 2, upper].map(v => <text key={v} x={r2(sx(v))} y={bottom + 16} textAnchor="middle" fontSize="10" fill="var(--ink-2)">{num(v, 1)}</text>)}
        <text x={r2((left + right) / 2)} y="244" textAnchor="middle" fontSize="11" fill="var(--ink-2)">{english ? 'Coefficient estimate' : 'Estimación del coeficiente'}</text>
      </svg>
    </div>
    <Legend items={[{ label: 'OLS', color: 'var(--viz-1)' }, { label: english ? '2SLS' : 'MC2E', color: 'var(--viz-2)' }]} />
    <p style={paragraph}>{english ? <> In each replicate, three normal columns are centered and orthonormalized into Q. Generate independent centered standard normals v and ε, u=0.8v+0.6ε, x=√λq₁+v and y=x+u. There is a constant, {N} observations and three excluded instruments. Strength λ is conditional concentration in this construction; the same disturbances are used as the slider moves.</> : <> En cada réplica, tres columnas normales se centran y ortonormalizan en Q. Generamos v y ε normales estándar independientes y centradas, u=0,8v+0,6ε, x=√λq₁+v e y=x+u. Hay constante, {N} observaciones y tres instrumentos excluidos. La fuerza λ es la concentración condicional de esta construcción; las mismas perturbaciones se usan al mover el deslizador.</>}</p>
    <p style={paragraph}>{english ? "Wald coverage uses the classical structural standard error and normal quantile. AR tests the true value with F on 3 and 116 degrees of freedom and is exact under this normal homoskedastic model, including λ=0. Each proportion has Monte Carlo uncertainty: near 95% the standard error is about 0.9 percentage points. These results describe the experiment, not a guarantee for heteroskedastic or dependent data." : <> La cobertura de Wald usa el error clásico estructural y cuantil normal. AR contrasta el valor verdadero con F de 3 y 116 grados de libertad y es exacto bajo este modelo normal homocedástico, también con λ=0. Cada proporción tiene incertidumbre Monte Carlo: cerca del 95 %, el error estándar es aproximadamente 0,9 puntos porcentuales. Estos resultados describen el experimento, no una garantía para datos heterocedásticos o dependientes.</>}</p>
  </Widget>;
}
