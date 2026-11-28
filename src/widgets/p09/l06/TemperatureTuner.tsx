import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Segment, Label, FunctionGraph, Slider, Readout, Legend, Callout, RichText, useNarrow } from '@/widgets/kit';
import { adamStep, fx, logJacobian, squashedLogPdf, type AdamState } from './lib';

/*
  Interactivo de p09-l06: ajuste automático de la temperatura.
  Pregunta: si se fija una entropía objetivo en lugar de α, ¿qué hace α durante el entrenamiento y de qué depende su valor final?
  Modelo explícito de un solo estado: crítico fijo Q(a) = −k (a − 0.5)² sobre a ∈ (−1, 1) y política gaussiana aplastada
  A = tanh(U), U ~ N(m, s²). Cada iteración da un paso de Adam sobre (m, log s) para maximizar E[Q(A)] + α H(A)
  (esperanzas por cuadratura, gradiente por diferencias centrales) y un paso de Adam sobre β = log α con
  ∂L/∂β = H(A) − H̄, la pérdida en escala logarítmica de la lección.
  Lo que se descubre: H converge a H̄ sea cual sea la escala k de la recompensa, α final es proporcional a k,
  y un objetivo por encima del máximo alcanzable (≈ 0.684 nats en 1D) hace que α crezca sin límite.
*/

const N = 1500;
const A_STAR = 0.5;
const H_MAX = 0.6836; // sup de H(tanh U) sobre gaussianas, alcanzado en m = 0, s ≈ 0.874 (verificado en Python)
const NODES = 97;
const Z = Array.from({ length: NODES }, (_, i) => -7 + (14 * i) / (NODES - 1));
const W = (() => {
  const w = Z.map((z, i) => Math.exp(-0.5 * z * z) * (i === 0 || i === NODES - 1 ? 0.5 : 1));
  const s = w.reduce((a, b) => a + b, 0);
  return w.map((x) => x / s);
})();

/** E[Q(A)] y H(A) para A = tanh(U), U ~ N(m, s²), por cuadratura. */
function stats(m: number, s: number, k: number) {
  let eq = 0;
  let ej = 0;
  for (let i = 0; i < NODES; i++) {
    const u = m + s * Z[i];
    const a = Math.tanh(u);
    eq += W[i] * -k * (a - A_STAR) ** 2;
    ej += W[i] * logJacobian(u);
  }
  return { eq, h: 0.5 * Math.log(2 * Math.PI * Math.E * s * s) + ej };
}

interface Frame {
  m: number;
  s: number;
  alpha: number;
  h: number;
  eq: number;
}

function simulate(target: number, k: number, lrAlpha: number): Frame[] {
  let p = [-0.6, Math.log(0.25)];
  let beta = 0;
  const stP: AdamState = { m: [0, 0], v: [0, 0], t: 0 };
  const stB: AdamState = { m: [0], v: [0], t: 0 };
  const frames: Frame[] = [];
  const e = 1e-4;
  const J = (q: number[], alpha: number) => {
    const st = stats(q[0], Math.exp(q[1]), k);
    return st.eq + alpha * st.h;
  };
  for (let t = 0; t <= N; t++) {
    const alpha = Math.exp(beta);
    const st = stats(p[0], Math.exp(p[1]), k);
    frames.push({ m: p[0], s: Math.exp(p[1]), alpha, h: st.h, eq: st.eq });
    if (t === N) break;
    const g = [0, 1].map((j) => {
      const plus = p.slice();
      const minus = p.slice();
      plus[j] += e;
      minus[j] -= e;
      return -(J(plus, alpha) - J(minus, alpha)) / (2 * e); // se minimiza −J
    });
    p = adamStep(p, g, stP, 0.05);
    p[1] = Math.max(-5, Math.min(2, p[1]));
    beta = adamStep([beta], [st.h - target], stB, lrAlpha)[0];
  }
  return frames;
}

