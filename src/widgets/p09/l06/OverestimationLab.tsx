import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Polygon, Segment, Label, Slider, Readout, Legend, Callout, RichText, rng, useNarrow } from '@/widgets/kit';
import { fx, normals, normCdf } from './lib';

/*
  Interactivo 2 de p09-l06: por qué el objetivo usa el mínimo de dos críticos.
  Pregunta: si el actor sube por el crítico, ¿qué valor acaba usando el objetivo y cuánto se equivoca?
  Modelo: K acciones con valor verdadero 0 (ninguna es mejor). Cada crítico ve Q̂ᵢ(a_k) = ε_ik con ε ~ N(0, σ²) y
  correlación ρ entre los dos críticos en la misma acción. Se comparan tres estimadores del valor de la acción elegida:
  máximo de un crítico, doble Q desacoplado (elige con Q̂₁, evalúa con Q̂₂) y máximo del mínimo (SAC y TD3).
  Monte Carlo con semilla fija: 6000 repeticiones.
*/

const N = 6000;
const BINS = 70;
const C = {
  single: 'var(--viz-8)',
  double: 'var(--viz-3)',
  clipped: 'var(--viz-1)',
};

/** E[max de K normales estándar iid] por cuadratura: ∫ x K φ(x) Φ(x)^{K−1} dx. */
function expectedMax(K: number) {
  const n = 3201;
  let acc = 0;
  const dx = 16 / (n - 1);
  for (let i = 0; i < n; i++) {
    const x = -8 + i * dx;
    const phi = Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
    acc += x * K * phi * normCdf(x) ** (K - 1) * dx * (i === 0 || i === n - 1 ? 0.5 : 1);
  }
  return acc;
}

