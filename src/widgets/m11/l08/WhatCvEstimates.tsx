import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, Frame, SvgText, scaleOf, linearTicks, makeRng, mean, sd, corr, num, pct, panelTitle } from './lib';

/*
  Interactivo 4 de m11-l08: ¿qué estima la validación cruzada? (la pregunta de Bates, Hastie y Tibshirani, 2021).
  Modelo explícito: x ~ N(0, I_d), y = xᵀβ + ε con ε ~ N(0, 1), mínimos cuadrados sin intercepto. Para R conjuntos de
  tamaño n se calcula la CV de k pliegues (LOOCV por la fórmula cerrada e_i / (1 − h_ii)) y el error del modelo
  ajustado con los n datos, Err_XY = 1 + ‖β̂ − β‖², que con este diseño es exacto. El error esperado del procedimiento
  es Err(m) = 1 + d / (m − d − 1) entrenando con m datos. La nube no se alinea con la diagonal: la CV casi no sabe nada
  del modelo concreto; se centra en Err(n(1 − 1/k)).
*/

const R = 300;
type KOpt = '2' | '5' | '10' | 'loo';

/** Resuelve A x = b (A simétrica definida positiva, d × d, por filas) con Cholesky. */
function solveSpd(A: Float64Array, b: Float64Array, d: number): Float64Array {
  const Lm = new Float64Array(d * d);
  for (let i = 0; i < d; i++) {
    for (let j = 0; j <= i; j++) {
      let s = A[i * d + j];
      for (let q = 0; q < j; q++) s -= Lm[i * d + q] * Lm[j * d + q];
      Lm[i * d + j] = i === j ? Math.sqrt(Math.max(s, 1e-300)) : s / Lm[j * d + j];
    }
  }
  const z = new Float64Array(d);
  for (let i = 0; i < d; i++) {
    let s = b[i];
    for (let q = 0; q < i; q++) s -= Lm[i * d + q] * z[q];
    z[i] = s / Lm[i * d + i];
  }
  const x = new Float64Array(d);
  for (let i = d - 1; i >= 0; i--) {
    let s = z[i];
    for (let q = i + 1; q < d; q++) s -= Lm[q * d + i] * x[q];
    x[i] = s / Lm[i * d + i];
  }
  return x;
}

interface Sim {
  cv: number[];
  errXY: number[];
  se: number[];
}

function simulate(n: number, d: number, kOpt: KOpt, seed: number): Sim {
  const g = makeRng(4242 * seed + 7);
  const k = kOpt === 'loo' ? n : Number(kOpt);
  const cv: number[] = [];
  const errXY: number[] = [];
  const se: number[] = [];
  const X = new Float64Array(n * d);
  const y = new Float64Array(n);
  for (let r = 0; r < R; r++) {
    for (let q = 0; q < n * d; q++) X[q] = g.normal();
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = 0; j < d; j++) s += X[i * d + j];
      y[i] = s + g.normal();
    }
    const gram = (rows: (i: number) => boolean) => {
      const A = new Float64Array(d * d);
      const b = new Float64Array(d);
      for (let i = 0; i < n; i++) {
        if (!rows(i)) continue;
        for (let a = 0; a < d; a++) {
          const xa = X[i * d + a];
          b[a] += xa * y[i];
          for (let c = 0; c <= a; c++) A[a * d + c] += xa * X[i * d + c];
        }
      }
      for (let a = 0; a < d; a++) for (let c = a + 1; c < d; c++) A[a * d + c] = A[c * d + a];
      return { A, b };
    };
    const full = gram(() => true);
    const bh = solveSpd(full.A, full.b, d);
    let e2 = 0;
    for (let j = 0; j < d; j++) e2 += (bh[j] - 1) ** 2;
    errXY.push(1 + e2);
    const loss = new Float64Array(n);
    if (kOpt === 'loo') {
      for (let i = 0; i < n; i++) {
        const xi = X.subarray(i * d, i * d + d);
        const v = solveSpd(full.A, Float64Array.from(xi), d);
        let h = 0;
        let fit = 0;
        for (let j = 0; j < d; j++) {
          h += xi[j] * v[j];
          fit += xi[j] * bh[j];
        }
        loss[i] = ((y[i] - fit) / (1 - h)) ** 2;
      }
    } else {
      for (let f = 0; f < k; f++) {
        const tr = gram((i) => i % k !== f);
        const bf = solveSpd(tr.A, tr.b, d);
        for (let i = f; i < n; i += k) {
          let fit = 0;
          for (let j = 0; j < d; j++) fit += X[i * d + j] * bf[j];
          loss[i] = (y[i] - fit) ** 2;
        }
      }
    }
    cv.push(mean(loss));
    se.push(sd(loss) / Math.sqrt(n));
  }
  return { cv, errXY, se };
}