export default function TemperatureTuner({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [target, setTarget] = useState(-1);
  const [logK, setLogK] = useState(0);
  const [logLr, setLogLr] = useState(-2);
  const [T, setT] = useState(N);
  const narrow = useNarrow();
  const k = 10 ** logK;
  const lr = 10 ** logLr;
  const frames = useMemo(() => simulate(target, k, lr), [target, k, lr]);
  const f = frames[T];
  const last = frames[N];

  const hPts = frames.map((fr, i) => [i, Math.max(-6, Math.min(1.2, fr.h))] as [number, number]);
  const aPts = frames.map((fr, i) => [i, Math.log10(fr.alpha)] as [number, number]);
  let aMin = Infinity;
  let aMax = -Infinity;
  for (const [, y] of aPts) {
    aMin = Math.min(aMin, y);
    aMax = Math.max(aMax, y);
  }
  const pad = Math.max(0.25, 0.08 * (aMax - aMin));
  const aLo = Math.floor((aMin - pad) * 2) / 2;
  const aHi = Math.ceil((aMax + pad) * 2) / 2;
  const dens = (a: number) => (Math.abs(a) >= 0.9999 ? 0 : Math.exp(squashedLogPdf(Math.atanh(a), f.m, f.s)));
  let peak = 0;
  for (let i = 1; i < 400; i++) peak = Math.max(peak, dens(-1 + i / 200));
  const yTop = Math.min(8, Math.max(1, peak * 1.12));
  const infeasible = target > H_MAX;
  const tail = frames.slice(N - 200).map((fr) => fr.h);
  const osc = Math.max(...tail) - Math.min(...tail);

  const reset = () => {
    setTarget(-1);
    setLogK(0);
    setLogLr(-2);
    setT(N);
  };
  const title = (t: string) => (
    <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.45rem 0 0.1rem 0.25rem' }}>
      <RichText text={t} />
    </div>
  );

  return (
    <Widget
      onReset={reset}
      hint={en ? "Set k to multiply rewards by 100. Check whether final entropy or α changes, then try an entropy target of 0.65 and 0.7 nats." : "Multiplica la recompensa por 100 con k: ¿cambia la entropía final? ¿Y α? Después pide una entropía objetivo de 0.65 y de 0.7 nats."}
      controls={
        <>
          <Slider label={en ? "Target entropy $\\bar{\\mathcal H}$ (nats)" : "Entropía objetivo $\\bar{\\mathcal H}$ (nats)"} value={target} min={-4} max={0.8} step={0.05} onChange={setTarget} format={(v) => fx(v, 2)} color="var(--viz-8)" />
          <Slider label={en ? "Reward scale $k$" : "Escala de la recompensa $k$"} value={logK} min={-0.5} max={2} step={0.05} onChange={setLogK} format={(v) => fx(10 ** v, v < 0 ? 2 : 1)} />
          <Slider label={en ? "Adam learning rate for $\\log\\alpha$" : "Tasa de Adam para $\\log\\alpha$"} value={logLr} min={-3} max={-0.7} step={0.05} onChange={setLogLr} format={(v) => (10 ** v).toPrecision(2)} />
          <Slider label={en ? "Selected iteration $t$" : "Iteración mostrada $t$"} value={T} min={0} max={N} step={1} onChange={setT} format={(v) => String(v)} color="var(--viz-2)" />
        </>
      }
      readouts={
        <>
          <Readout label="$\alpha_t$" value={f.alpha < 1e-3 || f.alpha > 1e4 ? f.alpha.toExponential(2).replace('-', '−') : fx(f.alpha, 4)} color="var(--viz-1)" emphasis />
          <Readout label="$\mathcal H(\pi_t)$ (nats)" value={fx(f.h, 3)} color="var(--viz-3)" />
          <Readout label="$\E_{\pi_t}[Q]$" value={fx(f.eq, 4)} />
          <Readout label={en ? "Median $\\tanh m$ and latent standard deviation $s$" : "Mediana $\\tanh m$ y desviación latente $s$"} value={`${fx(Math.tanh(f.m), 3)} ${en ? 'and' : 'y'} ${fx(f.s, 3)}`} />
          <Readout label="$\alpha$ final $/\,k$" value={last.alpha / k > 1e4 ? '→ ∞' : fx(last.alpha / k, 4)} />
          {infeasible && (
            <Callout tone="warn">
              <RichText text={`${en ? 'The maximum for a one-dimensional squashed Gaussian is' : 'Ninguna gaussiana aplastada en 1D supera'} $\\approx ${fx(H_MAX, 3)}$ nats (${en ? 'the absolute maximum on' : 'el máximo absoluto en'} $(-1, 1)$ ${en ? 'is' : 'es'} $\\log 2 \\approx 0.693$, ${en ? 'reached by the uniform distribution' : 'la uniforme'}). ${en ? 'The constraint is infeasible and' : 'La restricción es infactible y'} $\\log\\alpha$ ${en ? 'keeps growing' : 'crece sin parar'}.`} />
            </Callout>
          )}
          {!infeasible && osc > 0.15 && (
            <Callout tone="info">
              <RichText text={(en ? `Entropy still varies by ${fx(osc, 2)} nats over the last 200 iterations. The temperature changes faster than the policy can track.` : `En las últimas 200 iteraciones la entropía aún oscila ${fx(osc, 2)} nats: la temperatura se mueve más deprisa de lo que la política puede seguirla.`)} />
            </Callout>
          )}
        </>
      }
    >
      {title((en ? "Policy entropy by iteration" : "Entropía de la política frente a la iteración"))}
      <Plot x={[0, N]} y={[-4.5, 1.2]} equal={false} height={narrow ? 120 : 135} grid="major" xStep={300} yStep={1} ticks ariaLabel={en ? "Policy entropy during tuning" : "Entropía de la política durante el ajuste"}>
        <Segment from={[0, H_MAX]} to={[N, H_MAX]} color="var(--ink-3)" width={1} dashed />
        <Segment from={[0, target]} to={[N, target]} color="var(--viz-8)" width={1.75} dashed />
        <Curve points={hPts} color="var(--viz-3)" width={2.25} />
        <Segment from={[T, -4.5]} to={[T, 1.2]} color="var(--viz-2)" width={1.25} />
        <Label at={[N, H_MAX]} text={en ? "attainable maximum" : "máximo alcanzable"} offset={[-118, -9]} color="var(--ink-3)" size={11} />
      </Plot>
      {title((en ? "Temperature $\\log_{10}\\alpha$ by iteration" : "Temperatura $\\log_{10}\\alpha$ frente a la iteración"))}
      <Plot x={[0, N]} y={[aLo, aHi]} equal={false} height={narrow ? 110 : 125} grid="major" xStep={300} ticks ariaLabel={en ? "Log temperature during tuning" : "Logaritmo de la temperatura durante el ajuste"}>
        <Curve points={aPts} color="var(--viz-1)" width={2.25} />
        <Segment from={[T, aLo]} to={[T, aHi]} color="var(--viz-2)" width={1.25} />
      </Plot>
      {title((en ? `Policy at iteration ${T} and the optimal action for $Q$ at $a = ${A_STAR}$` : `Política en la iteración ${T} y acción óptima de $Q$ en $a = ${A_STAR}$`))}
      <Plot x={[-1.05, 1.05]} y={[0, yTop]} equal={false} height={narrow ? 115 : 130} grid="major" xStep={0.5} ticks ariaLabel={en ? "Action density at the selected iteration" : "Densidad de la acción en la iteración elegida"}>
        <Segment from={[A_STAR, 0]} to={[A_STAR, yTop]} color="var(--ink-2)" width={1.5} dashed />
        <FunctionGraph f={(a) => Math.min(yTop, dens(a))} domain={[-0.9999, 0.9999]} color="var(--viz-3)" width={2.5} samples={500} />
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: (en ? "entropy $\\mathcal H(\\pi_t)$ and density $\\pi_t$" : "entropía $\\mathcal H(\\pi_t)$ y densidad $\\pi_t$"), color: 'var(--viz-3)', kind: 'line' },
            { label: (en ? "target $\\bar{\\mathcal H}$" : "objetivo $\\bar{\\mathcal H}$"), color: 'var(--viz-8)', kind: 'dash' },
            { label: '$\\log_{10}\\alpha_t$', color: 'var(--viz-1)', kind: 'line' },
            { label: (en ? "selected iteration" : "iteración mostrada"), color: 'var(--viz-2)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
