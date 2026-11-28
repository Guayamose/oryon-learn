import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Button, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useWidth, useNarrow, num, rng, Chart, logTicks, linearTicks, pathOf, panelTitle } from './lib';
import {
  TRUTH,
  mixPdf,
  mixSample,
  mixRf2,
  linGrid,
  logGrid,
  hOptExact,
  exactMise,
  amise,
  pointBiasVar,
  binCounts,
  kernelTable,
  binnedKde,
  iseOf,
} from './core';

/*
  Interactivo 2 de m12-l04: sesgo y varianza de la KDE.
  Pregunta: ¿dónde está el error de una KDE y cómo se mueve el ancho de banda óptimo con n?
  Modelo explícito: la «verdad» es TRUTH (core.ts). El sesgo, la varianza y el MISE que se dibujan son EXACTOS (fórmulas cerradas
  de la mezcla gaussiana con núcleo gaussiano, Wand y Jones 1995, cap. 2; contrastadas con una simulación en el laboratorio). Las 50
  curvas finas son KDE reales de 50 muestras independientes de tamaño n, calculadas por conteo en bins de 0.025 (KDE binada, error
  despreciable para h ≥ 0.03). El ancho de banda se expresa como múltiplo del óptimo exacto h*(n), que se mueve con n.
*/

const N_LIST = [25, 50, 100, 200, 400, 800, 1600, 3200];
const REPS = 50;
const LO = -3.5;
const HI = 3.5;
const DELTA = 0.025;
const BIN_LO = -5;
const BINS = 401;
const I0 = Math.round((LO - BIN_LO) / DELTA);
const I1 = Math.round((HI - BIN_LO) / DELTA);
const GRID = linGrid(LO, HI, I1 - I0 + 1);
const TRUTH_VALS = GRID.map((x) => mixPdf(TRUTH, x));
const RF2 = mixRf2(TRUTH);
const HG = logGrid(0.03, 2, 56);

const COL = { sim: 'var(--viz-1)', mean: 'var(--viz-2)', bias: 'var(--viz-8)', vr: 'var(--viz-1)' };

