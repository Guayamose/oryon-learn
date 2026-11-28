import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, FunctionGraph, Region, Segment, Segmented, Slider, Readout, Callout, RichText, Legend, LineChart, num, pct, r2, useNarrow, useWidth } from '@/widgets/kit';
import { normals, normCdf, normPdf } from './lib';

/*
  Interactivo 2 de m13-l19: el colapso del tamaño muestral efectivo.
  Modelo: origen N(0, 1), destino N(mu, 1), pesos exactos w(x) = exp(mu x - mu^2 / 2), E_S[w^2] = e^{mu^2}.
  Pérdida de un clasificador fijo que se equivoca cuando x > 1: R_T = P_T(X > 1) = Phi(mu - 1).
  Se repite el experimento 200 veces (muestras de origen independientes de tamaño n, con rng fijo) y se muestran
  los 200 estimadores de R_T: ponderado (1/n) sum w_i l_i, recortado (w_i -> min(w_i, tau)) o autonormalizado
  sum w_i l_i / sum w_i. Arriba, la primera muestra con un tallo por punto de altura 0.6 sqrt(w_i / sum w_j).
  Abajo, n_eff / n de Kish frente a la predicción e^{-mu^2}.
*/

type Est = 'iw' | 'clip' | 'sn';
const REPS = 200;
const CHART_REPS = 40;
const NS = [100, 1000, 5000];
const MUS = Array.from({ length: 13 }, (_, i) => i * 0.25);
const pool = new Map<number, Float64Array>();
const zFor = (n: number) => {
  if (!pool.has(n)) pool.set(n, normals(1000 + n, REPS * n));
  return pool.get(n)!;
};

function Strip({ ests, truth, color, locale }: { ests: number[]; truth: number; color: string; locale: Locale }) {
  const en = locale === 'en';
  const [ref, width] = useWidth<HTMLDivElement>(560);
  const H = 116;
  const L = 12;
  const Rr = 12;
  const XMAX = 2;
  const sx = (v: number) => r2(L + (Math.min(Math.max(v, 0), XMAX) / XMAX) * (width - L - Rr));
  const mean = ests.reduce((a, b) => a + b, 0) / ests.length;
  const sd = Math.sqrt(ests.reduce((a, b) => a + (b - mean) ** 2, 0) / (ests.length - 1));
  const out = ests.filter((v) => v > XMAX).length;
  return (
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg viewBox={`0 0 ${width} ${H}`} width={width} height={H} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label={en ? "The 200 target risk estimates" : "Las 200 estimaciones del riesgo en destino"}>
        {[0, 0.5, 1, 1.5, 2].map((t) => (
          <g key={t}>
            <line x1={sx(t)} x2={sx(t)} y1={14} y2={H - 22} stroke="var(--viz-grid)" />
            <text x={sx(t)} y={H - 6} fontSize={11} textAnchor={t === 0 ? 'start' : t === 2 ? 'end' : 'middle'} fill="var(--ink-3)">{t === 2 ? '≥ 2' : num(t, 1)}</text>
          </g>
        ))}
        {ests.map((v, i) => (
          <circle key={i} cx={sx(v)} cy={r2(22 + ((i * 37) % 53))} r={2.6} fill={color} opacity={0.55} />
        ))}
        <line x1={sx(truth)} x2={sx(truth)} y1={10} y2={H - 22} stroke="var(--ink)" strokeWidth={2} />
        <text x={sx(truth) + 4} y={11} fontSize={11} fill="var(--ink)">{`R_T = ${num(truth, 3)}`}</text>
        <line x1={sx(mean - sd)} x2={sx(mean + sd)} y1={86} y2={86} stroke="var(--ink-2)" strokeWidth={2} />
        <circle cx={sx(mean)} cy={86} r={4.5} fill="var(--surface)" stroke="var(--ink-2)" strokeWidth={2} />
        {out > 0 && (
          <text x={width - Rr} y={11} fontSize={11} textAnchor="end" fill="var(--viz-8)">{(en ? `${out} above 2` : `${out} por encima de 2`)}</text>
        )}
      </svg>
    </div>
  );
}

