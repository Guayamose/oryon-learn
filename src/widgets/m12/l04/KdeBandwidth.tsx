import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Button, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useWidth, useNarrow, num, rng, Chart, logTicks, pathOf, stepPath, SvgText, panelTitle } from './lib';
import {
  TRUTH,
  mixPdf,
  mixSample,
  linGrid,
  logGrid,
  sdOf,
  iqrOf,
  kdeAt,
  kernelCurve,
  histAt,
  histSteps,
  knnAt,
  iseOf,
  massOf,
  countModes,
  looLogLik,
  lscvHist,
  hNormalRef,
  hSilverman,
  bScott,
} from './core';

/*
  Interactivo 1 de m12-l04: el ancho de banda lo es todo.
  Pregunta: ¿cómo cambia un estimador de densidad cuando varías su parámetro de suavizado, y qué elige cada regla?
  Modelo explícito: la «verdad» es la mezcla gaussiana TRUTH (core.ts); la muestra es el principio de una corriente fija de 400
  datos (los datos de n menores están anidados en los de n mayores); los tres estimadores (KDE gaussiana, histograma y k vecinos)
  y el error cuadrático integrado (suma de Riemann en una rejilla de 281 puntos de [-3.5, 3.5]) se calculan aquí con las
  funciones de core.ts, comprobadas en el laboratorio de la lección contra scipy y scikit-learn.
*/

type Est = 'kde' | 'hist' | 'knn';
const LO = -3.5;
const HI = 3.5;
const GRID = linGrid(LO, HI, 281);
const DX = (HI - LO) / 280;
const TRUTH_VALS = GRID.map((x) => mixPdf(TRUTH, x));
const STREAM_LEN = 400;
const YMAX = 0.65;

const COL = { cur: 'var(--viz-1)', ref: 'var(--viz-2)', silv: 'var(--viz-6)', cv: 'var(--viz-5)', opt: 'var(--viz-7)', err: 'var(--viz-8)' };

interface Sel {
  id: 'ref' | 'silv' | 'cv' | 'opt';
  label: string;
  short: string;
  value: number;
  ise: number;
  color: string;
}

