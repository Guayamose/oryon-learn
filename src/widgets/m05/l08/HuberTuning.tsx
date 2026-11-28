import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Legend, RichText, Button } from '@/widgets/kit';
import {
  Frame,
  SvgText,
  useNarrow,
  useWidth,
  panelTitle,
  twoCols,
  scaleOf,
  linearTicks,
  linePath,
  rng,
  f2,
  pctf,
  Phi,
  huberPsi,
  huberEff,
  huberGES,
  huberBias,
  medianBias,
  huberMinimaxEps,
  huberLocation,
  medianOf,
  bisect,
} from './lib';

/*
  Interactivo 4 de m05-l08: afinando Huber.
  Pregunta: ¿qué compra y qué cuesta la constante k del estimador de Huber?
  El lector mueve k, la fracción de contaminación ε y la posición x₀ de los datos contaminantes.
  Panel 1: función de influencia de la media (recta), la mediana (escalón) y Huber (rampa acotada en ±k/(2Φ(k) − 1)).
  Panel 2: eficiencia asintótica bajo la normal frente a k; k = 1.345 da el 95 %.
  Panel 3: sesgo asintótico bajo (1 − ε)N(0, 1) + ε δ_{x₀} frente a k, con el de la mediana y el de la media.
  Panel 4: una muestra de 80 puntos con esa contaminación y las tres estimaciones (Huber con escala MAD).
  Escala conocida igual a 1 en los paneles 1 a 3, como en el análisis de Huber (1964).
*/

const NS = 80;
const KS = Array.from({ length: 121 }, (_, i) => (3 * i) / 120);
const C_MEAN = 'var(--viz-8)';
const C_MED = 'var(--viz-7)';
const C_HUB = 'var(--viz-1)';

