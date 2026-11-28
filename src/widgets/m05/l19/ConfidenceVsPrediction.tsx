import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Readout, Legend, RichText, Button, Callout, rng } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, scaleOf, linearTicks, linePath, bandPath, olsFit, tQuantile, fQuantile, Phi, f2, pctf, type Tick } from './lib';

/*
  Interactivo 3 de m05-l19: banda de confianza frente a banda de predicción.
  Pregunta: ¿qué incertidumbre hay en la recta (la media condicional) y cuál en una observación nueva?
  Datos y = 1 + 0.8 x + σ(x) ε con x ~ U(0, 10), n creciente sobre el MISMO flujo de datos (se añaden puntos, no se rehace la muestra).
  Bandas: confianza para E[y | x] (ŷ ± t s √h), predicción (ŷ ± t s √(1 + h)) y la simultánea de Working y Hotelling
  (ŷ ± √(2 F) s √h). Con n grande la de confianza se estrecha hacia la recta y la de predicción hacia ±1.96 σ.
  Debajo, la cobertura EXACTA de la banda de predicción para una observación nueva en cada x (se calcula con la normal
  verdadera, no se simula): con heterocedasticidad, la banda de anchura casi constante falla donde hay más ruido.
*/

const B0 = 1;
const B1 = 0.8;
const NS = [5, 8, 12, 20, 40, 80, 160, 400];
const NMAX = 400;
const C_PI = 'var(--viz-1)';
const C_CI = 'var(--viz-2)';
const C_SIM = 'var(--viz-5)';
const GRID = Array.from({ length: 51 }, (_, i) => (10 * i) / 50);
const DEFAULTS = { nIdx: 3, sigma: 1.5, x0: 9 };
const g = (x: number, het: boolean) => (het ? 0.2 + 0.16 * x : 1);

