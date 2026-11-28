import { useMemo, useState } from 'react';
import { Widget, Plot, Segment, PointMark, Slider, Readout, Legend, Callout, RichText, useNarrow, num } from '@/widgets/kit';
import { MU, S, sigmoid, logit, normalGrid, PlotText, RectXY, C_GAP, C_RES, C_UNC } from './lib';

/*
  Interactivo 3 de m11-l21: fiabilidad, resolución e incertidumbre.
  Modelo explícito (el de la lección): Z ~ N(−0.5, 1.5²), Y | Z ~ Bern(σ(Z)). Un modelo ve una variable ruidosa
  W = Z + ε, ε ~ N(0, τ²), y su predicción calibrada es p̂(W) = E[σ(Z) | W] (Z | W es normal y la esperanza se calcula
  por cuadratura). Sobre ella se aplica una distorsión monótona p̂' = σ(γ logit p̂ + δ). Como es monótona,
  E[Y | p̂'] = p̂, y la descomposición de Murphy en población es exacta:
    fiabilidad = E[(p̂' − p̂)²], resolución = Var(p̂), incertidumbre = π(1 − π), Brier = fiab. − resol. + incert.
  τ controla la información (resolución); γ y δ, la calibración (fiabilidad). El AUC solo depende de τ.
*/

const WN = 241;
const ZN = 61;

interface Base {
  w: Float64Array; // pesos de W
  ph: Float64Array; // p̂(W) calibrada
  pi: number;
}

function baseModel(tau: number): Base {
  const sw = Math.sqrt(S * S + tau * tau);
  const { xs, ws } = normalGrid(MU, sw, WN);
  const ph = new Float64Array(WN);
  const k = (S * S) / (S * S + tau * tau);
  const sd = Math.sqrt((S * S * tau * tau) / (S * S + tau * tau));
  const inner = normalGrid(0, 1, ZN);
  for (let i = 0; i < WN; i++) {
    const m = MU + k * (xs[i] - MU);
    let e = 0;
    if (sd < 1e-9) e = sigmoid(m);
    else for (let j = 0; j < ZN; j++) e += inner.ws[j] * sigmoid(m + sd * inner.xs[j]);
    ph[i] = e;
  }
  let pi = 0;
  for (let i = 0; i < WN; i++) pi += ws[i] * ph[i];
  return { w: ws, ph, pi };
}

function decompose(b: Base, gamma: number, delta: number, constant = false) {
  let rel = 0;
  let res = 0;
  let ll = 0;
  let aucNum = 0;
  let cumNeg = 0;
  let pPos = 0;
  for (let i = 0; i < WN; i++) {
    const base = constant ? b.pi : b.ph[i];
    const q = constant ? b.pi : sigmoid(gamma * logit(base) + delta);
    rel += b.w[i] * (q - base) ** 2;
    res += b.w[i] * (base - b.pi) ** 2;
    ll -= b.w[i] * (base * Math.log(q) + (1 - base) * Math.log(1 - q));
    // AUC: P(score de un positivo > score de un negativo) sobre la rejilla ordenada de W
    const fpos = b.w[i] * b.ph[i];
    const fneg = b.w[i] * (1 - b.ph[i]);
    aucNum += fpos * (constant ? 0 : cumNeg) + 0.5 * fpos * fneg * (constant ? 0 : 1);
    cumNeg += fneg;
    pPos += fpos;
  }
  const unc = b.pi * (1 - b.pi);
  const auc = constant ? 0.5 : aucNum / (pPos * (1 - pPos));
  return { rel, res, unc, brier: rel - res + unc, ll, auc };
}

const PRESETS = [
  { name: 'Prevalencia constante', tau: Infinity, gamma: 1, delta: 0, constant: true },
  { name: 'Calibrado, poco informativo (τ = 3)', tau: 3, gamma: 1, delta: 0 },
  { name: 'Calibrado, informativo (τ = 0.5)', tau: 0.5, gamma: 1, delta: 0 },
  { name: 'Discriminante y sobreconfiado (τ = 0.5, γ = 2.5)', tau: 0.5, gamma: 2.5, delta: 0 },
];