export default function HuberTuning({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [k, setK] = useState(1.345);
  const [eps, setEps] = useState(0.1);
  const [x0, setX0] = useState(6);
  const [seed, setSeed] = useState(3);
  const [ref1, w1] = useWidth<HTMLDivElement>(360, 240);
  const [ref2, w2] = useWidth<HTMLDivElement>(360, 240);
  const [ref3, w3] = useWidth<HTMLDivElement>(360, 240);
  const [ref4, w4] = useWidth<HTMLDivElement>(360, 240);

  const eff = huberEff(k);
  const ges = huberGES(k);
  const bH = huberBias(k, eps, x0);
  const bMed = medianBias(eps, x0);
  const bMean = eps * x0;
  const kMinimax = eps > 0.0005 ? bisect((kk) => huberMinimaxEps(kk) - eps, 0.02, 5) : Infinity;

  const effCurve = useMemo(() => KS.map(huberEff), []);
  const biasCurve = useMemo(() => KS.map((kk) => huberBias(kk, eps, x0)), [eps, x0]);

  const sample = useMemo(() => {
    const g = rng(seed * 6151 + 7);
    const xs: number[] = [];
    const bad: boolean[] = [];
    const jit: number[] = [];
    const nBad = Math.round(eps * NS);
    for (let i = 0; i < NS; i++) {
      const isBad = i < nBad;
      xs.push(isBad ? g.normal(x0, 0.5) : g.normal());
      bad.push(isBad);
      jit.push(g.uniform());
    }
    return { xs, bad, jit };
  }, [seed, eps, x0]);

  const est = useMemo(() => {
    const med = medianOf(sample.xs);
    const mad = medianOf(sample.xs.map((v) => Math.abs(v - med))) / 0.6744897501960817;
    const mean = sample.xs.reduce((a, b) => a + b, 0) / NS;
    return { mean, med, mad, hub: huberLocation(sample.xs, Math.max(k, 1e-3), mad, med) };
  }, [sample, k]);

  /* panel 1: función de influencia */
  const h1 = narrow ? 220 : 240;
  const m1 = { l: 36, r: 10, t: 14, b: 34 };
  const s1x = scaleOf(-5, 5, m1.l, w1 - m1.r);
  const s1y = scaleOf(-3.2, 3.2, h1 - m1.b, m1.t);
  const xsIF = Array.from({ length: 401 }, (_, i) => -5 + (10 * i) / 400);
  const den = 2 * Phi(k) - 1;
  const ifH = xsIF.map((x) => (k <= 1e-6 ? Math.sign(x) * Math.sqrt(Math.PI / 2) : huberPsi(x, k) / den));

  /* panel 2: eficiencia */
  const h2 = narrow ? 200 : 240;
  const m2 = { l: 40, r: 10, t: 14, b: 34 };
  const s2x = scaleOf(0, 3, m2.l, w2 - m2.r);
  const s2y = scaleOf(0.6, 1, h2 - m2.b, m2.t);

  /* panel 3: sesgo */
  const bTop = Math.max(0.3, Math.min(bMean, Math.max(...biasCurve) * 1.35));
  const h3 = narrow ? 200 : 240;
  const m3 = { l: 40, r: 10, t: 14, b: 34 };
  const s3x = scaleOf(0, 3, m3.l, w3 - m3.r);
  const s3y = scaleOf(0, bTop, h3 - m3.b, m3.t);

  /* panel 4: muestra */
  const lo4 = -4;
  const hi4 = Math.max(4, x0 + 2);
  const h4 = narrow ? 150 : 170;
  const m4 = { l: 12, r: 12, t: 30, b: 34 };
  const s4x = scaleOf(lo4, hi4, m4.l, w4 - m4.r);
  const s4y = scaleOf(0, 1, h4 - m4.b, m4.t);

  const reset = () => {
    setK(1.345);
    setEps(0.1);
    setX0(6);
    setSeed(3);
  };

  const markers = [
    { v: est.mean, c: C_MEAN, t: 'media' },
    { v: est.med, c: C_MED, t: 'mediana' },
    { v: est.hub, c: C_HUB, t: 'Huber' },
  ].sort((a, b) => a.v - b.v);

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? 'Move $k$ toward 0 (median) and 3 (nearly the mean) and watch efficiency and bias change together. Press “k = 1.345” for the classical choice.' : 'Lleva $k$ hacia 0 (mediana) y hacia 3 (casi la media) y mira cómo se mueven a la vez la eficiencia y el sesgo. Pulsa «k = 1.345» para la elección clásica.'}
      controls={
        <>
          <Slider label={en ? 'Huber constant $k$' : 'Constante $k$ de Huber'} value={k} min={0} max={3} step={0.005} onChange={setK} format={(v) => f2(v, 3)} />
          <Slider label={en ? 'Contamination $\\varepsilon$' : 'Contaminación $\\varepsilon$'} value={eps} min={0} max={0.3} step={0.01} onChange={setEps} format={(v) => pctf(v, 0)} />
          <Slider label={en ? 'Contaminant location $x_0$' : 'Posición $x_0$ de los datos contaminantes'} value={x0} min={2} max={12} step={0.1} onChange={setX0} format={(v) => f2(v, 1)} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => setK(1.345)}>
              k = 1.345
            </Button>
            {Number.isFinite(kMinimax) && kMinimax <= 3 && <Button onClick={() => setK(Math.round(kMinimax * 1000) / 1000)}>{`minimax k ${en ? 'for' : 'para'} ε = ${pctf(eps, 0)}`}</Button>}
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another sample' : 'Otra muestra'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Efficiency under the normal' : 'Eficiencia bajo la normal'} value={pctf(eff)} emphasis color={C_HUB} />
          <Readout label={en ? 'Gross-error sensitivity $\\gamma^*$' : 'Sensibilidad a errores groseros $\\gamma^*$'} value={f2(ges, 3)} />
          <Readout label={en ? 'Asymptotic bias: Huber | median | mean' : 'Sesgo asintótico: Huber | mediana | media'} value={`${f2(bH, 3)} | ${f2(bMed, 3)} | ${f2(bMean, 3)}`} emphasis />
          <Readout label={en ? 'Minimax $k$ for this $\\varepsilon$' : '$k$ minimax para este $\\varepsilon$'} value={Number.isFinite(kMinimax) ? f2(kMinimax, 3) : (en ? '∞ (no contamination)' : '∞ (sin contaminación)')} />
          <Readout label={en ? 'Sample: mean | median | Huber' : 'Muestra: media | mediana | Huber'} value={`${f2(est.mean, 3)} | ${f2(est.med, 3)} | ${f2(est.hub, 3)}`} />
        </>
      }
    >
      <div style={twoCols(narrow, 1)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'Influence function $\\mathrm{IF}(x)$ under $\\mathcal{N}(0, 1)$' : 'Función de influencia $\\mathrm{IF}(x)$ bajo $\\mathcal{N}(0, 1)$'} />
          </div>
          <div ref={ref1} style={{ minWidth: 0 }}>
            <Frame width={w1} height={h1} m={m1} sx={s1x} sy={s1y} xTicks={linearTicks(-5, 5, 5)} yTicks={linearTicks(-3, 3, 3)} xLabel="x" ariaLabel={en ? 'Influence functions of mean, median and Huber estimator' : 'Funciones de influencia de la media, la mediana y el estimador de Huber'}>
              <rect x={s1x(-k)} y={m1.t} width={Math.max(0, s1x(k) - s1x(-k))} height={h1 - m1.b - m1.t} fill={C_HUB} fillOpacity={0.07} />
              <line x1={s1x(-5)} x2={s1x(5)} y1={s1y(-5)} y2={s1y(5)} stroke={C_MEAN} strokeWidth={1.6} strokeOpacity={0.75} />
              <path d={`M${s1x(-5)},${s1y(-1.2533)}L${s1x(0)},${s1y(-1.2533)}M${s1x(0)},${s1y(1.2533)}L${s1x(5)},${s1y(1.2533)}`} stroke={C_MED} strokeWidth={1.6} strokeOpacity={0.75} fill="none" />
              <path d={linePath(xsIF, ifH, s1x, s1y)} fill="none" stroke={C_HUB} strokeWidth={2.8} />
              <line x1={s1x(-5)} x2={s1x(5)} y1={s1y(ges)} y2={s1y(ges)} stroke={C_HUB} strokeDasharray="3 3" strokeOpacity={0.7} />
              <SvgText x={s1x(-4.8)} y={s1y(ges) - 5} color={C_HUB} size={10.5}>
                {`γ* = ${f2(ges, 2)}`}
              </SvgText>
            </Frame>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'Asymptotic efficiency versus the mean under normality' : 'Eficiencia asintótica frente a la media, bajo la normal'} />
          </div>
          <div ref={ref2} style={{ minWidth: 0 }}>
            <Frame width={w2} height={h2} m={m2} sx={s2x} sy={s2y} xTicks={linearTicks(0, 3, 6)} yTicks={linearTicks(0.6, 1, 4)} xLabel="k" ariaLabel={en ? 'Huber estimator efficiency versus k' : 'Eficiencia del estimador de Huber en función de k'}>
              <line x1={s2x(0)} x2={s2x(3)} y1={s2y(0.95)} y2={s2y(0.95)} stroke="var(--ink-3)" strokeDasharray="3 3" />
              <line x1={s2x(1.345)} x2={s2x(1.345)} y1={m2.t} y2={h2 - m2.b} stroke="var(--ink-3)" strokeDasharray="3 3" />
              <line x1={s2x(0)} x2={s2x(3)} y1={s2y(2 / Math.PI)} y2={s2y(2 / Math.PI)} stroke={C_MED} strokeDasharray="5 4" strokeOpacity={0.8} />
              <path d={linePath(KS, effCurve, s2x, s2y)} fill="none" stroke={C_HUB} strokeWidth={2.6} />
              <circle cx={s2x(k)} cy={s2y(eff)} r={5.5} fill={C_HUB} stroke="var(--viz-surface)" strokeWidth={1.5} />
              <SvgText x={s2x(3) - 4} y={s2y(2 / Math.PI) - 5} anchor="end" color={C_MED} size={10.5}>
                {en ? 'median 2/π' : 'mediana 2/π'}
              </SvgText>
              <SvgText x={s2x(1.345) + 4} y={s2y(0.95) + 14} color="var(--ink-2)" size={10.5}>
                {en ? '95 % at k = 1.345' : '95 % en k = 1.345'}
              </SvgText>
            </Frame>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `A sample of ${NS} with ${pctf(eps, 0)} contaminated around $x_0 = ${f2(x0, 1)}$` : `Una muestra de ${NS} con el ${pctf(eps, 0)} contaminado en torno a $x_0 = ${f2(x0, 1)}$`} />
          </div>
          <div ref={ref4} style={{ minWidth: 0 }}>
            <Frame width={w4} height={h4} m={m4} sx={s4x} sy={s4y} xTicks={linearTicks(lo4, hi4, 6)} yTicks={[]} xLabel="x" ariaLabel={en ? 'Contaminated sample and mean, median and Huber estimates' : 'Muestra contaminada y estimaciones de media, mediana y Huber'}>
              <line x1={s4x(0)} x2={s4x(0)} y1={m4.t} y2={h4 - m4.b} stroke="var(--ink)" strokeWidth={1.2} strokeDasharray="2 3" />
              {sample.xs.map((v, i) => (
                <circle key={i} cx={s4x(v)} cy={s4y(0.12 + 0.5 * sample.jit[i])} r={3.2} fill={sample.bad[i] ? 'var(--viz-5)' : 'var(--ink-3)'} fillOpacity={0.75} />
              ))}
              {markers.map((q) => (
                <line key={q.t} x1={s4x(q.v)} x2={s4x(q.v)} y1={s4y(0)} y2={s4y(0.92)} stroke={q.c} strokeWidth={2.6} />
              ))}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'mean' : 'media', color: C_MEAN, kind: 'line' },
                { label: en ? 'median' : 'mediana', color: C_MED, kind: 'line' },
                { label: en ? 'Huber (MAD scale)' : 'Huber (escala MAD)', color: C_HUB, kind: 'line' },
                { label: en ? 'contaminants' : 'datos contaminantes', color: 'var(--viz-5)', kind: 'dot' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={`${en ? 'Asymptotic bias with' : 'Sesgo asintótico con'} $\\varepsilon = ${pctf(eps, 0).replace(/\s%/, '\\,\\%')}$ ${en ? 'at' : 'en'} $x_0 = ${f2(x0, 1)}$`} />
          </div>
          <div ref={ref3} style={{ minWidth: 0 }}>
            <Frame width={w3} height={h3} m={m3} sx={s3x} sy={s3y} xTicks={linearTicks(0, 3, 6)} yTicks={linearTicks(0, bTop, 4)} xLabel="k" ariaLabel={en ? 'Asymptotic bias of Huber estimator versus k' : 'Sesgo asintótico del estimador de Huber en función de k'}>
              {bMean <= bTop * 1.001 && <line x1={s3x(0)} x2={s3x(3)} y1={s3y(bMean)} y2={s3y(bMean)} stroke={C_MEAN} strokeDasharray="5 4" />}
              <line x1={s3x(0)} x2={s3x(3)} y1={s3y(bMed)} y2={s3y(bMed)} stroke={C_MED} strokeDasharray="5 4" strokeOpacity={0.8} />
              {Number.isFinite(kMinimax) && kMinimax <= 3 && <line x1={s3x(kMinimax)} x2={s3x(kMinimax)} y1={m3.t} y2={h3 - m3.b} stroke="var(--ink-3)" strokeDasharray="3 3" />}
              {Number.isFinite(kMinimax) && kMinimax <= 3 && (
                <SvgText x={s3x(kMinimax) + (kMinimax > 2.2 ? -4 : 4)} y={h3 - m3.b - 6} anchor={kMinimax > 2.2 ? 'end' : 'start'} color="var(--ink-3)" size={10.5}>
                  k minimax
                </SvgText>
              )}
              <path d={linePath(KS, biasCurve, s3x, s3y)} fill="none" stroke={C_HUB} strokeWidth={2.6} />
              <circle cx={s3x(k)} cy={s3y(bH)} r={5.5} fill={C_HUB} stroke="var(--viz-surface)" strokeWidth={1.5} />
              <SvgText x={s3x(3) - 4} y={s3y(bMed) + 14} anchor="end" color={C_MED} size={10.5}>
                {en ? 'median' : 'mediana'}
              </SvgText>
              <SvgText x={s3x(3) - 4} y={bMean <= bTop * 1.001 ? s3y(bMean) - 5 : m3.t + 12} anchor="end" color={C_MEAN} size={10.5}>
                {en ? (bMean <= bTop * 1.001 ? 'mean' : `mean: ${f2(bMean, 2)} (off scale)`) : (bMean <= bTop * 1.001 ? 'media' : `media: ${f2(bMean, 2)} (fuera de escala)`)}
              </SvgText>
            </Frame>
          </div>
        </div>
      </div>
    </Widget>
  );
}
