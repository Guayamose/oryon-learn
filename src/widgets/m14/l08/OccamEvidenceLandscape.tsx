import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useState } from 'react';
import { Widget, Plot, Slider, Readout, Callout, Legend, RichText, Draggable, FunctionGraph, Region, PointMark, Segment, Label, clamp, num, pct, r2, useNarrow, useWidth } from '@/widgets/kit';
import { gaussEvidence, logNormal } from './lib';
import { nodeFont } from './parts';

/*
  Interactivo 1 de m14-l08: la navaja de Occam como reparto de masa (la figura de MacKay con evidencias exactas).
  Pregunta: ¿qué modelo gana según los datos, y por qué el más flexible no gana siempre?
  Los datos son la media muestral ȳ de n observaciones N(μ, σ²) con σ = 3, así que ȳ | μ ~ N(μ, s²) con s = σ/√n.
  Tres modelos: el simple fija μ = 0, el intermedio tiene μ ~ N(0, 1.5²) y el complejo μ ~ N(0, τ²) con τ ajustable.
  Evidencia exacta de cada uno: ȳ | M ~ N(0, s² + τ²). Todo sale de esa fórmula: no hay datos elegidos a mano.
  Descomposición: ln p(ȳ | M) = techo − coste de ajuste − coste de Occam, con la moda posterior m y la desviación v^{1/2}:
  ajuste = (ȳ − m)²/2s², Occam = −ln(√v/τ) + m²/2τ².
*/

const SIGMA = 3;
const TAU_MID = 1.5;
const XR: [number, number] = [-12, 12];
const INIT = { ybar: 2.5, n: 9, logTau: Math.log10(6) };

const COL = ['var(--viz-1)', 'var(--viz-3)', 'var(--viz-2)'];
const COL_FIT = 'var(--viz-7)';
const COL_OCC = 'var(--viz-4)';