export default function KdeBiasVariance({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 280);
  const [ni, setNi] = useState(2);
  const [lc, setLc] = useState(0); // log2 de h / h*
  const [seed, setSeed] = useState(1);
  const [mode, setMode] = useState<'abs' | 'rel'>('abs');
  const [curves, setCurves] = useState(true);
  // Las curvas exactas restan cantidades casi iguales en las colas (varianza = E[K²] − E[K]²): el último dígito puede diferir
  // entre el servidor y el navegador y romper la hidratación. Se dibujan solo en el cliente.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const n = N_LIST[ni];

  const hStar = useMemo(() => hOptExact(TRUTH, n), [n]);
  const h = hStar * 2 ** lc;

  // 50 muestras de tamaño n (conteos por bin)
  const sims = useMemo(() => {
    const out: Float64Array[] = [];
    for (let r = 0; r < REPS; r++) {
      const g = rng(7000 + seed * 977 + r * 13 + ni);
      out.push(binCounts(mixSample(TRUTH, n, g.uniform, g.normal), BIN_LO, DELTA, BINS));
    }
    return out;
  }, [n, seed, ni]);

  const est = useMemo(() => {
    const kt = kernelTable(h, DELTA, BINS);
    const all = sims.map((c) => binnedKde(c, n, kt, I0, I1));
    const mean = GRID.map((_, j) => all.reduce((a, e) => a + e[j], 0) / REPS);
    const ises = all.map((e) => iseOf(e, TRUTH_VALS, DELTA));
    return { all, mean, ise: ises.reduce((a, b) => a + b, 0) / REPS };
  }, [sims, h, n]);

  const exact = useMemo(() => exactMise(TRUTH, h, n), [h, n]);
  const pb = useMemo(() => GRID.map((x) => pointBiasVar(TRUTH, x, h, n)), [h, n]);

  const decomp = useMemo(() => {
    const isb: number[] = [];
    const iv: number[] = [];
    const mi: number[] = [];
    const am: number[] = [];
    for (const hh of HG) {
      const e = exactMise(TRUTH, hh, n);
      isb.push(Math.max(e.isb, 1e-12));
      iv.push(e.iv);
      mi.push(e.mise);
      am.push(amise(TRUTH, hh, n));
    }
    return { isb, iv, mi, am };
  }, [n]);

  const reset = () => {
    setNi(2);
    setLc(0);
    setSeed(1);
    setMode('abs');
    setCurves(true);
  };

  // curvas del panel B
  const bAbs = pb.map((p) => p.bias * p.bias);
  const vAbs = pb.map((p) => p.variance);
  const bRel = pb.map((p, i) => Math.abs(p.bias) / TRUTH_VALS[i]);
  const vRel = pb.map((p, i) => Math.sqrt(p.variance) / TRUTH_VALS[i]);
  const bCurve = mode === 'abs' ? bAbs : bRel;
  const vCurve = mode === 'abs' ? vAbs : vRel;
  const yMaxB = mode === 'abs' ? Math.max(...bAbs, ...vAbs) * 1.1 : 1;

  const ratio = 2 ** lc;
  const msg =
    ratio < 0.7
      ? (en ? `Undersmoothed (h = ${num(ratio, 2)}·h*). Integrated variance (${num(exact.iv, 4)}) is ${num(exact.iv / exact.isb, 1)} times the integrated squared bias (${num(exact.isb, 4)}). The 50 curves spread out and their mean nearly matches the true density.` : `Infrasuavizado (h = ${num(ratio, 2)}·h*): la varianza integrada (${num(exact.iv, 4)}) es ${num(exact.iv / exact.isb, 1)} veces el sesgo cuadrático (${num(exact.isb, 4)}). Las 50 curvas se dispersan y su media ya casi coincide con la verdad.`)
      : ratio > 1.4
        ? (en ? `Oversmoothed (h = ${num(ratio, 2)}·h*). Integrated squared bias (${num(exact.isb, 4)}) is ${num(exact.isb / exact.iv, 1)} times integrated variance (${num(exact.iv, 4)}). The 50 curves look similar, but their mean misses the peaks and valley.` : `Sobresuavizado (h = ${num(ratio, 2)}·h*): ahora el sesgo cuadrático (${num(exact.isb, 4)}) es ${num(exact.isb / exact.iv, 1)} veces la varianza (${num(exact.iv, 4)}). Las 50 curvas se parecen entre sí, pero todas se equivocan igual: la media se aleja de la verdad en los picos y el valle.`)
        : (en ? `Near the optimum. Variance is ${num(exact.iv, 4)} and squared bias is ${num(exact.isb, 4)}. As n grows, theory predicts variance at h* approaches four times the squared bias. The exact ratio for this n is ${num(exact.iv / exact.isb, 2)}.` : `Cerca del óptimo: varianza ${num(exact.iv, 4)} frente a sesgo cuadrático ${num(exact.isb, 4)}. La teoría asintótica dice que, al crecer n, en h* la varianza tiende a 4 veces el sesgo cuadrático; con este n el cociente exacto es ${num(exact.iv / exact.isb, 2)}.`);

  const H1 = narrow ? 200 : 235;
  const H2 = narrow ? 150 : 165;
  const H3 = narrow ? 165 : 185;
  const allPos = [...decomp.isb, ...decomp.iv, ...decomp.mi];
  const yDom3: [number, number] = [Math.max(1e-6, Math.min(...allPos) * 0.7), Math.min(3, Math.max(...allPos) * 1.3)];
  const yTicksB = linearTicks(0, yMaxB, 3);

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? "Increase $n$ and see that $h^*$ shrinks more slowly than the error falls. Move $h$ below and above $h^*$ and see which error component dominates." : "Sube $n$ y observa cómo $h^*$ encoge más despacio de lo que baja el error. Mueve $h$ por debajo y por encima de $h^*$ y mira cuál de los dos errores domina."}
      controls={
        <>
          <Slider label={en ? "Sample size $n$" : "Tamaño de la muestra $n$"} value={ni} min={0} max={N_LIST.length - 1} step={1} onChange={setNi} format={(v) => String(N_LIST[v])} />
          <Slider label={en ? "Bandwidth ratio $h / h^*$" : "Ancho de banda $h / h^*$"} value={lc} min={-2} max={2} step={0.05} onChange={setLc} format={(v) => `×${num(2 ** v, 2)}`} color="var(--viz-1)" />
          <Segmented<'abs' | 'rel'>
            label={en ? "Center plot" : "Panel central"}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'abs', label: (en ? "Absolute" : 'Absoluto') },
              { value: 'rel', label: (en ? "Relative to f(x)" : 'Relativo a f(x)') },
            ]}
          />
          <Toggle label={en ? "Show all 50 curves" : "Mostrar las 50 curvas"} checked={curves} onChange={setCurves} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Draw 50 new samples' : 'Otras 50 muestras'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Exact h* (minimizes MISE)" : "h* exacto (minimiza el MISE)"} value={num(hStar, 4)} emphasis />
          <Readout label={en ? "Current h" : "h actual"} value={num(h, 4)} />
          <Readout label="h* · n^(1/5)" value={num(hStar * n ** 0.2, 3)} />
          <Readout label={en ? "Integrated squared bias (exact)" : "Sesgo² integrado (exacto)"} value={num(exact.isb, 5)} color={COL.bias} />
          <Readout label={en ? "Integrated variance (exact)" : "Varianza integrada (exacta)"} value={num(exact.iv, 5)} color={COL.vr} />
          <Readout label={en ? "Exact MISE" : "MISE exacto"} value={num(exact.mise, 5)} />
          <Readout label={en ? "Mean ISE across 50 curves" : "ISE medio de las 50 curvas"} value={num(est.ise, 5)} />
          <Callout tone="info">
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gap: '0.45rem', minWidth: 0 }}>
        <div style={panelTitle}>{en ? '50 KDEs from independent samples of size' : '50 KDE de 50 muestras independientes de tamaño'} {n}</div>
        <Chart width={w} height={H1} x={{ domain: [LO, HI] }} y={{ domain: [0, 0.65], ticks: [0, 0.2, 0.4, 0.6].map((v) => ({ v, label: String(v) })) }} ariaLabel={en ? "Fifty estimates and their mean" : "Cincuenta estimaciones y su media"}>
          {(c) => ready && (
            <g>
              {curves && est.all.map((e, i) => <path key={i} d={pathOf(GRID, e, c, [0, 0.65])} fill="none" stroke={COL.sim} strokeWidth={1} opacity={0.2} />)}
              <path d={pathOf(GRID, TRUTH_VALS, c)} fill="none" stroke="var(--ink-2)" strokeWidth={1.8} strokeDasharray="5 4" />
              <path d={pathOf(GRID, est.mean, c)} fill="none" stroke={COL.mean} strokeWidth={2.4} />
            </g>
          )}
        </Chart>
        <div style={panelTitle}>{mode === 'abs' ? (en ? "Exact pointwise squared bias and variance. Dotted line shows the shape of f(x)." : 'Sesgo² y varianza en cada punto (exactos); punteado: silueta de f(x)') : (en ? "Exact relative pointwise error: |bias| / f(x) and standard deviation / f(x), capped at 1. Dotted line shows the shape of f(x)." : 'Error relativo en cada punto: |sesgo| / f(x) y desviación típica / f(x) (exactos, recortados en 1); punteado: silueta de f(x)')}</div>
        <Chart width={w} height={H2} x={{ domain: [LO, HI] }} y={{ domain: [0, yMaxB], ticks: yTicksB }} ariaLabel={en ? "Pointwise bias and variance" : "Sesgo y varianza puntuales"}>
          {(c) => ready && (
            <g>
              <path d={pathOf(GRID, bCurve, c, [0, yMaxB])} fill="none" stroke={COL.bias} strokeWidth={2.2} />
              <path d={pathOf(GRID, vCurve, c, [0, yMaxB])} fill="none" stroke={COL.vr} strokeWidth={2.2} />
              <path d={pathOf(GRID, TRUTH_VALS.map((v) => v * yMaxB * 0.9 / 0.5), c, [0, yMaxB])} fill="none" stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="2 3" opacity={0.7} />
            </g>
          )}
        </Chart>
        <div style={panelTitle}>Error integrado frente a h con n = {n} (el punto marca el h actual)</div>
        <Chart
          width={w}
          height={H3}
          x={{ domain: [HG[0], HG[HG.length - 1]], log: true, ticks: logTicks(HG[0], HG[HG.length - 1], [1, 2, 5]), label: (en ? "bandwidth h" : 'ancho de banda h') }}
          y={{ domain: yDom3, log: true, ticks: logTicks(yDom3[0], yDom3[1], [1]) }}
          ariaLabel={en ? "Bias, variance and MISE versus bandwidth" : "Sesgo, varianza y MISE frente al ancho de banda"}
        >
          {(c) => ready && (
            <g>
              <path d={pathOf(HG, decomp.isb, c)} fill="none" stroke={COL.bias} strokeWidth={2} />
              <path d={pathOf(HG, decomp.iv, c)} fill="none" stroke={COL.vr} strokeWidth={2} />
              <path d={pathOf(HG, decomp.am, c)} fill="none" stroke="var(--ink-2)" strokeWidth={1.6} strokeDasharray="5 4" />
              <path d={pathOf(HG, decomp.mi, c)} fill="none" stroke="var(--ink)" strokeWidth={2.2} />
              <line x1={c.sx(hStar)} x2={c.sx(hStar)} y1={c.y0} y2={c.y1} stroke={COL.mean} strokeWidth={1.4} strokeDasharray="3 3" />
              <circle cx={c.sx(h)} cy={c.sy(Math.min(yDom3[1], Math.max(yDom3[0], exact.mise)))} r={6} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={2} />
            </g>
          )}
        </Chart>
      </div>
      <Legend
        items={[
          { label: (en ? "true density" : 'densidad real'), color: 'var(--ink-2)', kind: 'dash' },
          { label: (en ? "mean of the 50 KDEs" : 'media de las 50 KDE'), color: COL.mean, kind: 'line' },
          { label: mode === 'abs' ? (en ? "squared bias" : 'sesgo²') : (en ? "bias (|bias|/f in center, squared bias below)" : 'sesgo (|sesgo|/f en el centro, sesgo² abajo)'), color: COL.bias, kind: 'line' },
          { label: mode === 'abs' ? (en ? "variance" : 'varianza') : (en ? "variance (standard deviation/f in center)" : 'varianza (desv. típica/f en el centro)'), color: COL.vr, kind: 'line' },
          { label: (en ? "exact MISE" : 'MISE exacto'), color: 'var(--ink)', kind: 'line' },
          { label: 'AMISE', color: 'var(--ink-2)', kind: 'dash' },
          { label: (en ? "h* (orange line)" : 'h* (línea naranja)'), color: COL.mean, kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