export default function OverestimationLab({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [K, setK] = useState(10);
  const [sigma, setSigma] = useState(1);
  const [rho, setRho] = useState(0);
  const narrow = useNarrow();

  const sim = useMemo(() => {
    const z1 = normals(rng(2026).uniform, N * K);
    const z2 = normals(rng(1801).uniform, N * K);
    const c = Math.sqrt(1 - rho * rho);
    const single = new Float64Array(N);
    const double = new Float64Array(N);
    const clipped = new Float64Array(N);
    for (let r = 0; r < N; r++) {
      let best1 = -Infinity;
      let arg1 = 0;
      let bestMin = -Infinity;
      for (let k = 0; k < K; k++) {
        const e1 = sigma * z1[r * K + k];
        const e2 = sigma * (rho * z1[r * K + k] + c * z2[r * K + k]);
        if (e1 > best1) {
          best1 = e1;
          arg1 = k;
        }
        const m = Math.min(e1, e2);
        if (m > bestMin) bestMin = m;
      }
      single[r] = best1;
      double[r] = sigma * (rho * z1[r * K + arg1] + c * z2[r * K + arg1]);
      clipped[r] = bestMin;
    }
    const mean = (a: Float64Array) => a.reduce((s, x) => s + x, 0) / a.length;
    return { single, double, clipped, m: { single: mean(single), double: mean(double), clipped: mean(clipped) } };
  }, [K, sigma, rho]);

  const lo = -3.5 * sigma;
  const hi = 4.5 * sigma;
  const width = (hi - lo) / BINS;
  const hist = (a: Float64Array) => {
    const counts = new Array(BINS).fill(0);
    for (const x of a) {
      const b = Math.floor((x - lo) / width);
      if (b >= 0 && b < BINS) counts[b]++;
    }
    const pts: [number, number][] = [[lo, 0]];
    counts.forEach((cnt, b) => {
      const d = cnt / (N * width);
      pts.push([lo + b * width, d], [lo + (b + 1) * width, d]);
    });
    pts.push([hi, 0]);
    return pts;
  };
  const curves = { single: hist(sim.single), double: hist(sim.double), clipped: hist(sim.clipped) };
  const yMax = Math.max(0.5 / sigma, ...Object.values(curves).flatMap((c) => c.map((p) => p[1]))) * 1.12;
  const theoryMax = sigma * expectedMax(K);
  const gamma = 0.99;

  return (
    <Widget
      onReset={() => {
        setK(10);
        setSigma(1);
        setRho(0);
      }}
      hint={en ? "Increase K, the number of actions the actor compares, and watch how far the red curve moves from zero. Then raise ρ and check what the minimum does when the critics share errors." : "Sube K (cuántas acciones compara el actor) y observa cómo se aleja la curva roja de cero. Después sube ρ: ¿qué le pasa al mínimo cuando los dos críticos se equivocan igual?"}
      controls={
        <>
          <Slider label={en ? "Actions compared $K$" : "Acciones comparadas $K$"} value={K} min={1} max={50} step={1} onChange={setK} format={(v) => String(v)} />
          <Slider label={en ? "Noise per critic $\\sigma$" : "Ruido de cada crítico $\\sigma$"} value={sigma} min={0.1} max={2} step={0.05} onChange={setSigma} format={(v) => fx(v, 2)} />
          <Slider label={en ? "Correlation between critics $\\rho$" : "Correlación entre críticos $\\rho$"} value={rho} min={0} max={0.99} step={0.01} onChange={setRho} format={(v) => fx(v, 2)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Bias of $\\max_k \\hat Q_1$" : "Sesgo de $\\max_k \\hat Q_1$"} value={fx(sim.m.single, 3)} color={C.single} />
          <Readout label={en ? "Theory: $\\sigma\\,\\E[\\max_k Z_k]$" : "Teoría: $\\sigma\\,\\E[\\max_k Z_k]$"} value={fx(theoryMax, 3)} />
          <Readout label={en ? "Decoupled Double Q bias" : "Sesgo de doble Q desacoplado"} value={fx(sim.m.double, 3)} color={C.double} />
          <Readout label={en ? "Bias of $\\max_k \\min(\\hat Q_1, \\hat Q_2)$" : "Sesgo de $\\max_k \\min(\\hat Q_1, \\hat Q_2)$"} value={fx(sim.m.clipped, 3)} color={C.clipped} emphasis />
          <Readout label={en ? "Bias with critic feedback, $\\gamma b/(1-\\gamma)$ at $\\gamma=0.99$" : "Sesgo de un crítico realimentado, $\\gamma b/(1-\\gamma)$ con $\\gamma=0.99$"} value={fx((gamma * sim.m.single) / (1 - gamma), 1)} />
          {rho > 0.9 && (
            <Callout tone="warn">
              <RichText text={en ? "The minimum barely corrects the values when critics are nearly identical, because shared errors survive. Each critic therefore has its own initialization." : "Con críticos casi idénticos el mínimo apenas corrige: el error compartido sobrevive. Por eso cada crítico tiene su propia inicialización."} />
            </Callout>
          )}
          {K === 1 && (
            <Callout tone="info">
              <RichText text={`${en ? 'With one action, selection is fixed. One critic is unbiased and the minimum underestimates by' : 'Con una sola acción no hay selección: un crítico es insesgado y el mínimo subestima en'} $\\sigma\\sqrt{(1-\\rho)/\\pi} = ${fx(sigma * Math.sqrt((1 - rho) / Math.PI), 3)}$.`} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.15rem 0.25rem' }}>
        <RichText text={en ? "Error of the value used in the target (true value 0), 6000 repetitions" : "Error del valor usado en el objetivo (el verdadero es 0), 6000 repeticiones"} />
      </div>
      <Plot x={[lo, hi]} y={[0, yMax]} equal={false} height={narrow ? 220 : 280} grid="major" ticks ariaLabel={en ? "Error histograms for the three estimators" : "Histogramas del error de los tres estimadores"}>
        <Segment from={[0, 0]} to={[0, yMax]} color="var(--ink-2)" width={1.5} />
        <Label at={[0, yMax * 0.95]} text={en ? "true value" : "verdad"} offset={[30, 0]} color="var(--ink-2)" size={12} />
        {(['double', 'clipped', 'single'] as const).map((k) => (
          <g key={k}>
            <Polygon points={curves[k]} fill={C[k]} fillOpacity={0.22} stroke={C[k]} width={1.75} />
            <Segment from={[sim.m[k], 0]} to={[sim.m[k], yMax * 0.85]} color={C[k]} width={1.5} dashed />
          </g>
        ))}
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: (en ? "single critic: $\\max_k \\hat Q_1(a_k)$" : "un crítico: $\\max_k \\hat Q_1(a_k)$"), color: C.single, kind: 'area' },
            { label: (en ? "Double Q: $\\hat Q_2$ at $\\arg\\max_k \\hat Q_1$" : "doble Q: $\\hat Q_2$ en $\\arg\\max_k \\hat Q_1$"), color: C.double, kind: 'area' },
            { label: (en ? "minimum of two: $\\max_k \\min_i \\hat Q_i(a_k)$" : "mínimo de dos: $\\max_k \\min_i \\hat Q_i(a_k)$"), color: C.clipped, kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
