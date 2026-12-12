import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, Legend, RichText } from '@/widgets/kit';
import {
  Frame,
  SvgText,
  useNarrow,
  useWidth,
  panelTitle,
  twoCols,
  scaleOf,
  linePath,
  stepPath,
  linearTicks,
  rng,
  f2,
  tSample,
  avMean,
  avMedian,
  avTrimmed,
  medianSorted,
  trimmedSorted,
  mean,
  densityBins,
  type Tick,
} from './lib';

/*
  Interactivo 2 de m05-l04: media o mediana, decide la cola.
  Pregunta: ¿a partir de qué grosor de cola deja de ser la media el mejor estimador de un centro simétrico?
  Datos iid t_ν(0). Panel izquierdo: eficiencia relativa asintótica de la mediana y de la media α-recortada frente a la media,
  Var_as(media)/Var_as(T), en escala logarítmica, en función de ν (la curva exacta, por integración numérica; no es una simulación).
  Panel derecho: la distribución muestral simulada (R = 1500) de los tres estimadores con n datos, que hace visible lo que dicen las curvas.
*/

const R = 1500;
const VMAX = 2.4; // log10 ν; a la derecha del todo, ν = ∞
const nuOf = (v: number) => (v > 2.35 ? Infinity : Math.round(10 ** v * 100) / 100);
const xOf = (nu: number) => (nu === Infinity ? VMAX : Math.log10(nu));
const YLO = Math.log10(0.4);
const YHI = Math.log10(24);
const Y_TICKS: Tick[] = [0.5, 1, 2, 5, 10, 20].map((v) => ({ v: Math.log10(v), label: String(v) }));
const X_TICKS: Tick[] = [
  { v: 0, label: '1' },
  { v: Math.log10(2), label: '2' },
  { v: Math.log10(5), label: '5' },
  { v: 1, label: '10' },
  { v: Math.log10(30), label: '30' },
  { v: 2, label: '100' },
  { v: VMAX, label: '∞' },
];
const GRID = [...Array.from({ length: 78 }, (_, i) => (2.3 * i) / 77), VMAX];
const ARE_START = GRID.findIndex((g) => g > Math.log10(2));

