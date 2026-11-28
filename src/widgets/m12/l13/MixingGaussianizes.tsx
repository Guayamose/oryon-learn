import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Callout, RichText, Segmented, Legend, rng, num, useNarrow, r2 } from '@/widgets/kit';
import { ChartFrame, pathOf, useChart } from './chart';
import { moments, negentropyLogcosh, panelTitle, phi } from './lib';

/*
  Interactivo 3 de m12-l13: mezclar gaussianiza.
  Modelo explícito: y_k = (s_1 + ... + s_k)/√k con s_j iid de media 0 y varianza 1 de una de cuatro leyes:
  uniforme en [−√3, √3] (curtosis −1.2), binaria ±1 (−2), Laplace (3) y exponencial centrada (asimetría 2, curtosis 6).
  Histograma con M = 20000 muestras de y_k (rng(100 + k)); curva de la curtosis con M = 8000 por k (rng(500 + k)).
  Teoría: curtosis(y_k) = κ/k, asimetría(y_k) = γ/√k (aditividad de los cumulantes).
*/

type Law = 'unif' | 'bin' | 'lap' | 'exp';
const LAW: Record<Law, { kurt: number; skew: number; name: string }> = {
  unif: { kurt: -1.2, skew: 0, name: 'uniforme' },
  bin: { kurt: -2, skew: 0, name: 'binaria ±1' },
  lap: { kurt: 3, skew: 0, name: 'Laplace' },
  exp: { kurt: 6, skew: 2, name: 'exponencial' },
};
const KMAX = 30;
const M = 20000;
const MC = 8000;

function draw(law: Law, g: ReturnType<typeof rng>): number {
  if (law === 'unif') return (2 * g.uniform() - 1) * Math.sqrt(3);
  if (law === 'bin') return g.uniform() < 0.5 ? -1 : 1;
  if (law === 'lap') {
    const v = g.uniform() - 0.5;
    return (-Math.sign(v) * Math.log(1 - 2 * Math.abs(v))) / Math.SQRT2;
  }
  let u = g.uniform();
  while (u === 0) u = g.uniform();
  return -Math.log(u) - 1;
}

function sample(law: Law, k: number, m: number, seed: number) {
  const g = rng(seed);
  const y = new Float64Array(m);
  const sk = Math.sqrt(k);
  for (let i = 0; i < m; i++) {
    let s = 0;
    for (let j = 0; j < k; j++) s += draw(law, g);
    y[i] = s / sk;
  }
  return y;
}

const CURVES: Partial<Record<Law, { k: number; kurt: number }[]>> = {};
const curveOf = (law: Law) => (CURVES[law] ??= Array.from({ length: KMAX }, (_, i) => ({ k: i + 1, kurt: moments(sample(law, i + 1, MC, 500 + i)).kurt })));