export default function ConfidenceVsPrediction({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [nIdx, setNIdx] = useState(DEFAULTS.nIdx);
  const [sigma, setSigma] = useState(DEFAULTS.sigma);
  const [het, setHet] = useState(false);
  const [showCI, setShowCI] = useState(true);
  const [showSim, setShowSim] = useState(false);
  const [x0, setX0] = useState(DEFAULTS.x0);
  const [seed, setSeed] = useState(0);
  const [refA, wA] = useWidth<HTMLDivElement>(620, 260);
  const n = NS[nIdx];

  const stream = useMemo(() => {
    const r = rng(77 + seed * 101);
    return Array.from({ length: NMAX }, () => ({ x: 10 * r.uniform(), z: r.normal() }));
  }, [seed]);

  const d = useMemo(() => {
    const pts = stream.slice(0, n).map((q) => ({ x: q.x, y: B0 + B1 * q.x + sigma * g(q.x, het) * q.z }));
    const fit = olsFit(pts.map((q) => [1, q.x]), pts.map((q) => q.y))!;
    const s = Math.sqrt(fit.s2);
    const df = n - 2;
    const t = tQuantile(0.975, df);
    const wh = Math.sqrt(2 * fQuantile(0.95, 2, df));
    const hOf = (x: number) => {
      const A = fit.XtXi;
      return A[0][0] + 2 * A[0][1] * x + A[1][1] * x * x;
    };
    const yhat = GRID.map((x) => fit.beta[0] + fit.beta[1] * x);
    const hv = GRID.map(hOf);
    const ci = hv.map((h) => t * s * Math.sqrt(h));
    const pi = hv.map((h) => t * s * Math.sqrt(1 + h));
    const sim = hv.map((h) => wh * s * Math.sqrt(h));
    /* cobertura exacta de la banda de predicción para una observación nueva en x */
    const cover = GRID.map((x, i) => {
      const mu = B0 + B1 * x;
      const sd = sigma * g(x, het);
      return Phi((yhat[i] + pi[i] - mu) / sd) - Phi((yhat[i] - pi[i] - mu) / sd);
    });
    return { pts, fit, s, t, hOf, yhat, ci, pi, sim, cover };
  }, [stream, n, sigma, het]);

  const mA = { l: 34, r: 10, t: 12, b: 34 };
  const hA = narrow ? 270 : 320;
  const sxA = scaleOf(0, 10, mA.l, wA - mA.r);
  const loAll = Math.min(...d.pts.map((q) => q.y), ...d.yhat.map((y, i) => y - d.pi[i]));
  const hiAll = Math.max(...d.pts.map((q) => q.y), ...d.yhat.map((y, i) => y + d.pi[i]));
  const Y_LO = Math.floor((loAll - 0.5) / 5) * 5;
  const Y_HI = Math.max(Y_LO + 15, Math.ceil((hiAll + 0.5) / 5) * 5);
  const syA = scaleOf(Y_LO, Y_HI, hA - mA.b, mA.t);
  const lo = (b: number[]) => d.yhat.map((y, i) => y - b[i]);
  const hi = (b: number[]) => d.yhat.map((y, i) => y + b[i]);
  const trueY = GRID.map((x) => B0 + B1 * x);
  const ideal = GRID.map((x) => 1.96 * sigma * g(x, het));

  const mC = { l: 34, r: 10, t: 10, b: 30 };
  const hC = narrow ? 130 : 150;
  const sxC = scaleOf(0, 10, mC.l, wA - mC.r);
  const syC = scaleOf(0.5, 1, hC - mC.b, mC.t);
  const yTicksC: Tick[] = [0.5, 0.75, 0.95, 1].map((v) => ({ v, label: v === 1 ? undefined : String(Math.round(v * 100)) }));

  const iX0 = Math.round((x0 / 10) * 50);
  const hx0 = d.hOf(x0);
  const ciW = d.t * d.s * Math.sqrt(hx0);
  const piW = d.t * d.s * Math.sqrt(1 + hx0);
  const meanCover = d.cover.reduce((s, v) => s + v, 0) / d.cover.length;
  const minCover = Math.min(...d.cover);
  const xMin = GRID[d.cover.indexOf(minCover)];
  const sigAt = sigma * g(x0, het);

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setNIdx(DEFAULTS.nIdx);
        setSigma(DEFAULTS.sigma);
        setHet(false);
        setShowCI(true);
        setShowSim(false);
        setX0(DEFAULTS.x0);
        setSeed(0);
      }}
      hint={en ? 'Increase $n$: the confidence band (orange) collapses onto the line; the prediction band (blue) approaches $\\pm 1.96\\,\\sigma$, not zero. Enable heteroscedasticity and see actual prediction-band coverage depart from 95 % below.' : 'Aumenta $n$: la banda de confianza (naranja) se colapsa sobre la recta; la de predicción (azul) tiende a $\\pm 1.96\\,\\sigma$, no a cero. Activa la heterocedasticidad y mira la tira inferior: la cobertura real de la banda de predicción deja de ser 95 %.'}
      controls={
        <>
          <Slider label={en ? 'Sample size $n$' : 'Tamaño de la muestra $n$'} value={nIdx} min={0} max={NS.length - 1} step={1} onChange={(v) => setNIdx(Math.round(v))} format={(v) => String(NS[Math.round(v)])} />
          <Slider label={en ? 'Noise $\\sigma$' : 'Ruido $\\sigma$'} value={sigma} min={0.5} max={3} step={0.1} onChange={setSigma} format={(v) => v.toFixed(1)} />
          <Slider label={en ? 'Reading point $x_0$' : 'Punto de lectura $x_0$'} value={x0} min={0} max={10} step={0.1} onChange={setX0} format={(v) => f2(v, 1)} />
          <Toggle label={en ? 'Heteroscedastic noise $\\sigma(x) = \\sigma\\,(0.2 + 0.16\\,x)$' : 'Ruido heterocedástico $\\sigma(x) = \\sigma\\,(0.2 + 0.16\\,x)$'} checked={het} onChange={setHet} />
          <Toggle label={en ? 'Confidence band for the mean' : 'Banda de confianza para la media'} checked={showCI} onChange={setShowCI} color={C_CI} />
          <Toggle label={en ? 'Working–Hotelling simultaneous band' : 'Banda simultánea de Working y Hotelling'} checked={showSim} onChange={setShowSim} color={C_SIM} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another sample' : 'Otra muestra'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? `Half-width at $x_0 = ${f2(x0, 1)}$: confidence | prediction` : `Semianchura en $x_0 = ${f2(x0, 1)}$: confianza | predicción`} value={`${f2(ciW, 2)} | ${f2(piW, 2)}`} />
          <Readout label={en ? 'Prediction limit as $n \\to \\infty$: $1.96\\,\\sigma(x_0)$' : 'Límite de la predicción con $n \\to \\infty$: $1.96\\,\\sigma(x_0)$'} value={f2(1.96 * sigAt, 2)} />
          <Readout label={en ? 'Estimate $s$ | true $\\sigma$ (averaged over $x$)' : 'Estimación $s$ | verdad $\\sigma$ (promedio en $x$)'} value={`${f2(d.s, 2)} | ${f2(sigma * Math.sqrt(het ? 1.213 : 1), 2)}`} />
          <Readout label={en ? 'Actual prediction-band coverage: mean | minimum' : 'Cobertura real de la banda de predicción: media | mínima'} value={`${pctf(meanCover, 1)} | ${pctf(minCover, 1)}`} emphasis={minCover < 0.9} />
          <Callout tone={minCover < 0.9 ? 'warn' : 'info'}>
            <RichText
              text={
                minCover < 0.9
                  ? (en ? `The prediction band assumes **one** $\\sigma$ for all $x$. With increasing variance, at $x = ${f2(xMin, 1)}$ it covers only ${pctf(minCover, 1)} of new observations, while near $x = 0$ it covers almost 100 %: 95 % holds at most *on average*, not at each point.` : `La banda de predicción asume **un solo** $\\sigma$ para todo $x$. Con la varianza creciente, en $x = ${f2(xMin, 1)}$ cubre solo el ${pctf(minCover, 1)} de las observaciones nuevas, mientras que cerca de $x = 0$ cubre casi el 100 %: el 95 % es, a lo sumo, cierto *en promedio* y falso en cada punto.`)
                  : (en ? 'With homoscedastic noise, coverage for a new observation is nearly 95 % at every $x$ (slightly sample-dependent and approaching 95 % as $n$ grows). The confidence band covers the true mean pointwise; the wider simultaneous band covers the whole true line with probability 95 %.' : `Con ruido homocedástico la cobertura de una observación nueva es casi 95 % en todo $x$ (varía un poco con la muestra y se acerca a 95 % al crecer $n$). La banda de confianza cubre la media verdadera punto a punto; la simultánea, más ancha, cubre toda la recta verdadera a la vez con probabilidad 95 %.`)
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? `Fit with $n = ${n}$ points: 95 % bands (truth: $y = ${B0} + ${B1}\\,x$)` : `Ajuste con $n = ${n}$ puntos: bandas al 95 % (verdad: $y = ${B0} + ${B1}\\,x$)`} />
        </div>
        <div ref={refA} style={{ minWidth: 0 }}>
          <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(0, 10, narrow ? 5 : 10)} yTicks={linearTicks(Y_LO, Y_HI, 6)} xLabel="x" ariaLabel={en ? 'Data, fitted line, confidence band and prediction band' : 'Datos, recta ajustada, banda de confianza y banda de predicción'}>
            <path d={bandPath(GRID, lo(d.pi), hi(d.pi), sxA, syA)} fill={C_PI} fillOpacity={0.12} stroke="none" />
            <path d={linePath(GRID, lo(d.pi), sxA, syA)} fill="none" stroke={C_PI} strokeWidth={1.6} />
            <path d={linePath(GRID, hi(d.pi), sxA, syA)} fill="none" stroke={C_PI} strokeWidth={1.6} />
            {d.pts.map((q, i) => (
              <circle key={i} cx={sxA(q.x)} cy={syA(q.y)} r={n > 80 ? 1.8 : narrow ? 2.4 : 3} fill="var(--ink-2)" fillOpacity={n > 80 ? 0.5 : 0.8} />
            ))}
            {showSim && (
              <>
                <path d={linePath(GRID, lo(d.sim), sxA, syA)} fill="none" stroke={C_SIM} strokeWidth={1.8} strokeDasharray="6 3" />
                <path d={linePath(GRID, hi(d.sim), sxA, syA)} fill="none" stroke={C_SIM} strokeWidth={1.8} strokeDasharray="6 3" />
              </>
            )}
            {showCI && (
              <>
                <path d={bandPath(GRID, lo(d.ci), hi(d.ci), sxA, syA)} fill={C_CI} fillOpacity={0.28} stroke="none" />
                <path d={linePath(GRID, lo(d.ci), sxA, syA)} fill="none" stroke={C_CI} strokeWidth={1.6} />
                <path d={linePath(GRID, hi(d.ci), sxA, syA)} fill="none" stroke={C_CI} strokeWidth={1.6} />
              </>
            )}
            <path d={linePath(GRID, d.yhat, sxA, syA)} fill="none" stroke="var(--ink)" strokeWidth={2} />
            <path d={linePath(GRID, trueY, sxA, syA)} fill="none" stroke="var(--ink-2)" strokeWidth={1.6} strokeDasharray="2 4" />
            <path d={linePath(GRID, trueY.map((v, i) => v - ideal[i]), sxA, syA)} fill="none" stroke="var(--ink-3)" strokeWidth={1.3} strokeDasharray="1 3" />
            <path d={linePath(GRID, trueY.map((v, i) => v + ideal[i]), sxA, syA)} fill="none" stroke="var(--ink-3)" strokeWidth={1.3} strokeDasharray="1 3" />
            <line x1={sxA(x0)} x2={sxA(x0)} y1={mA.t} y2={hA - mA.b} stroke="var(--ink-3)" strokeWidth={1.2} strokeDasharray="2 3" />
            <SvgText x={sxA(x0) + (x0 > 8 ? -4 : 4)} y={mA.t + 11} anchor={x0 > 8 ? 'end' : 'start'} color="var(--ink-2)" size={10.5}>
              x₀
            </SvgText>
          </Frame>
        </div>
        <div style={panelTitle}>
          <RichText text={en ? 'Actual coverage (%) of prediction band for a **new** observation at each $x$' : 'Cobertura real (%) de la banda de predicción para una observación **nueva** en cada $x$'} />
        </div>
        <Frame width={wA} height={hC} m={mC} sx={sxC} sy={syC} xTicks={linearTicks(0, 10, narrow ? 5 : 10)} yTicks={yTicksC} ariaLabel={en ? 'Exact prediction-band coverage versus x' : 'Cobertura exacta de la banda de predicción en función de x'}>
          <line x1={mC.l} x2={wA - mC.r} y1={syC(0.95)} y2={syC(0.95)} stroke="var(--ink)" strokeWidth={1.4} strokeDasharray="5 3" />
          <path d={linePath(GRID, d.cover, sxC, syC)} fill="none" stroke={C_PI} strokeWidth={2.4} />
          <line x1={sxC(x0)} x2={sxC(x0)} y1={mC.t} y2={hC - mC.b} stroke="var(--ink-3)" strokeWidth={1.2} strokeDasharray="2 3" />
          <circle cx={sxC(x0)} cy={syC(Math.max(0.5, d.cover[iX0]))} r={4} fill={C_PI} stroke="var(--viz-surface)" strokeWidth={1.5} />
        </Frame>
        <div style={{ marginTop: '0.3rem' }}>
          <Legend
            items={[
              { label: en ? 'prediction $\\hat y \\pm t\\,s\\sqrt{1 + h}$' : 'predicción $\\hat y \\pm t\\,s\\sqrt{1 + h}$', color: C_PI, kind: 'area' },
              { label: en ? 'confidence $\\hat y \\pm t\\,s\\sqrt{h}$' : 'confianza $\\hat y \\pm t\\,s\\sqrt{h}$', color: C_CI, kind: 'area' },
              { label: en ? 'simultaneous (Working and Hotelling)' : 'simultánea (Working y Hotelling)', color: C_SIM, kind: 'dash' },
              { label: en ? 'fitted line' : 'recta ajustada', color: 'var(--ink)', kind: 'line' },
              { label: en ? 'true line and $\\pm 1.96\\,\\sigma(x)$' : 'recta y $\\pm 1.96\\,\\sigma(x)$ verdaderas', color: 'var(--ink-3)', kind: 'dash' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
