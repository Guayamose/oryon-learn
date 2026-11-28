import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout, Legend, RichText, Callout, Button, rng } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, scaleOf, linearTicks, linePath, bandPaths, f2, pctf, phi, fitCounts, fitNegBin, gammaDraw, poissonDraw, type Gen, type Tick } from './lib';

/*
  Interactivo 3 de m05-l20: sobredispersión y errores estándar.
  Pregunta: ¿qué les pasa a los intervalos de una regresión de Poisson cuando los recuentos varían más de lo que dice Poisson?
  Los recuentos se generan con log μ = 1.5 + 0.5 x y una mezcla gamma-Poisson (binomial negativa) de varianza μ + αμ².
  El lector sube α y ve: a la izquierda, una muestra con la banda que supone Poisson frente a la real; arriba a la derecha,
  la distribución de β̂₁ en 400 réplicas frente a la normal que promete Poisson y la de cuasi-Poisson; abajo, la cobertura
  real de los intervalos de Wald al 95 % con cuatro errores estándar (Poisson, cuasi-Poisson, sándwich y binomial negativa).
  Los coeficientes de Poisson siguen centrados en la verdad: lo que falla es su incertidumbre.
*/

const B0 = 1.5;
const B1 = 0.5;
const NS = [30, 60, 120, 240];
const SIMS = 400;
const Z = 1.959964;
const C_DATA = 'var(--viz-1)';
const C_POIS = 'var(--viz-2)';
const C_QUASI = 'var(--viz-5)';
const C_SAND = 'var(--viz-7)';
const C_NB = 'var(--viz-3)';
const C_TRUE = 'var(--ink-2)';
const NBINS = 30;

const design = (n: number) => Float64Array.from({ length: n }, (_, i) => -1 + (2 * (i + 0.5)) / n);

function drawCounts(x: Float64Array, alpha: number, g: Gen): Float64Array {
  const y = new Float64Array(x.length);
  for (let i = 0; i < x.length; i++) {
    const mu = Math.exp(B0 + B1 * x[i]);
    const lam = alpha > 1e-9 ? mu * alpha * gammaDraw(1 / alpha, g) : mu;
    y[i] = poissonDraw(lam, g);
  }
  return y;
}