const quantile = (a: number[], q: number) => {
  const s = [...a].sort((u, v) => u - v);
  return s[Math.min(s.length - 1, Math.max(0, Math.floor(q * (s.length - 1))))];
};

export default function WhatCvEstimates({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [n, setN] = useState(40);
  const [d, setD] = useState(10);
  const [kOpt, setKOpt] = useState<KOpt>('5');
  const [seed, setSeed] = useState(1);
  const [ref, w] = useWidth<HTMLDivElement>(560, 260);

  const k = kOpt === 'loo' ? n : Number(kOpt);
  const nTr = n - n / k;
  const nTrS = Number.isInteger(nTr) ? String(nTr) : num(nTr, 1);
  const dMax = Math.max(1, Math.min(20, Math.floor(nTr) - 3));
  const dd = Math.min(d, dMax);
  const sim = useMemo(() => simulate(n, dd, kOpt, seed), [n, dd, kOpt, seed]);
  // eje común para las dos variables, recortando las colas largas de la CV
  const errN = 1 + dd / (n - dd - 1);
  const errTr = 1 + dd / (nTr - dd - 1);
  const rho = corr(sim.cv, sim.errXY);
  const cover = (target: (r: number) => number) => mean(sim.cv.map((c, r) => (Math.abs(c - target(r)) <= 1.96 * sim.se[r] ? 1 : 0)));
  const covXY = cover((r) => sim.errXY[r]);
  const covN = cover(() => errN);

  const lo = Math.min(quantile(sim.errXY, 0), quantile(sim.cv, 0.01));
  const hi = Math.max(quantile(sim.errXY, 0.985), quantile(sim.cv, 0.97));
  const H = narrow ? 300 : 340;
  const mg = { l: 44, r: 14, t: 16, b: 40 };
  const side = Math.min(w, 560);
  const sx = scaleOf(lo, hi, mg.l, side - mg.r);
  const sy = scaleOf(lo, hi, H - mg.b, mg.t);
  const ticks = linearTicks(lo, hi, narrow ? 4 : 6);

  const reset = () => {
    setN(40);
    setD(10);
    setKOpt('5');
    setSeed(1);
  };

  return (
    <Widget
      layout="side"
      onReset={reset}
      hint={en ? "Each point is a dataset. If CV estimated your model’s error, the cloud would fall on the diagonal. Change $k$, $n$ and $d$: does it ever line up?" : "Cada punto es un conjunto de datos. Si la CV estimara el error de tu modelo, la nube caería sobre la diagonal. Cambia $k$, $n$ y $d$: ¿se alinea alguna vez?"}
      controls={
        <>
          <Segmented label={en ? "Folds $k$" : "Pliegues $k$"} value={kOpt} onChange={setKOpt} options={[{ value: '2', label: '2' }, { value: '5', label: '5' }, { value: '10', label: '10' }, { value: 'loo', label: 'LOO' }]} />
          <Slider label={en ? "Size $n$" : "Tamaño $n$"} value={n} min={20} max={200} step={5} onChange={setN} format={(v) => String(v)} />
          <Slider label={en ? "Dimension $d$" : "Dimensión $d$"} value={dd} min={1} max={dMax} step={1} onChange={setD} format={(v) => String(v)} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another' : 'Otros'} {R} {en ? 'datasets' : 'conjuntos'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Correlation between CV and $\\mathrm{Err}_{XY}$" : "Correlación entre CV y $\\mathrm{Err}_{XY}$"} value={num(rho, 2).replace('-', '−')} emphasis />
          <Readout label={en ? "Mean CV" : "Media de la CV"} value={num(mean(sim.cv), 3)} color="var(--viz-1)" />
          <Readout label={`$\\mathrm{Err}$ ${en ? 'training on' : 'entrenando con'} $n(1 - 1/k) = ${nTrS}$`} value={num(errTr, 3)} color="var(--viz-2)" />
          <Readout label={en ? "Mean $\\mathrm{Err}_{XY}$ and $\\mathrm{Err}(n)$" : "Media de $\\mathrm{Err}_{XY}$ y $\\mathrm{Err}(n)$"} value={`${num(mean(sim.errXY), 3)} ${en ? 'and' : 'y'} ${num(errN, 3)}`} color="var(--viz-5)" />
          <Readout label={en ? "Standard deviation of CV and $\\mathrm{Err}_{XY}$" : "Desv. típica de la CV y de $\\mathrm{Err}_{XY}$"} value={`${num(sd(sim.cv), 3)} ${en ? 'and' : 'y'} ${num(sd(sim.errXY), 3)}`} />
          <Readout label={en ? "Naive 95% CI coverage: $\\mathrm{Err}_{XY}$ / $\\mathrm{Err}(n)$" : "Cobertura del IC ingenuo del 95 %: de $\\mathrm{Err}_{XY}$ / de $\\mathrm{Err}(n)$"} value={`${pct(covXY, 0)} / ${pct(covN, 0)}`} />
          <Callout tone="info">
            <RichText text={en ? `The correlation is ${num(rho, 2).replace('-', '−')}: knowing the CV of your data tells you very little about the error of the model you will deliver. What CV estimates correctly on average is the expected error of the procedure, ${num(errTr, 3)} for samples of $${nTrS}$ observations.` : `La correlación es ${num(rho, 2).replace('-', '−')}: saber la CV de tus datos casi no dice nada del error del modelo que vas a entregar. Lo que la CV acierta en media es el error esperado del procedimiento, ${num(errTr, 3)} para muestras de $${nTrS}$ datos.`} />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? `CV with ${kOpt === 'loo' ? 'LOO' : `${k} folds`} versus the true error of the model fitted on all $n$ observations` : `CV de ${kOpt === 'loo' ? 'LOO' : `${k} pliegues`} frente al error real del modelo ajustado con los $n$ datos`} />
      </div>
      <div ref={ref} style={{ minWidth: 0 }}>
        <Frame width={side} height={H} m={mg} sx={sx} sy={sy} xTicks={ticks} yTicks={ticks} xLabel={en ? "Err_XY: true error of fitted model" : "Err_XY: error real del modelo ajustado"} yLabel={en ? "CV estimate" : "estimación de CV"} ariaLabel={en ? "Scatterplot of CV estimates against conditional error" : "Nube de estimaciones de CV frente al error condicional"}>
          <line x1={sx(lo)} y1={sy(lo)} x2={sx(hi)} y2={sy(hi)} stroke="var(--ink-2)" strokeWidth={1.3} strokeDasharray="5 4" />
          <line x1={mg.l} x2={side - mg.r} y1={sy(errTr)} y2={sy(errTr)} stroke="var(--viz-2)" strokeWidth={1.6} />
          <line x1={sx(errN)} x2={sx(errN)} y1={mg.t} y2={H - mg.b} stroke="var(--viz-5)" strokeWidth={1.6} />
          {sim.cv.map((c, i) => (
            <circle key={i} cx={sx(sim.errXY[i])} cy={sy(c)} r={2.8} fill="var(--viz-1)" opacity={0.55} />
          ))}
          <SvgText x={side - mg.r - 4} y={sy(errTr) - 6} anchor="end" size={10.5} color="var(--viz-2)">
            Err(n(1 − 1/k))
          </SvgText>
          <SvgText x={sx(errN) + 4} y={mg.t + 10} size={10.5} color="var(--viz-5)">
            Err(n)
          </SvgText>
          <SvgText x={sx(hi) - 4} y={sy(hi) + 16} anchor="end" size={10.5}>
            CV = Err_XY
          </SvgText>
        </Frame>
      </div>
      <Legend
        items={[
          { label: en ? "one dataset" : "un conjunto de datos", color: 'var(--viz-1)', kind: 'dot' },
          { label: en ? "diagonal: CV = true error" : "diagonal: CV = error real", color: 'var(--ink-2)', kind: 'dash' },
          { label: en ? "expected error with $n(1-1/k)$ observations" : "error esperado con $n(1-1/k)$ datos", color: 'var(--viz-2)', kind: 'line' },
          { label: en ? "expected error with $n$ observations" : "error esperado con $n$ datos", color: 'var(--viz-5)', kind: 'line' },
        ]}
      />
    </Widget>
  );
}