export default function WeightVariance({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [mu, setMu] = useState(1.5);
  const [n, setN] = useState(1000);
  const [est, setEst] = useState<Est>('iw');
  const [logTau, setLogTau] = useState(1); // tau = 10^logTau

  const tau = 10 ** logTau;
  const truth = normCdf(mu - 1);
  const Z = zFor(n);

  const sim = useMemo(() => {
    const ests: number[] = [];
    let neff0 = 0;
    let top0 = 0;
    const stems: { x: number; s: number }[] = [];
    const c = mu * mu * 0.5;
    for (let r = 0; r < REPS; r++) {
      let sw = 0;
      let sw2 = 0;
      let swl = 0;
      let sc = 0;
      let mx = 0;
      for (let i = 0; i < n; i++) {
        const z = Z[r * n + i];
        const w = Math.exp(mu * z - c);
        const l = z > 1 ? 1 : 0;
        sw += w;
        sw2 += w * w;
        swl += w * l;
        sc += Math.min(w, tau) * l;
        if (w > mx) mx = w;
      }
      ests.push(est === 'iw' ? swl / n : est === 'clip' ? sc / n : swl / sw);
      if (r === 0) {
        neff0 = (sw * sw) / sw2;
        top0 = mx / sw;
        const idx = Array.from({ length: n }, (_, i) => i);
        idx.sort((a, b) => Z[b] - Z[a]);
        for (const i of idx.slice(0, Math.min(n, 260))) stems.push({ x: Z[i], s: Math.exp(mu * Z[i] - c) / sw });
      }
    }
    const mean = ests.reduce((a, b) => a + b, 0) / REPS;
    const sd = Math.sqrt(ests.reduce((a, b) => a + (b - mean) ** 2, 0) / (REPS - 1));
    const rmse = Math.sqrt(ests.reduce((a, b) => a + (b - truth) ** 2, 0) / REPS);
    return { ests, mean, sd, rmse, neff0, top0, stems };
  }, [mu, n, est, tau, Z, truth]);

  const chart = useMemo(() => {
    const emp: [number, number][] = [];
    for (const m of MUS) {
      const v: number[] = [];
      for (let r = 0; r < CHART_REPS; r++) {
        let sw = 0;
        let sw2 = 0;
        for (let i = 0; i < n; i++) {
          const w = Math.exp(m * Z[r * n + i] - (m * m) / 2);
          sw += w;
          sw2 += w * w;
        }
        v.push((sw * sw) / sw2 / n);
      }
      v.sort((a, b) => a - b);
      emp.push([m, 0.5 * (v[CHART_REPS / 2 - 1] + v[CHART_REPS / 2])]);
    }
    return emp;
  }, [n, Z]);

  const theo: [number, number][] = Array.from({ length: 61 }, (_, i) => [i * 0.05, Math.max(Math.exp(-((i * 0.05) ** 2)), 1e-4)]);
  const color = est === 'iw' ? 'var(--viz-5)' : est === 'clip' ? 'var(--viz-3)' : 'var(--viz-7)';
  const yTop = 0.62;
  // altura = 0.6 * raíz del peso normalizado: un punto con todo el peso mide 0.6 y uno con el 1 %, 0.06
  const stemH = (share: number) => 0.6 * Math.sqrt(share);

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setMu(1.5);
        setN(1000);
        setEst('iw');
        setLogTau(1);
      }}
      hint={en ? "Raise μ to see how a few points dominate the weights. Then clip the weights and compare bias and spread." : "Sube μ y mira cómo unos pocos puntos acaparan el peso. Después recorta los pesos y compara sesgo y dispersión."}
      controls={
        <>
          <Slider label={en ? "Target shift $\\mu$" : "Desplazamiento del destino $\\mu$"} value={mu} min={0} max={3} step={0.05} onChange={setMu} format={(v) => num(v, 2)} />
          <Segmented label={en ? "Source sample size" : "Tamaño de la muestra de origen"} value={String(n)} options={NS.map((v) => ({ value: String(v), label: `n = ${v}` }))} onChange={(v) => setN(Number(v))} />
          <Segmented
            label={en ? "Estimator of $R_T$" : "Estimador de $R_T$"}
            value={est}
            options={[
              { value: 'iw', label: (en ? "Weighted" : 'Ponderado') },
              { value: 'clip', label: (en ? "Clipped" : 'Recortado') },
              { value: 'sn', label: (en ? "Self-normalized" : 'Autonormalizado') },
            ]}
            onChange={(v) => setEst(v as Est)}
          />
          {est === 'clip' && <Slider label={en ? "Clipping threshold $\\tau$" : "Umbral de recorte $\\tau$"} value={logTau} min={0} max={3} step={0.05} onChange={setLogTau} format={(v) => num(10 ** v, v < 1 ? 2 : 0)} />}
        </>
      }
      readouts={
        <>
          <Readout label="$\mathbb{E}_S[w^2] = e^{\mu^2}$" value={num(Math.exp(mu * mu), mu > 2 ? 0 : 2)} />
          <Readout label={en ? "$n e^{-\\mu^2}$ (prediction)" : "$n e^{-\\mu^2}$ (predicción)"} value={num(n * Math.exp(-mu * mu), 1)} />
          <Readout label={en ? "Kish $n_{\\text{eff}}$ (sample 1)" : "$n_{\\text{eff}}$ de Kish (muestra 1)"} value={num(sim.neff0, 1)} emphasis />
          <Readout label={en ? "Largest normalized weight" : "Peso del punto más pesado"} value={pct(sim.top0)} />
          <Readout label={en ? "Mean ± standard deviation of 200 estimates" : "Media ± desviación de las 200 estimaciones"} value={`${num(sim.mean, 3)} ± ${num(sim.sd, 3)}`} color={color} emphasis />
          <Readout label={en ? "Bias and RMSE" : "Sesgo y RMSE"} value={`${num(sim.mean - truth, 3)} ${en ? 'and' : 'y'} ${num(sim.rmse, 3)}`} />
          {mu >= 2 && est === 'iw' && (
            <Callout tone="warn">
              <RichText text={en ? "Most estimates fall below $R_T$ and a few lie far above it. Rare events raise the expectation to the true value." : "La mayoría de estimaciones quedan por debajo de $R_T$ y unas pocas muy por encima: el estimador es insesgado, pero su media la sostienen sucesos raros."} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.25fr) minmax(0, 1fr)', gap: '0.9rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-3.5, 6.5]} y={[0, yTop]} equal={false} height={narrow ? 220 : 250} grid={false} ticks xStep={1} yStep={0.2} ariaLabel={en ? "Source and target densities and first-sample weights" : "Densidades de origen y destino y pesos de la primera muestra"}>
            <Region f={() => yTop} a={1} b={6.5} color="var(--viz-8)" opacity={0.07} />
            <FunctionGraph f={(x) => normPdf(x)} color="var(--viz-1)" width={2} />
            <FunctionGraph f={(x) => normPdf(x, mu)} color="var(--viz-2)" width={2} />
            {sim.stems.map((s, i) => (
              <Segment key={i} from={[s.x, 0]} to={[s.x, stemH(s.s)]} color="var(--viz-5)" width={1.5} opacity={0.8} />
            ))}
          </Plot>
          <div style={{ marginTop: '1.1rem' }}>
          <Legend
            items={[
              { label: (en ? "source $N(0, 1)$" : 'origen $N(0, 1)$'), color: 'var(--viz-1)', kind: 'line' },
              { label: (en ? "target $N(\\mu, 1)$" : 'destino $N(\\mu, 1)$'), color: 'var(--viz-2)', kind: 'line' },
              { label: (en ? "stem height $0.6\\sqrt{w_i / \\sum_j w_j}$" : 'tallo de altura $0.6\\sqrt{w_i / \\sum_j w_j}$'), color: 'var(--viz-5)', kind: 'line' },
              { label: (en ? "classification errors occur for $x > 1$" : 'el clasificador falla si $x > 1$'), color: 'var(--viz-8)', kind: 'area' },
            ]}
          />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <LineChart
            height={narrow ? 210 : 250}
            endDots={false}
            marker={mu}
            series={[
              { name: (en ? "prediction e^(−μ²)" : 'predicción e^(−μ²)'), points: theo, color: 'var(--ink-2)', dashed: true },
              { name: (en ? "Kish (median of 40)" : 'Kish (mediana de 40)'), points: chart, color: 'var(--viz-5)' },
            ]}
            x={{ label: 'μ', domain: [0, 3] }}
            y={{ label: 'n_eff / n', log: true, domain: [1e-4, 1] }}
          />
        </div>
      </div>
      <div style={{ marginTop: '0.4rem', font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)' }}>
        <RichText text={en ? "The 200 estimates of $R_T$ (dots), their mean ± one standard deviation (bar), and the true value (line)" : "Las 200 estimaciones de $R_T$ (puntos), su media ± una desviación (barra) y el valor verdadero (línea)"} />
      </div>
      <Strip ests={sim.ests} truth={truth} color={color} locale={locale} />
    </Widget>
  );
}
