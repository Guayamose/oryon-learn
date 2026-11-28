import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Legend, RichText } from '@/widgets/kit';
import {
  Frame,
  SvgText,
  useNarrow,
  useWidth,
  num,
  pct,
  rng,
  intFmt,
  panelTitle,
  twoCols,
  scaleOf,
  linePath,
  areaPath,
  histBars,
  binCounts,
  linearTicks,
  logChiPdf,
  chiMode,
  chiMean,
  logGammaPSeries,
  fromLog10,
  sampleGamma,
} from './lib';

/*
  Interactivo 1 de m04-l22: la gaussiana es una pompa de jabón.
  Pregunta: ¿dónde está la masa de Z ~ N(0, I_d)? Con d de 1 a 10⁴ se muestrean 3000 normas ‖Z‖ (exactas: ‖Z‖² es
  una χ²_d = 2·Gamma(d/2)) y se dibuja su histograma con la densidad χ_d exacta, en dos escalas: ‖Z‖/√d, que se
  concentra en 1, y ‖Z‖ − √d, cuyas fluctuaciones no se encogen (desviación típica → 1/√2). El panel derecho separa
  la densidad en un punto, máxima en el origen, de la masa a cada radio, que vive lejos de él.
*/

const D_LIST = [1, 2, 3, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000];
const START = D_LIST.indexOf(100);
const NS = 3000;
type View = 'ratio' | 'diff';

