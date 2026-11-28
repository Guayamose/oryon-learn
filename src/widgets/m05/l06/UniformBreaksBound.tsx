import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, Legend, RichText } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linePath, stepPath, densityBins, linearTicks, rng, f2, pow10Label, type Tick, type Scale } from './lib';

/*
  Interactivo 5 de m05-l06: cuando el soporte depende del parámetro, la cota no aplica.
  Datos iid Unif(0, θ) con θ = 1. «Cota» ingenua: 1/(n·E[s²]) = θ²/n (con s = −1/θ).
  Compara con 2X̄ (insesgado, varianza θ²/(3n)) y con el máximo corregido (n + 1)/n · X₍ₙ₎ (insesgado, varianza θ²/(n(n + 2))).
  Ambos insesgados pasan POR DEBAJO de la «cota»: el segundo, además, con otro orden de magnitud (1/n²).
  Izquierda: varianzas exactas (líneas) y simuladas (puntos) frente a n. Derecha: distribuciones muestrales con la banda ±√(cota).
*/

const R = 3000;
const NS = [2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64, 100, 150, 200];
const LNS = NS.map((n) => Math.log10(n));

export default function UniformBreaksBound({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [n, setN] = useState(20);
  const [seed, setSeed] = useState(1);
  const [refL, wL] = useWidth<HTMLDivElement>(400, 270);
  const [refR, wR] = useWidth<HTMLDivElement>(360, 250);

  const sim = useMemo(() => {
    const g = rng(seed * 4099 + n * 7 + 1);
    const mom = new Float64Array(R);
    const cor = new Float64Array(R);
    for (let r = 0; r < R; r++) {
      let s = 0;
      let mx = 0;
      for (let i = 0; i < n; i++) {
        const u = g.uniform();
        s += u;
        if (u > mx) mx = u;
      }
      mom[r] = (2 * s) / n;
      cor[r] = ((n + 1) / n) * mx;
    }
    const v = (a: Float64Array) => a.reduce((s, x) => s + (x - 1) ** 2, 0) / R;
    return { mom, cor, vMom: v(mom), vCor: v(cor) };
  }, [n, seed]);

  const bound = (k: number) => 1 / k;
  const vMomE = (k: number) => 1 / (3 * k);
  const vCorE = (k: number) => 1 / (k * (k + 2));

  /* ---------- izquierda: log-log ---------- */
  const hP = narrow ? 280 : 320;
  const mL = { l: 46, r: 12, t: 14, b: 38 };
  const ylo = Math.log10(vCorE(200)) - 0.2;
  const yhi = Math.log10(bound(2)) + 0.2;
  const sxL: Scale = scaleOf(Math.log10(2) - 0.03, Math.log10(200) + 0.03, mL.l, wL - mL.r);
  const syL: Scale = scaleOf(ylo, yhi, hP - mL.b, mL.t);
  const xT: Tick[] = [2, 5, 10, 20, 50, 100, 200].map((k) => ({ v: Math.log10(k), label: String(k) }));
  const yT: Tick[] = [];
  for (let k = Math.ceil(ylo); k <= Math.floor(yhi); k++) yT.push({ v: k, label: pow10Label(k) });
  const ln = Math.log10(n);

  /* ---------- derecha: distribuciones muestrales ---------- */
  const sdB = 1 / Math.sqrt(n);
  const Wd = Math.min(1.2, 3.2 * sdB);
  const lo = 1 - Wd;
  const hi = 1 + Wd;
  const NB = 64;
  const dM = densityBins(sim.mom, lo, hi, NB);
  const dC = densityBins(sim.cor, lo, hi, NB);
  let yMax = 0;
  for (const q of dM.dens) yMax = Math.max(yMax, q);
  for (const q of dC.dens) yMax = Math.max(yMax, q);
  yMax *= 1.1;
  const mR = { l: 12, r: 12, t: 14, b: 38 };
  const sxR: Scale = scaleOf(lo, hi, mR.l, wR - mR.r);
  const syR: Scale = scaleOf(0, yMax, hP - mR.b, mR.t);

  const reset = () => {
    setN(20);
    setSeed(1);
  };

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'With $\\theta=1$, the “bound” $\\theta^2/n$ comes from applying $1/(nI)$ with $I=E[s^2]=1/\\theta^2$. Two unbiased estimators cross below it, one by an order of magnitude: the formula is not a bound when support depends on $\\theta$.' : 'Con $\\theta=1$, la «cota» $\\theta^2/n$ sale de aplicar la fórmula $1/(nI)$ con $I=E[s^2]=1/\\theta^2$. Dos estimadores insesgados la cruzan hacia abajo, uno de ellos por un orden de magnitud: la fórmula no es una cota cuando el soporte depende de $\\theta$.'}
      controls={
        <>
          <Slider label={en ? 'Sample size $n$' : 'Tamaño muestral $n$'} value={n} min={2} max={200} step={1} onChange={setN} format={(x) => String(x)} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another batch of' : 'Otra tanda de'} {R}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Naive “bound” $\\theta^2/n$' : '«Cota» ingenua $\\theta^2/n$'} value={f2(bound(n), 5)} emphasis color="var(--ink-2)" />
          <Readout label={en ? '$\\operatorname{Var}(2\\bar X)$: simulated | exact $\\theta^2/(3n)$' : '$\\operatorname{Var}(2\\bar X)$: simulada | exacta $\\theta^2/(3n)$'} value={`${f2(sim.vMom, 5)} | ${f2(vMomE(n), 5)}`} color="var(--viz-2)" />
          <Readout label={en ? '$\\operatorname{Var}\\big(\\tfrac{n+1}{n}X_{(n)}\\big)$: simulated | exact $\\theta^2/(n(n+2))$' : '$\\operatorname{Var}\\big(\\tfrac{n+1}{n}X_{(n)}\\big)$: simulada | exacta $\\theta^2/(n(n+2))$'} value={`${f2(sim.vCor, 6)} | ${f2(vCorE(n), 6)}`} color="var(--viz-1)" />
          <Readout label={en ? 'Corrected variance / “bound” (exact $1/(n+2)$)' : 'Varianza del corregido / «cota» (exacto $1/(n+2)$)'} value={f2(vCorE(n) / bound(n), 4)} />
          <Readout label="Score $s=-1/\theta$: $E[s]$ | $\operatorname{Var}(s)$ | $E[s^2]$" value="−1 | 0 | 1" />
        </>
      }
    >
      <div style={twoCols(narrow, 1.1)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'Variance of two unbiased $\\theta$ estimators versus $n$' : 'Varianza de dos estimadores insesgados de $\\theta$ frente a $n$'} />
          </div>
          <div ref={refL} style={{ minWidth: 0 }}>
            <Frame width={wL} height={hP} m={mL} sx={sxL} sy={syL} xTicks={xT} yTicks={yT} xLabel={en ? 'n (log scale)' : 'n (escala logarítmica)'} yLabel={en ? 'variance' : 'varianza'} ariaLabel={en ? 'Variance of unbiased uniform estimators versus naive bound' : 'Varianza de estimadores insesgados de la uniforme frente a la cota ingenua'}>
              <path d={linePath(LNS, NS.map((k) => Math.log10(bound(k))), sxL, syL)} fill="none" stroke="var(--ink)" strokeWidth={2} strokeDasharray="7 4" />
              <path d={linePath(LNS, NS.map((k) => Math.log10(vMomE(k))), sxL, syL)} fill="none" stroke="var(--viz-2)" strokeWidth={2.4} />
              <path d={linePath(LNS, NS.map((k) => Math.log10(vCorE(k))), sxL, syL)} fill="none" stroke="var(--viz-1)" strokeWidth={2.4} />
              <line x1={sxL(ln)} x2={sxL(ln)} y1={mL.t} y2={hP - mL.b} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="2 4" />
              <circle cx={sxL(ln)} cy={syL(Math.log10(sim.vMom))} r={4.6} fill="var(--viz-surface)" stroke="var(--viz-2)" strokeWidth={2.2} />
              <circle cx={sxL(ln)} cy={syL(Math.log10(sim.vCor))} r={4.6} fill="var(--viz-surface)" stroke="var(--viz-1)" strokeWidth={2.2} />
              <SvgText x={sxL(Math.log10(32))} y={syL(Math.log10(bound(32))) - 9} anchor="middle" color="var(--ink)" size={10.5}>
                {en ? '“bound” θ²/n' : '«cota» θ²/n'}
              </SvgText>
              <SvgText x={sxL(Math.log10(48))} y={syL(Math.log10(vMomE(48))) + 18} anchor="end" color="var(--viz-2)" size={10.5}>
                {en ? '2X̄: slope −1' : '2X̄: pendiente −1'}
              </SvgText>
              <SvgText x={sxL(Math.log10(48))} y={syL(Math.log10(vCorE(48))) + 18} anchor="end" color="var(--viz-1)" size={10.5}>
                {en ? 'corrected max: −2' : 'máx. corregido: −2'}
              </SvgText>
            </Frame>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Sampling distribution with $n=${n}$ and band $\\pm\\sqrt{\\text{“bound”}}$` : `Distribución muestral con $n=${n}$ y banda $\\pm\\sqrt{\\text{«cota»}}$`} />
          </div>
          <div ref={refR} style={{ minWidth: 0 }}>
            <Frame width={wR} height={hP} m={mR} sx={sxR} sy={syR} xTicks={linearTicks(lo, hi, 4)} yTicks={[]} xLabel={en ? 'estimate of θ' : 'estimación de θ'} ariaLabel={en ? 'Sampling distributions of both estimators and naive bound band' : 'Distribuciones muestrales de los dos estimadores y banda de la cota ingenua'}>
              <rect x={sxR(Math.max(lo, 1 - sdB))} width={Math.max(0, sxR(Math.min(hi, 1 + sdB)) - sxR(Math.max(lo, 1 - sdB)))} y={mR.t} height={hP - mR.t - mR.b} fill="var(--ink-2)" fillOpacity={0.1} />
              <path d={stepPath(dM.dens, lo, dM.bw, sxR, syR)} fill="none" stroke="var(--viz-2)" strokeWidth={2.2} strokeLinejoin="round" />
              <path d={stepPath(dC.dens, lo, dC.bw, sxR, syR)} fill="none" stroke="var(--viz-1)" strokeWidth={2.4} strokeLinejoin="round" />
              <line x1={sxR(1)} x2={sxR(1)} y1={mR.t} y2={hP - mR.b} stroke="var(--ink)" strokeWidth={1.6} />
            </Frame>
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: '$2\\bar X$', color: 'var(--viz-2)', kind: 'line' },
            { label: en ? 'corrected maximum' : 'máximo corregido', color: 'var(--viz-1)', kind: 'line' },
            { label: en ? 'naive “bound” $\\theta^2/n$' : '«cota» ingenua $\\theta^2/n$', color: 'var(--ink)', kind: 'dash' },
            { label: en ? 'band $\\pm$ square root of “bound”' : 'banda $\\pm$ raíz de la «cota»', color: 'var(--ink-2)', kind: 'area' },
            { label: en ? 'true $\\theta$' : '$\\theta$ verdadero', color: 'var(--ink)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