export default function MixingGaussianizes({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [law, setLaw] = useState<Law>('lap');
  const [k, setK] = useState(1);
  const narrow = useNarrow();
  const L = LAW[law];

  const cur = useMemo(() => {
    const y = sample(law, k, M, 100 + k);
    const mo = moments(y);
    const bins = 60;
    const lo = -4.5;
    const hi = 4.5;
    const bw = (hi - lo) / bins;
    const h = new Array(bins).fill(0);
    for (let i = 0; i < M; i++) {
      const b = Math.floor((y[i] - lo) / bw);
      if (b >= 0 && b < bins) h[b]++;
    }
    return { mo, j: negentropyLogcosh(y), hist: h.map((v, b) => ({ x0: lo + b * bw, x1: lo + (b + 1) * bw, d: v / (M * bw) })) };
  }, [law, k]);

  const yMax = Math.max(0.6, Math.min(1.6, Math.max(...cur.hist.map((b) => b.d)) * 1.08));
  const cH = useChart([-4.5, 4.5], [0, yMax], 210, { l: 36, r: 8, t: 8, b: 24 });
  const curve = curveOf(law);
  const kLo = Math.min(0, L.kurt, ...curve.map((p) => p.kurt)) * 1.1 - 0.25;
  const kHi = Math.max(0, L.kurt, ...curve.map((p) => p.kurt)) * 1.1 + 0.25;
  const cK = useChart([0, KMAX + 1], [kLo, kHi], 190, { l: 36, r: 10, t: 8, b: 24 });
  const theo = L.kurt / k;

  const englishLaw = { unif: 'uniform', bin: 'binary', lap: 'Laplace', exp: 'exponential' };
  const msg =
    k === 1
      ? (en ? `A single ${englishLaw[law]} variable has excess kurtosis ${num(L.kurt, 1)}, and its histogram is far from a bell curve. Increase $k$.` : `Una sola variable ${L.name}: su curtosis en exceso es ${num(L.kurt, 1)} y el histograma está lejos de la campana. Sube $k$.`)
      : Math.abs(cur.mo.kurt) < 0.1
        ? (en ? `At $k = ${k}$, kurtosis is ${num(cur.mo.kurt, 3)} (theory ${num(theo, 3)}), and the histogram is nearly indistinguishable from a Gaussian. A mixture of many sources is more Gaussian than each source individually. ICA reverses that process.` : `Con $k = ${k}$ la curtosis es ${num(cur.mo.kurt, 3)} (teoría ${num(theo, 3)}) y el histograma es casi indistinguible de la gaussiana. Una mezcla de muchas fuentes es «más gaussiana» que cada fuente: ICA recorre el camino al revés.`)
        : (en ? `At $k = ${k}$, kurtosis has dropped to ${num(cur.mo.kurt, 3)}, close to $\\kappa/k = ${num(theo, 3)}$. Adding each source brings the mixture closer to a Gaussian.` : `Con $k = ${k}$ la curtosis ya ha caído a ${num(cur.mo.kurt, 3)}, cerca de $\\kappa/k = ${num(theo, 3)}$. Cada fuente que se suma acerca la mezcla a la gaussiana.`);

  return (
    <Widget locale={locale}
      onReset={() => {
        setLaw('lap');
        setK(1);
      }}
      hint={en ? "Choose a source distribution and sum $k$ independent copies, normalized to unit variance. The histogram approaches the bell curve and kurtosis decays as $\\kappa/k$." : "Elige la ley de las fuentes y suma $k$ copias independientes (normalizadas a varianza 1). Mira cómo el histograma se acerca a la campana y la curtosis cae como $\\kappa/k$."}
      controls={
        <>
          <Segmented
            label={en ? "Distribution of each source" : "Ley de cada fuente"}
            value={law}
            onChange={setLaw}
            options={[
              { value: 'unif', label: (en ? "Uniform" : 'Uniforme') },
              { value: 'bin', label: (en ? "Binary" : 'Binaria') },
              { value: 'lap', label: 'Laplace' },
              { value: 'exp', label: (en ? "Exponential" : 'Exponencial') },
            ]}
          />
          <Slider label={en ? "Number of sources in the sum $k$" : "Número de fuentes sumadas $k$"} value={k} min={1} max={KMAX} step={1} onChange={setK} color="var(--viz-1)" />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Sample excess kurtosis" : "Curtosis en exceso (muestra)"} value={num(cur.mo.kurt, 3)} emphasis />
          <Readout label={en ? "Theory $\\kappa/k$" : "Teoría $\\kappa/k$"} value={num(theo, 3)} tex />
          {law === 'exp' && <Readout label={en ? "Sample skewness · theory $2/\\sqrt{k}$" : "Asimetría (muestra) · teoría $2/\\sqrt{k}$"} value={`${num(cur.mo.skew, 3)} · ${num(2 / Math.sqrt(k), 3)}`} tex />}
          <Readout label="$J_G \times 10^3$" value={num(cur.j * 1000, 3)} tex />
          <Callout tone={Math.abs(cur.mo.kurt) < 0.1 ? 'good' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.15fr) minmax(0, 0.85fr)', gap: '0.8rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={(en ? `Histogram of $y_k = (s_1 + \\dots + s_k)/\\sqrt{k}$, ${M} samples` : `Histograma de $y_k = (s_1 + \\dots + s_k)/\\sqrt{k}$, ${M} muestras`)} />
          </div>
          <ChartFrame c={cH} xTicks={[-4, -2, 0, 2, 4]} ariaLabel={en ? "Histogram of the normalized sum compared with the normal density" : "Histograma de la suma normalizada frente a la densidad normal"}>
            {cur.hist.map((b, i) => (
              <rect key={i} x={cH.sx(b.x0)} width={r2(Math.max(0.5, cH.sx(b.x1) - cH.sx(b.x0) - 0.5))} y={cH.sy(Math.min(b.d, yMax))} height={r2(cH.sy(0) - cH.sy(Math.min(b.d, yMax)))} fill="var(--viz-1)" fillOpacity={0.6} />
            ))}
            <path d={pathOf(Array.from({ length: 181 }, (_, i) => [-4.5 + i * 0.05, phi(-4.5 + i * 0.05)] as [number, number]), cH.sx, cH.sy)} fill="none" stroke="var(--ink-2)" strokeWidth={2} strokeDasharray="5 3" />
          </ChartFrame>
          <Legend
            items={[
              { label: (en ? "sample of yₖ" : 'muestra de yₖ'), color: 'var(--viz-1)', kind: 'area' },
              { label: 'N(0, 1)', color: 'var(--ink-2)', kind: 'dash' },
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Excess kurtosis of $y_k$ by number of sources $k$" : "Curtosis en exceso de $y_k$ según el número de fuentes $k$"} />
          </div>
          <ChartFrame c={cK} xTicks={[1, 10, 20, 30]} ariaLabel={en ? "Kurtosis of the sum by number of sources" : "Curtosis de la suma en función del número de fuentes"}>
            <line x1={cK.sx(0)} x2={cK.sx(KMAX + 1)} y1={cK.sy(0)} y2={cK.sy(0)} stroke="var(--viz-axis)" strokeWidth={1} />
            <path d={pathOf(Array.from({ length: 300 }, (_, i) => { const kk = 1 + (i * (KMAX - 1)) / 299; return [kk, L.kurt / kk] as [number, number]; }), cK.sx, cK.sy)} fill="none" stroke="var(--ink-2)" strokeWidth={1.8} strokeDasharray="5 3" />
            {curve.map((p) => (
              <circle key={p.k} cx={cK.sx(p.k)} cy={cK.sy(p.k === k ? cur.mo.kurt : p.kurt)} r={p.k === k ? 5 : 2.8} fill={p.k === k ? 'var(--viz-5)' : 'var(--viz-1)'} stroke={p.k === k ? 'var(--viz-surface)' : 'none'} strokeWidth={1.5} />
            ))}
          </ChartFrame>
          <Legend
            items={[
              { label: `κ/k con κ = ${num(L.kurt, 1)}`, color: 'var(--ink-2)', kind: 'dash' },
              { label: (en ? `sample (${MC} per k, active point from the histogram)` : `muestra (${MC} por k; el punto activo, la del histograma)`), color: 'var(--viz-1)', kind: 'dot' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