export default function BrierDecomposition({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const narrow = useNarrow();
  const [tau, setTau] = useState(0.5);
  const [gamma, setGamma] = useState(1.8);
  const [delta, setDelta] = useState(0.5);

  const rows = useMemo(
    () =>
      PRESETS.map((pr, index) => {
        const b = baseModel(pr.constant ? 1 : pr.tau);
        return { name: english ? ['Constant prevalence', 'Calibrated, low information (τ = 3)', 'Calibrated, informative (τ = 0.5)', 'Discriminative and overconfident (τ = 0.5, γ = 2.5)'][index] : pr.name, ...decompose(b, pr.gamma, pr.delta, pr.constant) };
      }),
    [english],
  );
  const mine = useMemo(() => decompose(baseModel(tau), gamma, delta), [tau, gamma, delta]);
  const all = [...rows, { name: english ? 'Your model' : 'Tu modelo', ...mine }];

  const XMAX = 0.3;
  const rowH = 1;
  const tick = { fontWeight: 400, fontSize: 10.5, fill: 'var(--viz-text)' } as const;
  const nameStyle = { fontWeight: 600, fontSize: narrow ? 10.5 : 11.5, fill: 'var(--ink-2)' } as const;
  const Y0 = all.length * rowH;

  return (
    <Widget
      onReset={() => {
        setTau(0.5);
        setGamma(1.8);
        setDelta(0.5);
      }}
      hint={english ? "The first four rows are fixed models; you control the last one. Move $\\tau$ (information), then $\\gamma$ and $\\delta$ (calibration), and observe which term changes each time." : "Las cuatro primeras filas son modelos fijos; la última la controlas tú. Mueve $\\tau$ (información) y luego $\\gamma$ y $\\delta$ (calibración) y mira qué término cambia en cada caso."}
      controls={
        <>
          <Slider label={english ? "Feature noise $\\tau$" : "Ruido de la variable $\\tau$"} value={tau} min={0} max={4} step={0.05} onChange={setTau} format={(v) => num(v, 2)} />
          <Slider label={english ? "Log-odds slope $\\gamma$" : "Pendiente $\\gamma$ en log-odds"} value={gamma} min={0.1} max={4} step={0.05} onChange={setGamma} format={(v) => num(v, 2)} />
          <Slider label={english ? "Shift $\\delta$" : "Desplazamiento $\\delta$"} value={delta} min={-2} max={2} step={0.05} onChange={setDelta} format={(v) => num(v, 2)} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? "Reliability (increases Brier)" : "Fiabilidad (sube el Brier)"} value={num(mine.rel, 4)} color={C_GAP} emphasis />
          <Readout label={english ? "Resolution (decreases Brier)" : "Resolución (lo baja)"} value={num(mine.res, 4)} color={C_RES} emphasis />
          <Readout label={english ? "Uncertainty $\\pi(1 - \\pi)$" : "Incertidumbre $\\pi(1 - \\pi)$"} value={num(mine.unc, 4)} />
          <Readout label={english ? "Brier = reliability − resolution + uncertainty" : "Brier = fiab. − resol. + incert."} value={num(mine.brier, 4)} />
          <Readout label={english ? "Expected log-loss" : "Log-loss esperada"} value={num(mine.ll, 4)} />
          <Readout label="AUC" value={num(mine.auc, 4)} />
          <Callout tone="info">
            <RichText text={english ? "$\\gamma$ and $\\delta$ are monotonic transformations: they do not change the order, so resolution and AUC do not change. Only $\\tau$, which changes what the model knows, changes them." : "$\\gamma$ y $\\delta$ son transformaciones monótonas: no cambian el orden, así que la resolución y el AUC no se mueven. Solo $\\tau$, que cambia lo que el modelo sabe, los mueve."} />
          </Callout>
        </>
      }
    >
      <Plot x={[-0.012, XMAX + 0.005]} y={[-0.55, Y0 + 0.05]} equal={false} height={narrow ? 330 : 360} grid={false} axes={false} ticks={false} margin={{ left: 6, right: 8, top: 4, bottom: 4 }} ariaLabel={english ? "Murphy decomposition of Brier score for five models" : "Descomposición de Murphy del Brier para cinco modelos"}>
        {[0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3].map((v) => (
          <g key={v}>
            <Segment from={[v, 0]} to={[v, Y0]} color="var(--viz-grid)" width={1} />
            <PlotText at={[v, -0.3]} style={tick}>
              {num(v, 2)}
            </PlotText>
          </g>
        ))}
        {all.map((r, k) => {
          const yTop = Y0 - k * rowH;
          const yc = yTop - 0.62;
          const h = 0.17;
          const base = r.unc - r.res;
          return (
            <g key={r.name}>
              <PlotText at={[0, yTop - 0.2]} anchor="start" style={{ ...nameStyle, fill: k === all.length - 1 ? 'var(--ink)' : 'var(--ink-2)' }}>
                {r.name}
              </PlotText>
              <RectXY x0={0} x1={r.unc} y0={yc - h} y1={yc + h} fill={C_UNC} opacity={0.35} />
              {r.res > 1e-6 && <RectXY x0={base} x1={r.unc} y0={yc - h} y1={yc + h} fill={C_RES} opacity={0.45} stroke={C_RES} strokeWidth={1} dash="3 2" />}
              {r.rel > 1e-6 && <RectXY x0={base} x1={base + r.rel} y0={yc - h * 0.55} y1={yc + h * 0.55} fill={C_GAP} opacity={0.8} />}
              <Segment from={[r.brier, yc - h * 1.5]} to={[r.brier, yc + h * 1.5]} color="var(--ink)" width={2.5} />
              <PlotText at={[Math.max(r.unc, base + r.rel) + 0.004, yc]} anchor="start" style={tick}>
                {num(r.brier, 3)}
              </PlotText>
            </g>
          );
        })}
      </Plot>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: english ? 'uncertainty $\\pi(1 - \\pi)$' : 'incertidumbre $\\pi(1 - \\pi)$', color: C_UNC, kind: 'area' },
            { label: english ? 'resolution (subtracted)' : 'resolución (se resta)', color: C_RES, kind: 'area' },
            { label: english ? 'reliability (added)' : 'fiabilidad (se suma)', color: C_GAP, kind: 'area' },
            { label: english ? 'resulting Brier' : 'Brier resultante', color: 'var(--ink)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
