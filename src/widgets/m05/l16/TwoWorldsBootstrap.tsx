import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useEffect, useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout, Legend, RichText, Button, Callout } from '@/widgets/kit';
import {
  Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linearTicks, rng, f2, histogram, histBars, histOutline,
  POPS, STATS, truth, drawSample, bootReps, sdOf, meanOf, sortedCopy, quantSorted, ksDistance, type PopKey, type StatKey,
} from './lib';

/*
  Interactivo 1 de m05-l16: dos mundos.
  Pregunta: ¿se parece la distribución de un estadístico al remuestrear la muestra observada a su distribución
  muestral verdadera?
  Mundo real: M = 1500 muestras de tamaño n sacadas de la población, cada una con su estadístico.
  Mundo bootstrap: la muestra observada (una sola) hace de población; 1500 remuestras con reemplazo y su estadístico.
  Ambos paneles comparten eje: se ve que los centros difieren (θ frente a θ̂) y que la forma y la anchura coinciden.
  Tercer panel: las dos distribuciones centradas en su parámetro (R = θ̂ − θ y R* = θ̂* − θ̂), superpuestas.
  La animación revela las réplicas poco a poco; la distancia de Kolmogorov entre R y R* cuantifica el parecido.
*/

const NS = [10, 20, 40, 80];
const B = 1500;
const NB = 36;
const C_REAL = 'var(--viz-1)';
const C_BOOT = 'var(--viz-5)';