export default function KdeBandwidth({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 280);
  const [est, setEst] = useState<Est>('kde');
  const [n, setN] = useState(50);
  const [seed, setSeed] = useState(8);
  const [logh, setLogh] = useState(Math.log10(0.4));
  const [logb, setLogb] = useState(Math.log10(0.5));
  const [k, setK] = useState(7);
  const [frac, setFrac] = useState(0);
  const [kernels, setKernels] = useState(false);
  const [truth, setTruth] = useState(true);
  const [touched, setTouched] = useState(false);

  const data = useMemo(() => {
    const r = rng(1000 + seed);
    return mixSample(TRUTH, STREAM_LEN, r.uniform, r.normal).slice(0, n);
  }, [seed, n]);
  const sorted = useMemo(() => [...data].sort((a, b) => a - b), [data]);
  const sd = useMemo(() => sdOf(data), [data]);
  const iqr = useMemo(() => iqrOf(sorted), [sorted]);

  const kmax = Math.min(n - 1, 200);
  const kk = Math.min(k, kmax);
  const params = useMemo(() => {
    if (est === 'kde') return logGrid(0.03, 1.5, 40);
    if (est === 'hist') return logGrid(0.06, 3, 40);
    const set = new Set<number>();
    logGrid(1, kmax, 34).forEach((v) => set.add(Math.round(v)));
    return [...set].sort((a, b) => a - b);
  }, [est, kmax]);

  const evalAt = (e: Est, p: number, fr: number): number[] => {
    if (e === 'kde') return kdeAt(data, GRID, p);
    if (e === 'hist') return histAt(data, GRID, p, fr * p);
    return knnAt(sorted, GRID, p);
  };

  // curva de ISE frente al parámetro y, según el estimador, la puntuación de validación cruzada
  const curve = useMemo(() => {
    const ise = params.map((p) => iseOf(evalAt(est, p, frac), TRUTH_VALS, DX));
    let cvScore: number[] | null = null;
    if (est === 'kde') cvScore = params.map((p) => looLogLik(data, p));
    if (est === 'hist') cvScore = params.map((p) => -lscvHist(data, p, frac * p));
    return { ise, cvScore };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [est, data, params, est === 'hist' ? frac : 0]);

  const argmax = (a: number[]) => a.reduce((bi, v, i) => (v > a[bi] ? i : bi), 0);
  const argmin = (a: number[]) => a.reduce((bi, v, i) => (v < a[bi] ? i : bi), 0);

  const sels: Sel[] = useMemo(() => {
    const out: Sel[] = [];
    const ev = (p: number) => iseOf(evalAt(est, p, frac), TRUTH_VALS, DX);
    if (est === 'kde') {
      const hr = hNormalRef(sd, n);
      const hs = hSilverman(sd, iqr, n);
      out.push({ id: 'ref', label: (en ? "Normal reference rule" : 'Regla normal'), short: '1.06·σ·n^(−1/5)', value: hr, ise: ev(hr), color: COL.ref });
      out.push({ id: 'silv', label: 'Silverman', short: '0.9·min(σ, IQR/1.34)·n^(−1/5)', value: hs, ise: ev(hs), color: COL.silv });
      if (curve.cvScore) out.push({ id: 'cv', label: (en ? "Cross-validation" : 'Validación cruzada'), short: (en ? "max. LOO log likelihood" : 'máx. log-verosimilitud LOO'), value: params[argmax(curve.cvScore)], ise: curve.ise[argmax(curve.cvScore)], color: COL.cv });
    } else if (est === 'hist') {
      const bs = bScott(sd, n);
      out.push({ id: 'ref', label: (en ? "Scott’s rule" : 'Regla de Scott'), short: '3.49·σ·n^(−1/3)', value: bs, ise: ev(bs), color: COL.ref });
      if (curve.cvScore) out.push({ id: 'cv', label: (en ? "Cross-validation (LSCV)" : 'Validación cruzada (LSCV)'), short: (en ? "min. J(b)" : 'mín. J(b)'), value: params[argmax(curve.cvScore)], ise: curve.ise[argmax(curve.cvScore)], color: COL.cv });
    } else {
      const ks = Math.max(1, Math.round(Math.sqrt(n)));
      out.push({ id: 'ref', label: 'k = √n', short: (en ? "common heuristic rule" : 'regla heurística habitual'), value: ks, ise: ev(ks), color: COL.ref });
    }
    const io = argmin(curve.ise);
    out.push({ id: 'opt', label: (en ? "Oracle" : 'Oráculo'), short: (en ? "min. ISE (uses the true density)" : 'mín. ISE (usa la verdad)'), value: params[io], ise: curve.ise[io], color: COL.opt });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [est, data, sd, iqr, n, curve, params, frac, en]);

  const param = est === 'kde' ? 10 ** logh : est === 'hist' ? 10 ** logb : kk;
  const estVals = useMemo(() => evalAt(est, param, frac), [est, data, param, frac]); // eslint-disable-line react-hooks/exhaustive-deps
  const ise = iseOf(estVals, TRUTH_VALS, DX);
  const mass = massOf(estVals, DX);
  const modes = countModes(estVals);
  const oracle = sels[sels.length - 1];

  const applySel = (s: Sel) => {
    setTouched(true);
    if (est === 'kde') setLogh(Math.log10(Math.min(1.5, Math.max(0.03, s.value))));
    else if (est === 'hist') setLogb(Math.log10(Math.min(3, Math.max(0.06, s.value))));
    else setK(Math.min(kmax, Math.max(1, Math.round(s.value))));
  };

  const reset = () => {
    setEst('kde');
    setN(50);
    setSeed(8);
    setLogh(Math.log10(0.4));
    setLogb(Math.log10(0.5));
    setK(7);
    setFrac(0);
    setKernels(false);
    setTruth(true);
    setTouched(false);
  };

  const showKernels = kernels && est === 'kde' && n <= 150;
  const paramName = est === 'kde' ? 'h' : est === 'hist' ? 'b' : 'k';
  const fmtParam = (v: number) => (est === 'knn' ? String(Math.round(v)) : num(v, 3));

  // mensaje
  let msg: string;
  const ratio = param / oracle.value;
  if (est === 'knn') {
    msg = `Con k = ${kk} el estimador es ${kk < oracle.value / 1.6 ? 'muy ruidoso (pocos vecinos)' : kk > oracle.value * 1.6 ? 'demasiado suave (muchos vecinos)' : 'razonable'}. Mira las colas: f̂ decae como 1/|x| y su integral sobre [−3.5, 3.5] vale ${num(mass, 2)}, no 1: no es una densidad.`;
  } else if (ratio < 0.6) {
    msg = (en ? `Undersmoothed. ${paramName} = ${fmtParam(param)} is ${num(1 / ratio, 1)} times smaller than the sample optimum. The estimator follows sample noise, with ${modes} modes versus 2 in the true density and ISE ${num(ise / oracle.ise, 1)} times the minimum.` : `Infrasuavizado: ${paramName} = ${fmtParam(param)} es ${num(1 / ratio, 1)} veces menor que el óptimo de esta muestra. El estimador copia el ruido de los datos: ${modes} modas frente a las 2 reales y un ISE ${num(ise / oracle.ise, 1)} veces el mínimo.`);
  } else if (ratio > 1.7) {
    msg = (en ? `Oversmoothed. ${paramName} = ${fmtParam(param)} is ${num(ratio, 1)} times the optimum. The estimate loses structure (${modes} ${modes === 1 ? "mode" : "modes"} versus 2), and its ISE is ${num(ise / oracle.ise, 1)} times the minimum.` : `Sobresuavizado: ${paramName} = ${fmtParam(param)} es ${num(ratio, 1)} veces mayor que el óptimo. Se pierde estructura (${modes} ${modes === 1 ? 'moda' : 'modas'} frente a las 2 reales) y el ISE es ${num(ise / oracle.ise, 1)} veces el mínimo.`);
  } else {
    msg = (en ? `Near the sample optimum. The estimate has ${modes} ${modes === 1 ? "mode" : "modes"} (true density has 2) and ISE ${num(ise, 4)}, or ${num(ise / oracle.ise, 2)} times the grid minimum.` : `Cerca del óptimo de esta muestra: ${modes} ${modes === 1 ? 'moda' : 'modas'} (la verdad tiene 2) y un ISE de ${num(ise, 4)}, ${num(ise / oracle.ise, 2)} veces el mínimo de la rejilla.`);
  }
  if (!touched && est === 'kde') msg = (en ? "Select Normal reference rule and look at the modes. What does a rule designed for Gaussian data do with this sample? Then try cross-validation." : 'Pulsa «Regla normal» y fíjate en las modas: ¿qué hace una regla pensada para datos gaussianos con esta muestra? Después prueba la validación cruzada.');

  // dimensiones
  const H1 = narrow ? 210 : 250;
  const H2 = narrow ? 170 : 190;
  const xAxis2 = { domain: [params[0], params[params.length - 1]] as [number, number], log: true, ticks: est === 'knn' ? logTicks(1, kmax, [1, 3]) : logTicks(params[0], params[params.length - 1], [1, 2, 5]), label: est === 'kde' ? (en ? "bandwidth h" : 'ancho de banda h') : est === 'hist' ? (en ? "bin width b" : 'ancho de bin b') : (en ? "neighbors k" : 'vecinos k') };
  const iseMin = Math.min(...curve.ise);
  const iseMax = Math.max(...curve.ise);
  const yDom2: [number, number] = [Math.max(1e-4, iseMin * 0.6), Math.min(2, iseMax * 1.4)];

  const stepPts = est === 'hist' ? histSteps(data, LO, HI, param, frac * param) : [];

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? "Move the parameter to see the curve go from noisy to blurred. The ISE plot shows where each rule lands in the error valley." : "Mueve el parámetro y mira cómo la curva pasa de ruidosa a borrosa. Abajo, el ISE frente al parámetro: cada regla cae en un sitio distinto de ese valle."}
      controls={
        <>
          <Segmented<Est>
            label={en ? "Estimator" : "Estimador"}
            value={est}
            onChange={(v) => {
              setEst(v);
              setTouched(false);
            }}
            options={[
              { value: 'kde', label: 'KDE' },
              { value: 'hist', label: (en ? "Histogram" : 'Histograma') },
              { value: 'knn', label: (en ? "k-nearest neighbors" : 'k vecinos') },
            ]}
          />
          {est === 'kde' && <Slider label={en ? "Bandwidth $h$" : "Ancho de banda $h$"} value={logh} min={Math.log10(0.03)} max={Math.log10(1.5)} step={0.01} onChange={(v) => { setLogh(v); setTouched(true); }} format={(v) => num(10 ** v, 3)} color="var(--viz-1)" />}
          {est === 'hist' && <Slider label={en ? "Bin width $b$" : "Ancho de bin $b$"} value={logb} min={Math.log10(0.06)} max={Math.log10(3)} step={0.01} onChange={(v) => { setLogb(v); setTouched(true); }} format={(v) => num(10 ** v, 3)} color="var(--viz-1)" />}
          {est === 'hist' && <Slider label={en ? "Bin origin as a fraction of $b$" : "Origen de los bins (fracción de $b$)"} value={frac} min={0} max={0.99} step={0.01} onChange={setFrac} format={(v) => num(v, 2)} />}
          {est === 'knn' && <Slider label={en ? "Neighbors $k$" : "Vecinos $k$"} value={kk} min={1} max={kmax} step={1} onChange={(v) => { setK(v); setTouched(true); }} format={(v) => String(v)} color="var(--viz-1)" />}
          <Slider
            label={en ? "Sample size $n$" : "Tamaño de la muestra $n$"}
            value={Math.log10(n)}
            min={Math.log10(20)}
            max={Math.log10(400)}
            step={0.01}
            onChange={(v) => setN(Math.round(10 ** v))}
            format={(v) => String(Math.round(10 ** v))}
          />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            {sels.map((s) => (
              <Button key={s.id} onClick={() => applySel(s)} title={s.short}>
                {s.label}
              </Button>
            ))}
            <Button onClick={() => { setSeed((s) => s + 1); setTouched(false); }}>{en ? 'New sample' : 'Nueva muestra'}</Button>
          </div>
          <Toggle label={en ? "Show true density" : "Mostrar la densidad real"} checked={truth} onChange={setTruth} />
          {est === 'kde' && <Toggle label={n <= 150 ? (en ? "Show individual kernels" : 'Mostrar los núcleos individuales') : (en ? "Individual kernels (only for n ≤ 150)" : 'Núcleos individuales (solo con n ≤ 150)')} checked={kernels} onChange={setKernels} disabled={n > 150} />}
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Current ISE" : "ISE actual"} value={num(ise, 4)} emphasis color={COL.cur} />
          <Readout label={(en ? `Oracle: grid minimum (${paramName} = ${fmtParam(oracle.value)})` : `Oráculo: mínimo de la rejilla (${paramName} = ${fmtParam(oracle.value)})`)} value={num(oracle.ise, 4)} color={COL.opt} />
          {sels.filter((s) => s.id !== 'opt').map((s) => (
            <Readout key={s.id} label={`${s.label} (${paramName} = ${fmtParam(s.value)})`} value={`ISE ${num(s.ise, 4)}`} color={s.color} />
          ))}
          <Readout label={en ? "Modes of f̂ (true density has 2)" : "Modas de f̂ (la verdad tiene 2)"} value={String(modes)} />
          <Readout label={en ? "Mass of f̂ in [−3.5, 3.5]" : "Masa de f̂ en [−3.5, 3.5]"} value={num(mass, 3)} />
          <Callout tone={ratio < 0.6 || ratio > 1.7 ? 'warn' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gap: '0.5rem', minWidth: 0 }}>
        <div style={panelTitle}>{en ? `Estimate from ${n} points (rug marks) versus the true density` : `Estimación con ${n} datos (barras al pie) frente a la densidad real`}</div>
        <Chart
          width={w}
          height={H1}
          x={{ domain: [LO, HI] }}
          y={{ domain: [0, YMAX], ticks: [0, 0.2, 0.4, 0.6].map((v) => ({ v, label: String(v) })) }}
          ariaLabel={en ? "Estimated density and true density" : "Estimador de densidad y densidad real"}
        >
          {(c) => (
            <g>
              {/* diferencia con la verdad */}
              <path
                d={`${pathOf(GRID, estVals, c, [0, YMAX])}L${c.sx(HI)},${c.sy(Math.min(YMAX, TRUTH_VALS[TRUTH_VALS.length - 1]))}${[...GRID].reverse().map((x, i) => `L${c.sx(x)},${c.sy(TRUTH_VALS[GRID.length - 1 - i])}`).join('')}Z`}
                fill={COL.err}
                fillOpacity={0.14}
                stroke="none"
              />
              {showKernels &&
                data.map((xi, i) => (
                  <path key={i} d={pathOf(GRID, kernelCurve(xi, GRID, param, n), c)} fill="none" stroke="var(--viz-1)" strokeWidth={1} opacity={0.32} />
                ))}
              {truth && <path d={pathOf(GRID, TRUTH_VALS, c)} fill="none" stroke="var(--ink-2)" strokeWidth={1.8} strokeDasharray="5 4" />}
              {est === 'hist' ? (
                <path d={stepPath(stepPts.map(([x, y]) => [x, Math.min(y, YMAX)] as [number, number]), c)} fill="none" stroke={COL.cur} strokeWidth={2.4} strokeLinejoin="round" />
              ) : (
                <path d={pathOf(GRID, estVals, c, [0, YMAX])} fill="none" stroke={COL.cur} strokeWidth={2.4} strokeLinejoin="round" />
              )}
              {data.map((xi, i) => (
                <line key={`r${i}`} x1={c.sx(xi)} x2={c.sx(xi)} y1={c.y0} y2={c.y0 - 7} stroke="var(--ink-2)" strokeWidth={1.2} opacity={0.7} />
              ))}
              <SvgText x={c.x1 - 4} y={c.y1 + 12} anchor="end" color={COL.cur}>
                {est === 'kde' ? `KDE, h = ${num(param, 3)}` : est === 'hist' ? (en ? `histogram, b = ${num(param, 3)}` : `histograma, b = ${num(param, 3)}`) : (en ? `k-nearest neighbors, k = ${kk}` : `k vecinos, k = ${kk}`)}
              </SvgText>
            </g>
          )}
        </Chart>
        <div style={panelTitle}>{en ? 'Integrated squared error versus smoothing parameter (log scale)' : 'Error cuadrático integrado frente al parámetro (escala logarítmica)'}</div>
        <Chart width={w} height={H2} x={xAxis2} y={{ domain: yDom2, log: true, ticks: logTicks(yDom2[0], yDom2[1], [1, 3]), label: 'ISE' }} ariaLabel={en ? "ISE versus smoothing parameter" : "ISE frente al parámetro de suavizado"}>
          {(c) => (
            <g>
              <path d={pathOf(params, curve.ise, c)} fill="none" stroke="var(--ink)" strokeWidth={1.8} />
              {sels.map((s) => (
                <g key={s.id}>
                  <line x1={c.sx(s.value)} x2={c.sx(s.value)} y1={c.y0} y2={c.y1} stroke={s.color} strokeWidth={1.4} strokeDasharray="3 3" opacity={0.9} />
                  <circle cx={c.sx(s.value)} cy={c.sy(Math.min(yDom2[1], Math.max(yDom2[0], s.ise)))} r={4} fill={s.color} stroke="var(--viz-surface)" strokeWidth={1.5} />
                </g>
              ))}
              <circle cx={c.sx(param)} cy={c.sy(Math.min(yDom2[1], Math.max(yDom2[0], ise)))} r={6} fill={COL.cur} stroke="var(--viz-surface)" strokeWidth={2} />
            </g>
          )}
        </Chart>
      </div>
      <Legend
        items={[
          { label: (en ? "true density" : 'densidad real'), color: 'var(--ink-2)', kind: 'dash' },
          { label: (en ? "estimator (current parameter)" : 'estimador (parámetro actual)'), color: COL.cur, kind: 'line' },
          { label: (en ? "difference from true density" : 'diferencia con la verdad'), color: COL.err, kind: 'area' },
          ...sels.map((s) => ({ label: s.label, color: s.color, kind: 'dot' as const })),
        ]}
      />
    </Widget>
  );
}