export default function OccamEvidenceLandscape({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [ybar, setYbar] = useState(INIT.ybar);
  const [n, setN] = useState(INIT.n);
  const [logTau, setLogTau] = useState(INIT.logTau);
  const narrow = useNarrow();
  const [ref, width] = useWidth<HTMLDivElement>(560);

  const s = SIGMA / Math.sqrt(n);
  const tau3 = 10 ** logTau;
  const taus = [0, TAU_MID, tau3];
  const names = ['Simple: μ = 0', `${en?'Intermediate':'Intermedio'}: τ = ${num(TAU_MID, 1)}`, `${en?'Complex':'Complejo'}: τ = ${num(tau3, tau3 < 10 ? 1 : 0)}`];
  const ev = taus.map((t) => gaussEvidence(ybar, s, t));
  const lz = Math.log(ev.reduce((a, e) => a + Math.exp(e.logEv), 0));
  const post = ev.map((e) => Math.exp(e.logEv - lz));
  const win = post.indexOf(Math.max(...post));
  const dens = taus.map((t) => (y: number) => Math.exp(logNormal(y, 0, s * s + t * t)));
  const ymax = dens[0](0) * 1.15;
  const cum = (k: number) => (y: number) => {
    const p = dens.map((f) => f(y));
    const z = p[0] + p[1] + p[2];
    return p.slice(0, k + 1).reduce((a, b) => a + b, 0) / z;
  };

  // barras de coste
  const W = Math.max(width, 260);
  const rowH = 30;
  const left = narrow ? 84 : 128;
  const right = 58;
  const maxCost = Math.max(1, ...ev.map((e) => e.fitCost + e.occamCost));
  const bw = Math.max(W - left - right, 80);
  const sc = (v: number) => (v / maxCost) * bw;
  const H = 18 + 3 * rowH + 4;

  return (
    <Widget locale={localeOverride}
      onReset={() => {
        setYbar(INIT.ybar);
        setN(INIT.n);
        setLogTau(INIT.logTau);
      }}
      hint={en ? "Drag the point at the base (or the slider) to change the observed sample mean. Each curve distributes a model’s probability over possible data: the lowest and widest is the most flexible." : "Arrastra el punto de la base (o el deslizador) para cambiar la media muestral observada. Cada curva es el reparto de probabilidad del modelo sobre los datos posibles: la más baja y ancha es la del más flexible."}
      controls={
        <>
          <Slider label={en ? "Observed value $\\bar y$" : "Dato observado $\\bar y$"} value={ybar} min={-12} max={12} step={0.05} onChange={setYbar} color="var(--ink-2)" />
          <Slider label={en ? "Observations, $n$ ($s = 3/\\sqrt{n}$)" : "Observaciones, $n$ ($s = 3/\\sqrt{n}$)"} value={n} min={1} max={100} step={1} onChange={setN} format={(v) => String(v)} />
          <Slider label={en ? "Complex model prior, $\\tau$" : "Prior del complejo, $\\tau$"} value={logTau} min={Math.log10(2)} max={Math.log10(80)} step={0.01} onChange={setLogTau} format={(v) => num(10 ** v, 1)} color={COL[2]} />
        </>
      }
      readouts={
        <>
          <Readout label="$P(\text{simple} \mid \bar y)$" value={pct(post[0], 1)} color={COL[0]} emphasis={win === 0} />
          <Readout label={en ? "$P(\\text{intermediate} \\mid \\bar y)$" : "$P(\\text{intermedio} \\mid \\bar y)$"} value={pct(post[1], 1)} color={COL[1]} emphasis={win === 1} />
          <Readout label={en ? "$P(\\text{complex} \\mid \\bar y)$" : "$P(\\text{complejo} \\mid \\bar y)$"} value={pct(post[2], 1)} color={COL[2]} emphasis={win === 2} />
          <Readout label={en ? "Noise of the mean, $s$" : "Ruido de la media, $s$"} value={num(s, 2)} />
          <Readout label={en ? "Bayes factor complex / intermediate" : "Factor de Bayes complejo / intermedio"} value={num(Math.exp(ev[2].logEv - ev[1].logEv), 3)} />
          <Callout tone="info">
            <RichText
              text={
                win === 0
                  ? (en ? 'Data near 0: the simple model wins because it concentrates its mass there. The flexible models spread theirs out and have less to assign here.' : 'Datos cerca de 0: el simple gana porque concentra su masa justo ahí. Los flexibles repartieron la suya y ahora tienen menos que apostar.')
                  : win === 1
                    ? (en ? 'Here the intermediate model wins: it assigns more observed density than the simple and complex models.' : 'En este punto gana el intermedio: asigna más densidad observada que el simple y el complejo.')
                    : (en ? 'Here the complex model wins. For fixed data, as its prior becomes more diffuse, its marginal density eventually tends to zero.' : 'En este punto gana el complejo. Para un dato fijo, si el prior se hace cada vez más difuso, su densidad marginal termina tendiendo a cero.')
              }
            />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
          <RichText text={en ? "Evidence $p(\\bar y \\mid M)$ of each model over possible data" : "Evidencia $p(\\bar y \\mid M)$ de cada modelo sobre los datos posibles"} />
        </div>
        <Plot x={XR} y={[0, ymax]} equal={false} height={narrow ? 190 : 230} grid={false} xLabel={en ? "sample mean ȳ" : "media muestral ȳ"} margin={{ left: 12, right: 12, top: 8, bottom: 34 }} xStep={4} ariaLabel={en ? "Evidence distribution of three models over data space" : "Distribución de evidencia de tres modelos sobre el espacio de datos"}>
          {[0, 1, 2].map((k) => (
            <g key={k}>
              <Region f={dens[k]} a={XR[0]} b={XR[1]} color={COL[k]} opacity={k === win ? 0.2 : 0.08} />
              <FunctionGraph f={dens[k]} color={COL[k]} width={k === win ? 3 : 1.75} />
            </g>
          ))}
          <Segment from={[ybar, 0]} to={[ybar, ymax]} color="var(--ink-2)" width={1.25} dashed />
          {[0, 1, 2].map((k) => (
            <PointMark key={k} at={[ybar, dens[k](ybar)]} color={COL[k]} r={4.5} />
          ))}
          <Draggable value={[ybar, 0]} color="var(--ink-2)" r={7} name={en ? "Observed value" : "Dato observado"} constrain={(p) => [clamp(p[0], XR[0], XR[1]), 0]} onChange={(p) => setYbar(Math.round(p[0] * 20) / 20)} />
          <Label at={[ybar, ymax]} text={en ? "observed ȳ" : "ȳ observado"} offset={[6, 12]} />
        </Plot>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.5rem 0 0.1rem 0.25rem' }}>
          <RichText text={en ? "Posterior probability of each model (uniform prior) as a function of the data" : "Probabilidad posterior de cada modelo (prior uniforme) según el dato"} />
        </div>
        <Plot x={XR} y={[0, 1]} equal={false} height={narrow ? 100 : 120} grid={false} ticks={false} margin={{ left: 12, right: 12, top: 6, bottom: 6 }} ariaLabel={en ? "Posterior model probabilities as a function of the data" : "Probabilidades posteriores de modelo en función del dato"}>
          <Region f={cum(0)} a={XR[0]} b={XR[1]} color={COL[0]} opacity={0.35} />
          <Region f={cum(1)} g={cum(0)} a={XR[0]} b={XR[1]} color={COL[1]} opacity={0.35} />
          <Region f={() => 1} g={cum(1)} a={XR[0]} b={XR[1]} color={COL[2]} opacity={0.35} />
          <Segment from={[ybar, 0]} to={[ybar, 1]} color="var(--ink)" width={1.5} />
        </Plot>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.5rem 0 0.1rem 0.25rem' }}>
          <RichText text={en ? "Cost of each model: $-\\ln p(\\bar y \\mid M)$ minus a constant = fit + Occam" : "Lo que cuesta cada modelo: $-\\ln p(\\bar y \\mid M)$ menos una constante = ajuste + Occam"} />
        </div>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label={en ? "Fit cost and Occam cost of each model" : "Coste de ajuste y coste de Occam de cada modelo"}>
          {ev.map((e, k) => {
            const y0 = 12 + k * rowH;
            const fw = sc(e.fitCost);
            const ow = sc(e.occamCost);
            return (
              <g key={k}>
                <rect x={8} y={r2(y0 + 4)} width={9} height={9} rx={2} fill={COL[k]} />
                <text x={22} y={r2(y0 + 13)} fontSize={11} style={{ ...nodeFont, fill: k === win ? 'var(--ink)' : 'var(--ink-2)' }}>
                  {narrow ? (en ? ['Simple', 'Interm.', 'Complex'] : ['Simple', 'Interm.', 'Complejo'])[k] : names[k]}
                </text>
                <rect x={left} y={y0} width={r2(Math.max(fw, 0.5))} height={18} fill={COL_FIT} opacity={0.85} />
                <rect x={r2(left + fw)} y={y0} width={r2(Math.max(ow, 0.5))} height={18} fill={COL_OCC} opacity={0.9} />
                <text x={r2(left + fw + ow + 6)} y={r2(y0 + 13)} fontSize={11} style={{ ...nodeFont, fill: 'var(--ink)', fontWeight: 500 }}>
                  {num(e.fitCost + e.occamCost, 2)}
                </text>
              </g>
            );
          })}
        </svg>
        <Legend
          items={[
            { label: en ? `fit cost $(\\bar y - m)^2/2s^2$` : `coste de ajuste $(\\bar y - m)^2/2s^2$`, color: COL_FIT, kind: 'area' },
            { label: (en ? "Occam cost $-\\ln(\\sigma_{\\text{post}}/\\tau) + m^2/2\\tau^2$" : "coste de Occam $-\\ln(\\sigma_{\\text{post}}/\\tau) + m^2/2\\tau^2$"), color: COL_OCC, kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