export default function SoapBubble({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [di, setDi] = useState(START);
  const [view, setView] = useState<View>('ratio');
  const [seed, setSeed] = useState(1);
  const [refA, wA] = useWidth<HTMLDivElement>(440, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(320, 220);
  const d = D_LIST[di];
  const sd = Math.sqrt(d);

  // normas ‖Z‖ exactas: ‖Z‖² ~ χ²_d = 2·Gamma(d/2, 1)
  const norms = useMemo(() => {
    const r = rng(9173 * seed + d);
    const out = new Float64Array(NS);
    for (let i = 0; i < NS; i++) out[i] = Math.sqrt(2 * sampleGamma(r, d / 2));
    return out;
  }, [d, seed]);

  const stats = useMemo(() => {
    let s = 0;
    for (const v of norms) s += v;
    const mean = s / NS;
    let v2 = 0;
    let near = 0;
    for (const v of norms) {
      v2 += (v - mean) ** 2;
      if (Math.abs(v - sd) <= 1) near++;
    }
    return { mean, sd: Math.sqrt(v2 / (NS - 1)), near: near / NS };
  }, [norms, sd]);

  const exMean = chiMean(d);
  const exSd = Math.sqrt(Math.max(0, d - exMean * exMean));
  const logPsmall = logGammaPSeries(d / 2, d / 8) / Math.LN10; // log10 P(‖Z‖ ≤ √d/2)
  const logRatio = d / (2 * Math.LN10); // log10 de p(0)/p(x) con ‖x‖ = √d

  /* ---------- panel A: histograma ---------- */
  const [lo, hi] = view === 'ratio' ? [0, 2.5] : [-3.5, 3.5];
  const BINS = 70;
  const vals = useMemo(() => (view === 'ratio' ? norms.map((v) => v / sd) : norms.map((v) => v - sd)), [norms, view, sd]);
  const counts = useMemo(() => binCounts(vals, lo, hi, BINS), [vals, lo, hi]);
  const grid = useMemo(() => Array.from({ length: 501 }, (_, i) => lo + ((hi - lo) * i) / 500), [lo, hi]);
  const curve = useMemo(
    () =>
      grid.map((x) => {
        const r = view === 'ratio' ? x * sd : x + sd;
        if (r < 0) return 0;
        const f = Math.exp(logChiPdf(r, d));
        return view === 'ratio' ? f * sd : f;
      }),
    [grid, view, sd, d],
  );
  const bw = (hi - lo) / BINS;
  let histMax = 0;
  for (const c of counts) histMax = Math.max(histMax, c / (NS * bw));
  const curveMax = Math.max(...curve.filter(Number.isFinite));
  const yTop = Math.max(histMax, Math.min(curveMax, histMax * 2.6 + 0.2)) * 1.12;
  const hA = narrow ? 250 : 300;
  const mA = { l: 40, r: 12, t: 16, b: 36 };
  const sxA = scaleOf(lo, hi, mA.l, wA - mA.r);
  const syA = scaleOf(0, yTop, hA - mA.b, mA.t);
  const bars = histBars(counts, lo, hi, NS, sxA, syA);
  const modeX = view === 'ratio' ? chiMode(d) / sd : chiMode(d) - sd;
  const originX = view === 'ratio' ? 0 : -sd;
  const curveClipped = curve.map((y) => Math.min(y, yTop * 1.5));

  /* ---------- panel B: densidad en un punto frente a masa por radio ---------- */
  const hB = narrow ? 220 : 300;
  const mB = { l: 34, r: 12, t: 16, b: 36 };
  const sxB = scaleOf(0, 2.5, mB.l, wB - mB.r);
  const syB = scaleOf(0, 1.12, hB - mB.b, mB.t);
  const sGrid = useMemo(() => Array.from({ length: 601 }, (_, i) => (2.5 * i) / 600), []);
  const pointDens = useMemo(() => sGrid.map((s) => Math.exp((-d * s * s) / 2)), [sGrid, d]);
  const radial = useMemo(() => {
    const lm = logChiPdf(Math.max(chiMode(d), 1e-9), d);
    return sGrid.map((s) => (s === 0 ? (d === 1 ? 1 : 0) : Math.exp(logChiPdf(s * sd, d) - lm)));
  }, [sGrid, d, sd]);

  const reset = () => {
    setDi(START);
    setView('ratio');
  };

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={reset}
      hint={en ? "Raise $d$: the histogram of $\\norm{X}/\\sqrt d$ narrows toward 1. Switch to $\\norm{X} - \\sqrt d$: the width stops shrinking. On the right, density peaks at the origin but mass lies in the shell." : "Sube $d$: el histograma de $\\norm{X}/\\sqrt d$ se estrecha hacia 1. Cambia a $\\norm{X} - \\sqrt d$: la anchura deja de encogerse. A la derecha, la densidad es máxima en el origen, pero la masa está en la corteza."}
      controls={
        <>
          <Slider label={en ? "Dimension $d$" : "Dimensión $d$"} value={di} min={0} max={D_LIST.length - 1} step={1} onChange={setDi} format={() => intFmt(d)} />
          <Segmented
            label={en ? "Histogram scale" : "Escala del histograma"}
            value={view}
            options={[
              { value: 'ratio', label: '$\\norm{X}/\\sqrt d$' },
              { value: 'diff', label: '$\\norm{X} - \\sqrt d$' },
            ]}
            onChange={setView}
          />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? "New 3000 samples" : "Otras 3000 muestras"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Mean of $\\norm{X}$ (simulated)" : "Media de $\\norm{X}$ (simulada)"} value={`${num(stats.mean, 3)}  (√d = ${num(sd, 3)})`} emphasis color="var(--viz-1)" />
          <Readout label={en ? "Standard deviation of $\\norm{X}$: simulated / exact" : "Desviación típica de $\\norm{X}$: simulada / exacta"} value={`${num(stats.sd, 3)} / ${num(exSd, 3)}`} />
          <Readout label={en ? "Samples with $\\abs{\\norm{X} - \\sqrt d} \\le 1$" : "Muestras con $\\abs{\\norm{X} - \\sqrt d} \\le 1$"} value={pct(stats.near, 1)} />
          <Readout label={en ? "$\\Pr(\\norm{X} \\le \\sqrt d / 2)$ (exact)" : "$\\Pr(\\norm{X} \\le \\sqrt d / 2)$ (exacta)"} value={fromLog10(logPsmall)} />
          <Readout label={en ? "Density at the origin / density at $\\norm{x} = \\sqrt d$" : "Densidad en el origen / densidad en $\\norm{x} = \\sqrt d$"} value={fromLog10(logRatio)} color="var(--viz-2)" />
        </>
      }
    >
      <div style={twoCols(narrow, 1.3)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={view === 'ratio' ? `${en ? "Histogram of" : "Histograma de"} $\\norm{X}/\\sqrt d$ ${en ? "with" : "con"} $d = ${intFmt(d).replace(/ /g, '\\,')}$` : `${en ? "Histogram of" : "Histograma de"} $\\norm{X} - \\sqrt d$ ${en ? "with" : "con"} $d = ${intFmt(d).replace(/ /g, '\\,')}$`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(lo, hi, 6)} yTicks={linearTicks(0, yTop, 4)} xLabel={view === 'ratio' ? '‖X‖ / √d' : '‖X‖ − √d'} ariaLabel={en ? "Histogram of a Gaussian vector's norm with exact density" : "Histograma de la norma de un vector gaussiano con la densidad exacta"}>
              {bars.map((b, i) => (
                <rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} fill="var(--viz-1)" opacity={0.55} />
              ))}
              <path d={linePath(grid, curveClipped, sxA, syA)} fill="none" stroke="var(--ink-2)" strokeWidth={1.8} />
              {originX >= lo && (
                <>
                  <line x1={sxA(originX)} x2={sxA(originX)} y1={mA.t} y2={hA - mA.b} stroke="var(--viz-2)" strokeWidth={2} strokeDasharray="5 3" />
                  <SvgText x={sxA(originX) + 5} y={mA.t + 12} color="var(--viz-2)">{en ? "origin" : "\n                    origen\n                  "}</SvgText>
                </>
              )}
              {originX < lo && (
                <SvgText x={mA.l + 4} y={mA.t + 12} color="var(--viz-2)">
                  ← {en ? "origin at" : "origen en"} −{num(sd, 1)}
                </SvgText>
              )}
              {d > 1 && modeX >= lo && modeX <= hi && <line x1={sxA(modeX)} x2={sxA(modeX)} y1={mA.t + 18} y2={hA - mA.b} stroke="var(--ink)" strokeWidth={1.2} strokeOpacity={0.55} />}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (en ? "3000 samples of $\\norm{X}$" : '3000 muestras de $\\norm{X}$'), color: 'var(--viz-1)', kind: 'area' },
                { label: (en ? "exact density ($\\chi_d$)" : 'densidad exacta ($\\chi_d$)'), color: 'var(--ink-2)', kind: 'line' },
                { label: (en ? "origin, where density of $X$ is maximal" : 'origen, donde la densidad de $X$ es máxima'), color: 'var(--viz-2)', kind: 'dash' },
                ...(d > 1 && modeX >= lo && modeX <= hi ? [{ label: (en ? "mode of $\\norm{X}$: $\\sqrt{d-1}$ (vertical)" : 'moda de $\\norm{X}$: $\\sqrt{d-1}$ (vertical)'), color: 'var(--ink)', kind: 'line' as const }] : []),
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Point density versus mass by radius (each curve divided by its maximum)" : "Densidad en un punto frente a masa por radio (cada curva, dividida por su máximo)"} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={linearTicks(0, 2.5, 5)} yTicks={linearTicks(0, 1, 4)} xLabel={en ? "radius / √d" : "radio / √d"} ariaLabel={en ? "Point density and radial density versus radius" : "Densidad en un punto y densidad radial frente al radio"}>
              <path d={areaPath(sGrid, pointDens, sxB, syB)} fill="var(--viz-2)" fillOpacity={0.16} />
              <path d={linePath(sGrid, pointDens, sxB, syB)} fill="none" stroke="var(--viz-2)" strokeWidth={2.2} />
              <path d={areaPath(sGrid, radial, sxB, syB)} fill="var(--viz-1)" fillOpacity={0.16} />
              <path d={linePath(sGrid, radial, sxB, syB)} fill="none" stroke="var(--viz-1)" strokeWidth={2.2} />
              <line x1={sxB(1)} x2={sxB(1)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="3 3" />
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (en ? "density of $X$ at radius $r$: $e^{-r^2/2}$" : 'densidad de $X$ en un punto de radio $r$: $e^{-r^2/2}$'), color: 'var(--viz-2)', kind: 'line' },
                { label: (en ? "mass at radius $r$: $r^{d-1}e^{-r^2/2}$" : 'masa a radio $r$: $r^{d-1}e^{-r^2/2}$'), color: 'var(--viz-1)', kind: 'line' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