/** ν* donde la mediana iguala a la media: Var_as(media) = Var_as(mediana). */
const NU_STAR = (() => {
  let lo = 3;
  let hi = 8;
  for (let i = 0; i < 50; i++) {
    const mid = 0.5 * (lo + hi);
    if (avMean(mid) / avMedian(mid) > 1) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
})();

export default function EfficiencyTailsSlider({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [v, setV] = useState(0.6);
  const [alpha, setAlpha] = useState(0.2);
  const [n, setN] = useState(60);
  const [seed, setSeed] = useState(1);
  const [refA, wA] = useWidth<HTMLDivElement>(430, 260);
  const [refB, wB] = useWidth<HTMLDivElement>(340, 240);

  const nu = nuOf(v);

  /* ---------- curvas exactas ---------- */
  const curves = useMemo(() => {
    const med: number[] = [];
    const trim: number[] = [];
    for (const g of GRID) {
      const nn = g >= VMAX ? Infinity : 10 ** g;
      const am = avMean(nn);
      med.push(am / avMedian(nn));
      trim.push(am / avTrimmed(nn, alpha));
    }
    return { med, trim };
  }, [alpha]);
  const clip = (a: number[]) => a.map((e) => Math.log10(Math.min(Math.max(e, 0.01), 23.5)));
  const lMed = clip(curves.med);
  const lTrim = clip(curves.trim);

  // cruce de la media recortada con la media (si existe)
  const crossTrim = useMemo(() => {
    for (let i = 1; i < GRID.length - 1; i++) {
      const a = curves.trim[i - 1];
      const b = curves.trim[i];
      if (Number.isFinite(a) && a > 1 && b <= 1) return GRID[i - 1] + ((a - 1) / (a - b)) * (GRID[i] - GRID[i - 1]);
    }
    return null;
  }, [curves]);

  const here = useMemo(() => {
    const am = avMean(nu);
    const amed = avMedian(nu);
    const atr = avTrimmed(nu, alpha);
    return { am, amed, atr, effMed: am / amed, effTrim: am / atr };
  }, [nu, alpha]);

  /* ---------- simulación ---------- */
  const sim = useMemo(() => {
    const g = rng(seed * 6007 + n * 17 + Math.round(v * 100));
    const me = new Float64Array(R);
    const md = new Float64Array(R);
    const tr = new Float64Array(R);
    const x = new Float64Array(n);
    for (let r = 0; r < R; r++) {
      for (let i = 0; i < n; i++) x[i] = tSample(nu, g);
      me[r] = mean(x);
      x.sort();
      md[r] = medianSorted(x);
      tr[r] = trimmedSorted(x, alpha);
    }
    const vr = (a: Float64Array) => {
      const m = mean(a);
      let s = 0;
      for (const e of a) s += (e - m) ** 2;
      return s / (R - 1);
    };
    return { me, md, tr, vMe: n * vr(me), vMd: n * vr(md), vTr: n * vr(tr) };
  }, [nu, n, alpha, seed, v]);

  /* ---------- panel A ---------- */
  const hA = narrow ? 290 : 330;
  const mA = { l: 40, r: 12, t: 22, b: 38 };
  const sxA = scaleOf(0, VMAX, mA.l, wA - mA.r);
  const syA = scaleOf(YLO, YHI, hA - mA.b, mA.t);
  const xc = xOf(nu);

  /* ---------- panel B ---------- */
  const hB = narrow ? 260 : 330;
  const mB = { l: 36, r: 10, t: 22, b: 36 };
  const W = 3.2 * Math.sqrt(avMedian(nu) / n);
  const NB = 44;
  const dMe = densityBins(sim.me, -W, W, NB);
  const dMd = densityBins(sim.md, -W, W, NB);
  const dTr = densityBins(sim.tr, -W, W, NB);
  let yMax = 0;
  for (const dd of [dMe.dens, dMd.dens, dTr.dens]) for (const q of dd) yMax = Math.max(yMax, q);
  yMax *= 1.1;
  const sxB = scaleOf(-W, W, mB.l, wB - mB.r);
  const syB = scaleOf(0, yMax, hB - mB.b, mB.t);

  const best = here.am <= Math.min(here.amed, here.atr) ? (en ? 'mean' : 'la media') : here.atr <= here.amed ? (en ? `${Math.round(alpha * 100)} % trimmed mean` : `la media recortada ${Math.round(alpha * 100)} %`) : (en ? 'median' : 'la mediana');
  const nuTxt = nu === Infinity ? '∞ (normal)' : f2(nu, 2);
  const emp = (x: number) => (Number.isFinite(x) ? f2(x, 2) : '∞');

  const reset = () => {
    setV(0.6);
    setAlpha(0.2);
    setN(60);
    setSeed(1);
  };

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Slide $\\nu$ from Cauchy ($\\nu = 1$) to normal. Left is exact theory; right are three estimators with $n$ observations. As $\\alpha$ approaches $0.5$, the trimmed mean becomes the median.' : 'Desliza $\\nu$ de la Cauchy ($\\nu = 1$) a la normal. A la izquierda, la teoría exacta; a la derecha, tres estimadores en acción con $n$ datos. Con $\\alpha$ casi $0.5$ la media recortada se convierte en la mediana.'}
      controls={
        <>
          <Slider label={en ? 'Student t degrees of freedom $\\nu$' : 'Grados de libertad $\\nu$ de la t de Student'} value={v} min={0} max={VMAX} step={0.01} onChange={setV} format={(x) => (x > 2.35 ? '∞ (normal)' : f2(10 ** x, 2))} />
          <Slider label={en ? 'Trim fraction $\\alpha$' : 'Recorte $\\alpha$ de la media recortada'} value={alpha} min={0.05} max={0.45} step={0.05} onChange={setAlpha} format={(x) => `${Math.round(x * 100)} % ${en ? 'per side' : 'por cada lado'}`} />
          <Slider label={en ? 'Sample size $n$' : 'Tamaño muestral $n$'} value={n} min={10} max={200} step={5} onChange={setN} format={(x) => String(x)} />
          <div>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another batch of' : 'Otra tanda de'} {R}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Data' : 'Datos'} value={`t_{${nu === Infinity ? '\\infty' : f2(nu, 2)}}`} tex />
          <Readout label={nu > 2 ? (en ? 'Best asymptotically among the three' : 'Mejor asintótico entre las tres') : (en ? 'Best of median and trimmed mean' : 'Mejor entre mediana y recortada')} value={best} emphasis />
          <Readout label={en ? 'Median efficiency versus mean' : 'Eficiencia de la mediana frente a la media'} value={nu > 2 ? f2(here.effMed, 3) : (en ? 'undefined' : 'no definida')} color="var(--viz-2)" emphasis />
          <Readout label={en ? `Trimmed mean efficiency (${Math.round(alpha * 100)} %) versus mean` : `Eficiencia de la recortada (${Math.round(alpha * 100)} %) frente a la media`} value={nu > 2 ? f2(here.effTrim, 3) : (en ? 'undefined' : 'no definida')} color="var(--viz-3)" />
          <Readout label={en ? 'Simulated $n\\,\\Var$: mean | median | trimmed' : '$n\\,\\Var$ simulada: media | mediana | recortada'} value={`${emp(sim.vMe)} | ${emp(sim.vMd)} | ${emp(sim.vTr)}`} />
          <Readout label={en ? 'Asymptotic $n\\,\\Var$: mean | median | trimmed' : '$n\\,\\Var$ asintótica: media | mediana | recortada'} value={`${nu > 2 ? emp(here.am) : (en ? 'undefined' : 'no definida')} | ${emp(here.amed)} | ${emp(here.atr)}`} />
        </>
      }
    >
      <div style={twoCols(narrow)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'Asymptotic relative efficiency versus mean: $\\Var_{\\mathrm{as}}(\\bar X)\\,/\\,\\Var_{\\mathrm{as}}(T)$' : 'Eficiencia relativa asintótica frente a la media: $\\Var_{\\mathrm{as}}(\\bar X)\\,/\\,\\Var_{\\mathrm{as}}(T)$'} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={X_TICKS} yTicks={Y_TICKS} xLabel={en ? 'degrees of freedom ν (log scale)' : 'grados de libertad ν (escala logarítmica)'} ariaLabel={en ? 'Relative efficiency of median and trimmed mean versus mean by tail' : 'Eficiencia relativa de la mediana y de la media recortada frente a la media según la cola'}>
              <rect x={sxA(0)} y={mA.t} width={Math.max(0, sxA(Math.log10(2)) - sxA(0))} height={hA - mA.t - mA.b} fill="var(--viz-8)" fillOpacity={0.08} />
              <line x1={sxA(Math.log10(2))} x2={wA - mA.r} y1={syA(0)} y2={syA(0)} stroke="var(--viz-1)" strokeWidth={2.4} />
              <path d={linePath(GRID.slice(ARE_START), lTrim.slice(ARE_START), sxA, syA)} fill="none" stroke="var(--viz-3)" strokeWidth={2.4} strokeLinejoin="round" />
              <path d={linePath(GRID.slice(ARE_START), lMed.slice(ARE_START), sxA, syA)} fill="none" stroke="var(--viz-2)" strokeWidth={2.4} strokeLinejoin="round" />
              <SvgText x={sxA(0) + 5} y={syA(Math.log10(0.45))} color="var(--viz-8)" size={10}>
                {en ? 'ARE undefined' : 'ARE no definida'}
              </SvgText>
              <SvgText x={wA - mA.r - 4} y={syA(0) - 6} anchor="end" color="var(--viz-1)" size={10.5}>
                {en ? 'mean = 1' : 'media = 1'}
              </SvgText>
              {/* cruce de la mediana con la media */}
              <line x1={sxA(Math.log10(NU_STAR))} x2={sxA(Math.log10(NU_STAR))} y1={mA.t} y2={hA - mA.b} stroke="var(--viz-2)" strokeDasharray="3 3" strokeOpacity={0.7} />
              <circle cx={sxA(Math.log10(NU_STAR))} cy={syA(0)} r={4.5} fill="var(--viz-surface)" stroke="var(--viz-2)" strokeWidth={2} />
              <SvgText x={sxA(Math.log10(NU_STAR)) + 6} y={mA.t + 24} color="var(--viz-2)" size={10.5}>
                {`ν ≈ ${f2(NU_STAR, 2)}`}
              </SvgText>
              {crossTrim !== null && (
                <g>
                  <circle cx={sxA(crossTrim)} cy={syA(0)} r={4.5} fill="var(--viz-surface)" stroke="var(--viz-3)" strokeWidth={2} />
                  <SvgText x={sxA(crossTrim)} y={syA(0) - 9} anchor="middle" color="var(--viz-3)" size={10.5}>
                    {`ν ≈ ${f2(10 ** crossTrim, 1)}`}
                  </SvgText>
                </g>
              )}
              {/* posición actual */}
              <line x1={sxA(xc)} x2={sxA(xc)} y1={mA.t} y2={hA - mA.b} stroke="var(--ink)" strokeWidth={1.3} strokeOpacity={0.75} />
              {nu > 2 && <circle cx={sxA(xc)} cy={syA(Math.log10(Math.min(Math.max(here.effMed, 0.01), 23.5)))} r={5} fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth={1.5} />}
              {nu > 2 && <circle cx={sxA(xc)} cy={syA(Math.log10(Math.min(Math.max(here.effTrim, 0.01), 23.5)))} r={5} fill="var(--viz-3)" stroke="var(--viz-surface)" strokeWidth={1.5} />}
              {nu > 2 && <circle cx={sxA(xc)} cy={syA(0)} r={4.5} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.5} />}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'mean' : 'media', color: 'var(--viz-1)', kind: 'line' },
                { label: en ? 'median' : 'mediana', color: 'var(--viz-2)', kind: 'line' },
                { label: en ? `${Math.round(alpha * 100)} % trimmed mean` : `media recortada ${Math.round(alpha * 100)} %`, color: 'var(--viz-3)', kind: 'line' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Estimation errors with $n = ${n}$ observations $t_{${nu === Infinity ? '\\infty' : f2(nu, 2)}}$ (${R} replicates)` : `Errores de estimación con $n = ${n}$ datos $t_{${nu === Infinity ? '\\infty' : f2(nu, 2)}}$ (${R} réplicas)`} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={linearTicks(-W, W, 5)} yTicks={[]} xLabel={en ? `estimation error (window ±${f2(W, 2)})` : `error de estimación (ventana ±${f2(W, 2)})`} ariaLabel={en ? 'Sampling distributions of mean, median and trimmed mean' : 'Distribuciones muestrales de media, mediana y media recortada'}>
              <path d={stepPath(dMe.dens, -W, dMe.bw, sxB, syB)} fill="none" stroke="var(--viz-1)" strokeWidth={2.4} strokeLinejoin="round" />
              <path d={stepPath(dMd.dens, -W, dMd.bw, sxB, syB)} fill="none" stroke="var(--viz-2)" strokeWidth={2.2} strokeLinejoin="round" />
              <path d={stepPath(dTr.dens, -W, dTr.bw, sxB, syB)} fill="none" stroke="var(--viz-3)" strokeWidth={2.2} strokeLinejoin="round" />
              <line x1={sxB(0)} x2={sxB(0)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink)" strokeWidth={1.4} />
              {dMe.outside > 0.002 && (
                <SvgText x={wB - mB.r - 4} y={mB.t + 12} anchor="end" color="var(--viz-1)" size={10}>
                  {`${en ? 'mean' : 'media'}: ${f2(100 * dMe.outside, 1)} % ${en ? 'outside' : 'fuera'}`}
                </SvgText>
              )}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'mean' : 'media', color: 'var(--viz-1)', kind: 'line' },
                { label: en ? 'median' : 'mediana', color: 'var(--viz-2)', kind: 'line' },
                { label: en ? 'trimmed' : 'recortada', color: 'var(--viz-3)', kind: 'line' },
                { label: en ? 'truth' : 'verdad', color: 'var(--ink)', kind: 'line' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