export default function OverdispersionCoverage({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [alpha, setAlpha] = useState(0.5);
  const [nIdx, setNIdx] = useState(1);
  const [seed, setSeed] = useState(1);
  const [refA, wA] = useWidth<HTMLDivElement>(460, 260);
  const [refB, wB] = useWidth<HTMLDivElement>(340, 240);
  const n = NS[nIdx];
  const x = useMemo(() => design(n), [n]);

  /* simulación de cobertura (determinista para cada α y n) */
  const sim = useMemo(() => {
    const g = rng(9000 + n * 7 + Math.round(alpha * 100) * 131);
    const b1 = new Float64Array(SIMS);
    const hit = [0, 0, 0, 0];
    const seSum = [0, 0, 0, 0];
    let dfr = 0;
    let used = 0;
    for (let s = 0; s < SIMS; s++) {
      const y = drawCounts(x, alpha, g);
      const P = fitCounts(x, y, 0);
      if (!P.ok) continue;
      const NB = fitNegBin(x, y, P);
      const ivs: [number, number][] = [
        [P.b1, P.se],
        [P.b1, P.seQuasi],
        [P.b1, P.seSand],
        [NB.b1, NB.se],
      ];
      ivs.forEach(([b, se], j) => {
        if (Math.abs(b - B1) <= Z * se) hit[j]++;
        seSum[j] += se;
      });
      b1[used] = P.b1;
      dfr += P.deviance / (n - 2);
      used++;
    }
    let m = 0;
    for (let s = 0; s < used; s++) m += b1[s];
    m /= used;
    let v = 0;
    for (let s = 0; s < used; s++) v += (b1[s] - m) ** 2;
    const sdMC = Math.sqrt(v / (used - 1));
    return { b1: b1.slice(0, used), cov: hit.map((k) => k / used), se: seSum.map((k) => k / used), dfr: dfr / used, mean: m, sdMC };
  }, [x, n, alpha]);

  /* una muestra para el panel de datos */
  const one = useMemo(() => {
    const y = drawCounts(x, alpha, rng(77 + seed * 7919 + n));
    const P = fitCounts(x, y, 0);
    return { y, P };
  }, [x, alpha, seed, n]);

  let muBar = 0;
  for (let i = 0; i < n; i++) muBar += Math.exp(B0 + B1 * x[i]);
  muBar /= n;
  const phiTheory = 1 + alpha * muBar;

  /* panel A: datos */
  const hA = narrow ? 280 : 340;
  const mA = { l: 34, r: 10, t: 10, b: 34 };
  let ymax = 16;
  for (let i = 0; i < n; i++) ymax = Math.max(ymax, one.y[i]);
  ymax = Math.min(60, Math.ceil((ymax + 2) / 5) * 5);
  const sxA = scaleOf(-1.05, 1.05, mA.l, wA - mA.r);
  const syA = scaleOf(-1, ymax, hA - mA.b, mA.t);
  const G = 81;
  const gx = new Float64Array(G);
  const gm = new Float64Array(G);
  const gfit = new Float64Array(G);
  const tLo = new Float64Array(G);
  const tHi = new Float64Array(G);
  const pLo = new Float64Array(G);
  const pHi = new Float64Array(G);
  for (let i = 0; i < G; i++) {
    const xv = -1 + (2 * i) / (G - 1);
    const mu = Math.exp(B0 + B1 * xv);
    const mf = Math.exp(one.P.b0 + one.P.b1 * xv);
    gx[i] = xv;
    gm[i] = mu;
    gfit[i] = mf;
    const sdT = Math.sqrt(mu + alpha * mu * mu);
    tLo[i] = Math.max(0, mu - 2 * sdT);
    tHi[i] = mu + 2 * sdT;
    pLo[i] = Math.max(0, mf - 2 * Math.sqrt(mf));
    pHi[i] = mf + 2 * Math.sqrt(mf);
  }

  /* panel B: distribución de β̂₁ */
  const hB = narrow ? 190 : 160;
  const mB = { l: 12, r: 10, t: 10, b: 32 };
  const R = Math.max(4 * Math.max(sim.sdMC, sim.se[1]), 0.15);
  const lo = B1 - R;
  const hi = B1 + R;
  const counts = new Float64Array(NBINS);
  for (const b of sim.b1) {
    const k = Math.floor(((b - lo) / (hi - lo)) * NBINS);
    if (k >= 0 && k < NBINS) counts[k]++;
  }
  const bw = (hi - lo) / NBINS;
  const dens = (c: number) => c / (sim.b1.length * bw);
  const curve = (se: number) => {
    const xs: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i <= 120; i++) {
      const v = lo + ((hi - lo) * i) / 120;
      xs.push(v);
      ys.push(phi((v - B1) / se) / se);
    }
    return { xs, ys };
  };
  const cP = curve(sim.se[0]);
  const cQ = curve(sim.se[1]);
  let dmax = 0;
  for (let k = 0; k < NBINS; k++) dmax = Math.max(dmax, dens(counts[k]));
  dmax = Math.max(dmax, 1 / (Math.sqrt(2 * Math.PI) * sim.se[0])) * 1.08;
  const sxB = scaleOf(lo, hi, mB.l, wB - mB.r);
  const syB = scaleOf(0, dmax, hB - mB.b, mB.t);

  /* panel C: cobertura */
  const names = en ? ['Poisson', 'quasi-Poisson', 'sandwich', 'negative binomial'] : ['Poisson', 'cuasi-Poisson', 'sándwich', 'binomial negativa'];
  const cols = [C_POIS, C_QUASI, C_SAND, C_NB];
  const hC = 4 * 26 + 44;
  const mC = { l: 10, r: 12, t: 8, b: 34 };
  const sxC = scaleOf(0.3, 1, mC.l, wB - mC.r);
  const xTicksC: Tick[] = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].map((v) => ({ v, label: `${Math.round(v * 100)}` }));
  const rowY = (j: number) => mC.t + 8 + j * 26;

  const bad = sim.cov[0] < 0.9;
  const msg =
    alpha < 0.03
      ? 'Sin sobredispersión los cuatro intervalos cubren cerca del 95 % y $D/(n-p) \\approx 1$. Sube $\\alpha$.'
      : bad
        ? `Con $\\alpha = ${f2(alpha, 2)}$ la varianza real es unas ${f2(phiTheory, 1)} veces la de Poisson: los errores estándar de Poisson son unas $\\sqrt{${f2(phiTheory, 1)}} \\approx ${f2(Math.sqrt(phiTheory), 2)}$ veces demasiado pequeños y su intervalo cubre el ${pctf(sim.cov[0], 0)}. Las estimaciones siguen centradas (media de $\\hat\\beta_1$: ${f2(sim.mean, 3)}); falla solo la incertidumbre.`
        : `Sobredispersión leve: $D/(n-p) \\approx ${f2(sim.dfr, 2)}$. La cobertura de Poisson ya baja (${pctf(sim.cov[0], 0)}).`;
  const msgEn = alpha < 0.03
    ? 'Without overdispersion, all four intervals cover close to 95% and $D/(n-p) \\approx 1$. Increase $\\alpha$.'
    : bad
      ? `With $\\alpha = ${f2(alpha, 2)}$ the true variance is about ${f2(phiTheory, 1)} times the Poisson variance: Poisson standard errors are about $\\sqrt{${f2(phiTheory, 1)}} \\approx ${f2(Math.sqrt(phiTheory), 2)}$ times too small, and its interval covers ${pctf(sim.cov[0], 0)}. Estimates remain centered (mean $\\hat\\beta_1$: ${f2(sim.mean, 3)}); only the uncertainty fails.`
      : `Mild overdispersion: $D/(n-p) \\approx ${f2(sim.dfr, 2)}$. Poisson coverage has already fallen (${pctf(sim.cov[0], 0)}).`;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setAlpha(0.5);
        setNIdx(1);
        setSeed(1);
      }}
      hint={en ? 'Increase overdispersion $\\alpha$ and watch the Poisson bar fall while the other three remain near 95%. With small $n$, the sandwich also falls somewhat short.' : 'Sube la sobredispersión $\\alpha$ y mira caer la barra de Poisson mientras las otras tres se quedan cerca del 95 %. Con $n$ pequeño, el sándwich también se queda algo corto.'}
      controls={
        <>
          <Slider label={en ? 'Overdispersion $\\alpha$' : 'Sobredispersión $\\alpha$'} value={alpha} min={0} max={1.5} step={0.05} onChange={setAlpha} format={(v) => f2(v, 2)} />
          <Segmented label={en ? 'Sample size $n$' : 'Tamaño de la muestra $n$'} value={String(nIdx)} options={NS.map((v, i) => ({ value: String(i), label: String(v) }))} onChange={(v) => setNIdx(Number(v))} />
          <div>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another sample' : 'Otra muestra'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? '$D/(n-p)$ in this sample | mean across replications' : '$D/(n-p)$ en esta muestra | media en las réplicas'} value={`${f2(one.P.deviance / (n - 2), 2)} | ${f2(sim.dfr, 2)}`} emphasis={sim.dfr > 1.5} />
          <Readout label={en ? 'True standard deviation of $\\hat\\beta_1$ (Monte Carlo)' : 'Desviación típica real de $\\hat\\beta_1$ (Monte Carlo)'} value={f2(sim.sdMC, 4)} color={C_TRUE} />
          <Readout label={en ? 'Mean SE: Poisson | quasi-Poisson' : 'EE medio: Poisson | cuasi-Poisson'} value={`${f2(sim.se[0], 4)} | ${f2(sim.se[1], 4)}`} />
          <Readout label={en ? 'Mean SE: sandwich | negative binomial' : 'EE medio: sándwich | binomial negativa'} value={`${f2(sim.se[2], 4)} | ${f2(sim.se[3], 4)}`} />
          <Callout tone={alpha < 0.03 ? 'info' : bad ? 'warn' : 'info'}>
            <RichText text={en ? msgEn : msg} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.15fr) minmax(0, 1fr)', gap: '0.6rem 1.1rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `A sample of $n = ${n}$ counts with the Poisson fit` : `Una muestra de $n = ${n}$ recuentos con el ajuste de Poisson`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(-1, 1, 4)} yTicks={linearTicks(0, ymax, 5)} xLabel={en ? 'covariate x' : 'covariable x'} ariaLabel={en ? 'Simulated counts with the Poisson-assumed band and the true band' : 'Recuentos simulados con la banda que supone Poisson y la banda real'}>
              <path d={bandPaths(gx, tLo, tHi, sxA, syA)} fill={C_DATA} fillOpacity={0.12} />
              <path d={linePath(gx, pLo, sxA, syA)} fill="none" stroke={C_POIS} strokeWidth={1.6} strokeDasharray="6 4" />
              <path d={linePath(gx, pHi, sxA, syA)} fill="none" stroke={C_POIS} strokeWidth={1.6} strokeDasharray="6 4" />
              {Array.from({ length: n }, (_, i) => (
                <circle key={i} cx={sxA(x[i])} cy={syA(one.y[i])} r={narrow ? 2.6 : n > 120 ? 2.4 : 3.2} fill={C_DATA} fillOpacity={0.72} />
              ))}
              <path d={linePath(gx, gm, sxA, syA)} fill="none" stroke={C_TRUE} strokeWidth={1.6} strokeDasharray="2 3" />
              <path d={linePath(gx, gfit, sxA, syA)} fill="none" stroke={C_POIS} strokeWidth={2.6} />
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'counts' : 'recuentos', color: C_DATA, kind: 'dot' },
                { label: en ? 'true band $\\mu \\pm 2\\sqrt{\\mu + \\alpha\\mu^2}$' : 'banda real $\\mu \\pm 2\\sqrt{\\mu + \\alpha\\mu^2}$', color: C_DATA, kind: 'area' },
                { label: en ? 'Poisson fit and its band $\\pm 2\\sqrt{\\hat\\mu}$' : 'ajuste Poisson y su banda $\\pm 2\\sqrt{\\hat\\mu}$', color: C_POIS, kind: 'dash' },
                { label: en ? 'true mean' : 'media verdadera', color: C_TRUE, kind: 'dash' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }} ref={refB}>
          <div style={panelTitle}>
            <RichText text={en ? `Distribution of $\\hat\\beta_1$ (Poisson) across ${SIMS} replications and the normal curves implied by the standard errors` : `Distribución de $\\hat\\beta_1$ (Poisson) en ${SIMS} réplicas y las normales que prometen los errores estándar`} />
          </div>
          <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={linearTicks(lo, hi, narrow ? 4 : 5)} yTicks={[]} xLabel="β̂₁" ariaLabel={en ? 'Histogram of slope estimates with two normal curves' : 'Histograma de las estimaciones de la pendiente con dos curvas normales'}>
            {Array.from(counts, (c, k) => (
              <rect key={k} x={sxB(lo + k * bw) + 0.5} y={syB(dens(c))} width={Math.max(0, sxB(lo + (k + 1) * bw) - sxB(lo + k * bw) - 1)} height={Math.max(0, syB(0) - syB(dens(c)))} fill={C_DATA} fillOpacity={0.4} />
            ))}
            <path d={linePath(cP.xs, cP.ys, sxB, syB)} fill="none" stroke={C_POIS} strokeWidth={2.2} />
            <path d={linePath(cQ.xs, cQ.ys, sxB, syB)} fill="none" stroke={C_QUASI} strokeWidth={2.2} />
            <line x1={sxB(B1)} x2={sxB(B1)} y1={mB.t} y2={hB - mB.b} stroke={C_TRUE} strokeWidth={1.4} strokeDasharray="4 3" />
            <SvgText x={sxB(B1) + 4} y={mB.t + 11} size={10.5} color={C_TRUE}>
              β₁ = 0.5
            </SvgText>
          </Frame>
          <div style={{ marginTop: '0.25rem' }}>
            <Legend
              items={[
                { label: en ? 'simulated $\\hat\\beta_1$' : '$\\hat\\beta_1$ simulados', color: C_DATA, kind: 'area' },
                { label: en ? 'Poisson' : 'según Poisson', color: C_POIS, kind: 'line' },
                { label: en ? 'quasi-Poisson' : 'según cuasi-Poisson', color: C_QUASI, kind: 'line' },
              ]}
            />
          </div>
          <div style={{ ...panelTitle, marginTop: '0.5rem' }}>
            <RichText text={en ? 'Actual coverage of the 95% Wald intervals' : 'Cobertura real de los intervalos de Wald al 95 %'} />
          </div>
          <Frame width={wB} height={hC} m={mC} sx={sxC} sy={(v) => v} xTicks={xTicksC} yTicks={[]} xLabel={en ? 'coverage (%)' : 'cobertura (%)'} ariaLabel={en ? 'Coverage of the four intervals' : 'Cobertura de los cuatro intervalos'}>
            {sim.cov.map((c, j) => (
              <g key={j}>
                <rect x={sxC(0.3)} y={rowY(j) + 6} width={Math.max(0, sxC(Math.max(0.3, c)) - sxC(0.3))} height={13} fill={cols[j]} fillOpacity={0.88} rx={2} />
                <SvgText x={mC.l + 4} y={rowY(j) + 3} size={10.5} color="var(--ink-2)">
                  {`${names[j]}  ${pctf(c, 1)}`}
                </SvgText>
              </g>
            ))}
            <line x1={sxC(0.95)} x2={sxC(0.95)} y1={mC.t} y2={hC - mC.b} stroke="var(--ink)" strokeWidth={1.6} strokeDasharray="5 3" />
          </Frame>
        </div>
      </div>
    </Widget>
  );
}