export default function TwoWorldsBootstrap({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const popLabels: Record<PopKey, string> = { normal: 'Normal', exp: 'Exponential', lognormal: 'Lognormal', bimodal: 'Bimodal' };
  const statLabels: Record<StatKey, string> = { mean: 'mean', median: 'median', p90: '90th percentile', sd: 'standard deviation' };
  const narrow = useNarrow();
  const [pop, setPop] = useState<PopKey>('lognormal');
  const [stat, setStat] = useState<StatKey>('mean');
  const [nIdx, setNIdx] = useState(1);
  const [seedObs, setSeedObs] = useState(4);
  const [k, setK] = useState(B);
  const [playing, setPlaying] = useState(false);
  const [refA, wA] = useWidth<HTMLDivElement>(360, 240);
  const [refC, wC] = useWidth<HTMLDivElement>(640, 260);

  const n = NS[nIdx];

  const d = useMemo(() => {
    const P = POPS[pop];
    const th = truth(P, stat);
    const f = STATS[stat].f;
    const base = (Object.keys(POPS).indexOf(pop) * 7 + ['mean', 'median', 'p90', 'sd'].indexOf(stat)) * 101 + n;
    const gR = rng(base * 13 + 5);
    const real = new Float64Array(B);
    const w = new Float64Array(n);
    for (let i = 0; i < B; i++) real[i] = f(drawSample(P, n, gR), w);
    const x = drawSample(P, n, rng(base * 31 + seedObs * 7919));
    const thHat = f(x, w);
    const boot = bootReps(x, stat, B, rng(base * 17 + seedObs * 104729));
    const sa = sortedCopy(real);
    const sb = sortedCopy(boot);
    let lo = Math.min(quantSorted(sa, B, 0.003), quantSorted(sb, B, 0.003), th, thHat);
    let hi = Math.max(quantSorted(sa, B, 0.997), quantSorted(sb, B, 0.997), th, thHat);
    const pad = 0.06 * (hi - lo);
    lo -= pad;
    hi += pad;
    const cReal = real.map((v) => v - th);
    const cBoot = boot.map((v) => v - thHat);
    const sca = sortedCopy(cReal);
    const scb = sortedCopy(cBoot);
    const m = 1.05 * Math.max(Math.abs(quantSorted(sca, B, 0.003)), Math.abs(quantSorted(sca, B, 0.997)), Math.abs(quantSorted(scb, B, 0.003)), Math.abs(quantSorted(scb, B, 0.997)));
    const full = histogram(real, B, lo, hi, NB);
    const fullB = histogram(boot, B, lo, hi, NB);
    let ymax = 1;
    for (let b = 0; b < NB; b++) ymax = Math.max(ymax, full[b], fullB[b]);
    const cfull = histogram(cReal, B, -m, m, NB);
    const cfullB = histogram(cBoot, B, -m, m, NB);
    let cymax = 1;
    for (let b = 0; b < NB; b++) cymax = Math.max(cymax, cfull[b], cfullB[b]);
    return { th, thHat, real, boot, cReal, cBoot, lo, hi, m, ymax: ymax * 1.12, cymax: cymax * 1.12 };
  }, [pop, stat, n, seedObs]);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setK((v) => {
        if (v >= B) {
          setPlaying(false);
          return B;
        }
        return Math.min(B, v + 30);
      });
    }, 40);
    return () => window.clearInterval(id);
  }, [playing]);

  const kk = Math.max(k, 1);
  const seReal = sdOf(d.real, kk);
  const seBoot = sdOf(d.boot, kk);
  const biasReal = meanOf(d.real, kk) - d.th;
  const biasBoot = meanOf(d.boot, kk) - d.thHat;
  const ks = k >= 30 ? ksDistance(d.cReal.subarray(0, k), d.cBoot.subarray(0, k)) : NaN;

  const countsR = histogram(d.real, kk, d.lo, d.hi, NB);
  const countsB = histogram(d.boot, kk, d.lo, d.hi, NB);
  const ccR = histogram(d.cReal, kk, -d.m, d.m, NB).map((v) => (v * B) / kk);
  const ccB = histogram(d.cBoot, kk, -d.m, d.m, NB).map((v) => (v * B) / kk);

  const hP = narrow ? 200 : 230;
  const hC = narrow ? 190 : 210;
  const mA = { l: 32, r: 10, t: 14, b: 36 };
  const sxA = scaleOf(d.lo, d.hi, mA.l, wA - mA.r);
  const syA = scaleOf(0, d.ymax, hP - mA.b, mA.t);
  const sxC = scaleOf(-d.m, d.m, mA.l, wC - mA.r);
  const syC = scaleOf(0, d.cymax, hC - mA.b, mA.t);
  const xt = linearTicks(d.lo, d.hi, narrow ? 4 : 5);
  const yt = linearTicks(0, d.ymax, 3);

  const reset = () => {
    setPop('lognormal');
    setStat('mean');
    setNIdx(1);
    setSeedObs(4);
    setK(B);
    setPlaying(false);
  };

  const sdRatio = seBoot / seReal;
  const message = `El error estándar bootstrap es ${f2(seBoot, 3)} frente al real ${f2(seReal, 3)} (cociente ${f2(sdRatio, 2)}). Los centros difieren en $\\hat\\theta - \\theta = ${f2(d.thHat - d.th, 3)}$, y es normal: lo que se copia es la forma y la anchura, no la posición. Pulsa «Otra muestra observada» y verás que el cociente cambia: el bootstrap hereda el azar de la muestra que le toca.`;

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={reset}
      hint={en ? "Press “Replay animation” and watch both histograms fill. Change the statistic and population and request several observed samples: the bootstrap approximately copies the width (better for larger $n$), but centers on $\\hat\\theta$, not $\\theta$." : "Pulsa «Repetir animación» y mira cómo se llenan los dos histogramas. Cambia el estadístico y la población, y pide varias muestras observadas: el bootstrap copia aproximadamente la anchura (mejor cuanto mayor es $n$), pero se centra en $\\hat\\theta$, no en $\\theta$."}
      controls={
        <>
          <Segmented label={en ? "Population" : "Población"} value={pop} options={(Object.keys(POPS) as PopKey[]).map((p) => ({ value: p, label: en ? popLabels[p] : POPS[p].label }))} onChange={(v) => setPop(v as PopKey)} />
          <Segmented label={en ? "Statistic" : "Estadístico"} value={stat} options={(['mean', 'median', 'p90', 'sd'] as StatKey[]).map((s) => ({ value: s, label: en ? statLabels[s] : STATS[s].label }))} onChange={(v) => setStat(v as StatKey)} />
          <Slider label={en ? "Sample size $n$" : "Tamaño de la muestra $n$"} value={nIdx} min={0} max={NS.length - 1} step={1} onChange={(v) => setNIdx(Math.round(v))} format={(v) => String(NS[Math.round(v)])} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setSeedObs((s) => s + 1)}>{en ? "Another observed sample" : "Otra muestra observada"}</Button>
            <Button
              variant="primary"
              onClick={() => {
                setK(0);
                setPlaying(true);
              }}
            >{en ? "Replay animation" : "\n              Repetir animación\n            "}</Button>
            {playing && <Button onClick={() => setPlaying(false)}>{en ? "Pause" : "Pausa"}</Button>}
            {!playing && k < B && <Button onClick={() => setK(B)}>{en ? "Show all" : "Mostrar todo"}</Button>}
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Parameter $\\theta$ | estimate $\\hat\\theta$" : "Parámetro $\\theta$ | estimación $\\hat\\theta$"} value={`${f2(d.th, 3)} | ${f2(d.thHat, 3)}`} />
          <Readout label={en ? "Standard error: real | bootstrap" : "Error estándar: real | bootstrap"} value={`${f2(seReal, 3)} | ${f2(seBoot, 3)}`} emphasis color={C_BOOT} />
          <Readout label={en ? "Bias: real mean $-\\theta$ | bootstrap mean $-\\hat\\theta$" : "Sesgo: media real $-\\theta$ | media bootstrap $-\\hat\\theta$"} value={`${f2(biasReal, 3)} | ${f2(biasBoot, 3)}`} />
          <Readout label={en ? "Kolmogorov distance between $R$ and $R^\\ast$" : "Distancia de Kolmogorov entre $R$ y $R^\\ast$"} value={Number.isFinite(ks) ? f2(ks, 3) : (en ? "waiting for replicates" : 'esperando réplicas')} />
          <Readout label={en ? "Replicates shown in each world" : "Réplicas mostradas en cada mundo"} value={en ? `${k} of ${B}` : `${k} de ${B}`} />
          {k >= 300 && (
            <Callout tone="info">
              <RichText text={en ? `The bootstrap standard error is ${f2(seBoot, 3)}, compared with the true ${f2(seReal, 3)} (ratio ${f2(sdRatio, 2)}). The centers differ by $\\hat\\theta - \\theta = ${f2(d.thHat - d.th, 3)}$, as expected: the shape and width are copied, not the location. Press “Another observed sample” to see the ratio change: bootstrap inherits the randomness of the sample it receives.` : message} />
            </Callout>
          )}
        </>
      }
    >
      <div style={twoCols(narrow, 1)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Real world: samples of size $n = ${n}$ drawn from the population` : `Mundo real: muestras de tamaño $n = ${n}$ sacadas de la población`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hP} m={mA} sx={sxA} sy={syA} xTicks={xt} yTicks={yt} xLabel={en ? `sample ${statLabels[stat]}` : `${STATS[stat].label} de la muestra`} ariaLabel={en ? "Histogram of the true sampling distribution of the statistic" : "Histograma de la distribución muestral verdadera del estadístico"}>
              {histBars(countsR, d.lo, d.hi, sxA, syA, C_REAL, 0.85, 'r')}
              <line x1={sxA(d.th)} x2={sxA(d.th)} y1={mA.t} y2={hP - mA.b} stroke="var(--ink)" strokeWidth={1.8} strokeDasharray="5 3" />
              <SvgText x={sxA(d.th) + 4} y={mA.t + 11} color="var(--ink)" size={10.5}>
                θ
              </SvgText>
            </Frame>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Bootstrap world: resamples from the single observed sample" : "Mundo bootstrap: remuestras de la única muestra observada"} />
          </div>
          <div style={{ minWidth: 0 }}>
            <Frame width={wA} height={hP} m={mA} sx={sxA} sy={syA} xTicks={xt} yTicks={yt} xLabel={en ? `resample ${statLabels[stat]}` : `${STATS[stat].label} de la remuestra`} ariaLabel={en ? "Histogram of the bootstrap distribution of the statistic" : "Histograma de la distribución bootstrap del estadístico"}>
              {histBars(countsB, d.lo, d.hi, sxA, syA, C_BOOT, 0.85, 'b')}
              <line x1={sxA(d.th)} x2={sxA(d.th)} y1={mA.t} y2={hP - mA.b} stroke="var(--ink-3)" strokeWidth={1.4} strokeDasharray="5 3" />
              <line x1={sxA(d.thHat)} x2={sxA(d.thHat)} y1={mA.t} y2={hP - mA.b} stroke="var(--ink)" strokeWidth={2} />
              <SvgText x={sxA(d.thHat) + (sxA(d.thHat) > sxA(d.th) ? 4 : -4)} y={mA.t + 24} anchor={sxA(d.thHat) > sxA(d.th) ? 'start' : 'end'} color="var(--ink)" size={10.5}>
                θ̂
              </SvgText>
              <SvgText x={sxA(d.th) + (sxA(d.thHat) > sxA(d.th) ? -4 : 4)} y={mA.t + 11} anchor={sxA(d.thHat) > sxA(d.th) ? 'end' : 'start'} color="var(--ink-3)" size={10.5}>
                θ
              </SvgText>
            </Frame>
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.5rem', minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? "Both centered distributions: $R = \\hat\\theta - \\theta$ (real) versus $R^\\ast = \\hat\\theta^\\ast - \\hat\\theta$ (bootstrap)" : "Las dos distribuciones centradas: $R = \\hat\\theta - \\theta$ (real) frente a $R^\\ast = \\hat\\theta^\\ast - \\hat\\theta$ (bootstrap)"} />
        </div>
        <div ref={refC} style={{ minWidth: 0 }}>
          <Frame width={wC} height={hC} m={mA} sx={sxC} sy={syC} xTicks={linearTicks(-d.m, d.m, narrow ? 4 : 7)} yTicks={[]} xLabel={en ? "estimation error (statistic minus its center)" : "error de estimación (estadístico menos su centro)"} ariaLabel={en ? "Overlay of the true error and bootstrap error distributions" : "Superposición de la distribución del error real y del error bootstrap"}>
            <path d={histOutline(ccR, -d.m, d.m, sxC, syC)} fill={C_REAL} fillOpacity={0.18} stroke={C_REAL} strokeWidth={2} strokeLinejoin="round" />
            <path d={histOutline(ccB, -d.m, d.m, sxC, syC)} fill={C_BOOT} fillOpacity={0.14} stroke={C_BOOT} strokeWidth={2} strokeLinejoin="round" />
            <line x1={sxC(0)} x2={sxC(0)} y1={mA.t} y2={hC - mA.b} stroke="var(--ink)" strokeWidth={1.2} strokeDasharray="4 3" />
          </Frame>
        </div>
        <div style={{ marginTop: '0.3rem' }}>
          <Legend
            items={[
              { label: (en ? "real world, sampling distribution" : 'mundo real, distribución muestral'), color: C_REAL, kind: 'area' },
              { label: (en ? "bootstrap world" : 'mundo bootstrap'), color: C_BOOT, kind: 'area' },
              { label: (en ? "parameter θ" : 'parámetro θ'), color: 'var(--ink)', kind: 'dash' },
              { label: (en ? "estimate θ̂" : 'estimación θ̂'), color: 'var(--ink)', kind: 'line' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
