import { Widget, Plot, Curve, Segment, PointMark, Slider, Toggle, Readout, Legend, Callout, RichText, useNarrow, usePlot, num, VIZ, type Vec2 } from '@/widgets/kit';
import { useState } from 'react';
import { VIB_DET, VIB_HY, VIB_LABELS, VIB_MODELS, VIB_NOISE } from './vibData';
import { PlotText, px } from './lib';

/*
  Interactivo 3 de m07-l19: el latente de un VIB según su peso de tasa.
  Pregunta: ¿qué hace el término de tasa γ KL(p(z|x) ‖ N(0, I)) con la representación, y qué se gana o se pierde?
  Siete VIB precalculados (vibData.ts) en MNIST con latente gaussiano de dos dimensiones, γ de 1e-4 a 1. Se dibujan
  las medias μ(x) de 300 dígitos de test como su propio numeral, con un círculo de radio σ(x) opcional, y el prior.
  A la derecha, la exactitud frente a ruido añadido a la entrada y el plano de información variacional
  (cota superior de I(X;Z) frente a cota inferior de I(Z;Y)) de los siete modelos.
*/

const SEL0 = 4;
const classColor = (c: number) => (c < 8 ? VIZ(c + 1) : c === 8 ? 'var(--ink-2)' : 'var(--ink)');
const GAMMA_TEX = (g: number) => (g >= 0.01 ? num(g, g >= 0.1 ? 1 : 2) : `10^{${Math.round(Math.log10(g))}}`);

function Glyphs({ mu, labels, s, showS }: { mu: [number, number][]; labels: number[]; s: number[] | null; showS: boolean }) {
  const { sx, sy, unit } = usePlot();
  return (
    <g>
      {showS &&
        s &&
        mu.map((p, i) => <circle key={`s${i}`} cx={px(sx(p[0]))} cy={px(sy(p[1]))} r={px(Math.max(0.5, s[i] * unit))} fill={classColor(labels[i])} fillOpacity={0.045} stroke={classColor(labels[i])} strokeOpacity={0.2} strokeWidth={0.75} />)}
      {mu.map((p, i) => (
        <text key={i} x={px(sx(p[0]))} y={px(sy(p[1]))} textAnchor="middle" dominantBaseline="central" style={{ fill: classColor(labels[i]), font: '700 11px var(--font-sans)' }}>
          {String(labels[i])}
        </text>
      ))}
    </g>
  );
}

function Circle({ r, dashed }: { r: number; dashed?: boolean }) {
  const { sx, sy, unit } = usePlot();
  return <circle cx={px(sx(0))} cy={px(sy(0))} r={px(r * unit)} fill="none" stroke="var(--ink-3)" strokeWidth={1.25} strokeDasharray={dashed ? '5 4' : undefined} />;
}

export default function VibLatent({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [sel, setSel] = useState(SEL0);
  const [det, setDet] = useState(false);
  const [showS, setShowS] = useState(true);
  const m = VIB_MODELS[sel];
  const mu = det ? VIB_DET.mu : m.mu;
  const absVals = mu.flatMap((p) => [Math.abs(p[0]), Math.abs(p[1])]).sort((a, b) => a - b);
  const q98 = absVals[Math.floor(0.98 * (absVals.length - 1))];
  const ext = Math.max(det ? 1 : 2.4, q98 * 1.15);
  const meanS = m.s.reduce((a, b) => a + b, 0) / m.s.length;
  const spread = Math.sqrt(mu.reduce((a, p) => a + p[0] * p[0] + p[1] * p[1], 0) / mu.length);
  const i03 = VIB_NOISE.indexOf(0.3);

  const note = det
    ? { tone: 'info' as const, text: en ? `The deterministic MLP with the same 2D bottleneck: without noise or prior, means spread at any scale (dispersion ${num(spread, 0)}). Accuracy ${num(100 * VIB_DET.acc, 1)}% and ${num(100 * VIB_DET.rob[i03], 1)}% with noise σ = 0.3.` : `El MLP determinista con el mismo cuello de 2 dimensiones: sin ruido ni prior, las medias se reparten a la escala que quiera (dispersión ${num(spread, 0)}). Exactitud ${num(100 * VIB_DET.acc, 1)} % y ${num(100 * VIB_DET.rob[i03], 1)} % con ruido σ = 0.3.` }
    : m.gamma <= 1e-3
      ? { tone: 'warn' as const, text: en ? `At $\\gamma = ${GAMMA_TEX(m.gamma)}$ rate costs almost nothing: the encoder separates means by tens of units and leaves $\\sigma(x)$ tiny. Rate ${num(m.R, 0)} bits: nearly deterministic, with little prior influence.` : `Con $\\gamma = ${GAMMA_TEX(m.gamma)}$ la tasa apenas cuesta: el codificador separa las medias decenas de unidades y deja $\\sigma(x)$ diminuta. Tasa de ${num(m.R, 0)} bits: casi determinista, y el prior no pinta nada.` }
      : m.gamma <= 0.03
        ? { tone: 'good' as const, text: en ? `At $\\gamma = ${GAMMA_TEX(m.gamma)}$ all ten groups are at prior scale, noise $\\sigma(x)$ is appreciable yet they do not mix: ${num(m.R, 1)} rate bits buy ${num(100 * m.acc, 1)}% accuracy.` : `Con $\\gamma = ${GAMMA_TEX(m.gamma)}$ los diez grupos están a la escala del prior, el ruido $\\sigma(x)$ es apreciable y aun así no se mezclan: ${num(m.R, 1)} bits de tasa compran ${num(100 * m.acc, 1)} % de exactitud.` }
        : m.gamma < 1
          ? { tone: 'info' as const, text: en ? `At $\\gamma = ${GAMMA_TEX(m.gamma)}$ rate drops to ${num(m.R, 1)} bits: the latent contracts toward the prior, noise circles overlap and accuracy falls to ${num(100 * m.acc, 1)}%.` : `Con $\\gamma = ${GAMMA_TEX(m.gamma)}$ la tasa baja a ${num(m.R, 1)} bits: el latente se contrae hacia el prior, los círculos de ruido se solapan y la exactitud cae a ${num(100 * m.acc, 1)} %.` }
          : { tone: 'warn' as const, text: en ? `At $\\gamma = 1$, i.e. $\\beta = 1$, each rate bit costs at least what it can contribute: $I(X;Z) - I(Z;Y) \\ge 0$ and the trivial solution is optimal. The model ignores input: $p(z \\mid x) \\approx \\mathcal{N}(0, I)$, rate ${num(m.R, 2)} bits and accuracy ${num(100 * m.acc, 0)}%; little information remains beyond 10% chance.` : `Con $\\gamma = 1$, es decir $\\beta = 1$, cada bit de tasa cuesta lo que aporta como mucho: $I(X;Z) - I(Z;Y) \\ge 0$ y la solución trivial ya es óptima. El modelo ignora la entrada: $p(z \\mid x) \\approx \\mathcal{N}(0, I)$, tasa ${num(m.R, 2)} bits y exactitud de ${num(100 * m.acc, 0)} %: la poca información que queda apenas mejora el 10 % del azar.` };

  const robPts = (rob: number[]): Vec2[] => rob.map((a, i) => [VIB_NOISE[i], a]);
  const planePts: Vec2[] = VIB_MODELS.map((v) => [Math.log10(Math.max(v.R, 0.03)), VIB_HY - v.CE]);

  const reset = () => {
    setSel(SEL0);
    setDet(false);
    setShowS(true);
  };

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Move γ and watch groups contract toward the prior as noise circles grow; compare with the deterministic model." : "Mueve γ y mira cómo se contraen los grupos hacia el prior mientras crecen los círculos de ruido; compara con el modelo determinista."}
      controls={
        <>
          <Slider label={en ? "Rate weight $\\gamma = 1/\\beta$" : "Peso de la tasa $\\gamma = 1/\\beta$"} value={sel} min={0} max={VIB_MODELS.length - 1} step={1} onChange={(v) => setSel(Math.round(v))} format={(i) => { const g = VIB_MODELS[Math.round(i)].gamma; return g >= 0.01 ? num(g, g >= 0.1 ? 1 : 2) : g.toExponential(0).replace('e-', 'e−'); }} color="var(--viz-5)" />
          <Toggle label={en ? "Show $\\sigma(x)$" : "Mostrar $\\sigma(x)$"} checked={showS} onChange={setShowS} />
          <Toggle label={en ? "View deterministic MLP" : "Ver el MLP determinista"} checked={det} onChange={setDet} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Rate $R = \\E\\,\\KL(p(z \\mid x)\\,\\|\\,r(z))$" : "Tasa $R = \\E\\,\\KL(p(z \\mid x)\\,\\|\\,r(z))$"} value={det ? '∞' : `${num(m.R, m.R < 10 ? 2 : 0)} bits`} emphasis color="var(--viz-5)" />
          <Readout label={en ? "$H(Y) - \\text{CE}$ (bound on $I(Z;Y)$)" : "$H(Y) - \\text{CE}$ (cota de $I(Z;Y)$)"} value={`${num(VIB_HY - (det ? VIB_DET.CE : m.CE), 2)} bits`} />
          <Readout label={en ? "Test accuracy" : "Exactitud en test"} value={`${num(100 * (det ? VIB_DET.acc : m.acc), 1)} %`} emphasis />
          <Readout label={en ? "Accuracy with noise σ = 0.3" : "Exactitud con ruido σ = 0.3"} value={`${num(100 * (det ? VIB_DET.rob[i03] : m.rob[i03]), 1)} %`} />
          <Readout label={en ? "Mean $\\sigma$ / dispersion of means" : "$\\sigma$ media / dispersión de las medias"} value={det ? '0' : num(meanS / spread, 2)} />
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.25fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
            <RichText text={det ? (en ? 'Deterministic MLP latent (300 test digits)' : 'Latente del MLP determinista (300 dígitos de test)') : (en ? `Means $\\mu(x)$ with $\\gamma = ${GAMMA_TEX(m.gamma)}$; circles: prior at 1 and 2 deviations` : `Medias $\\mu(x)$ con $\\gamma = ${GAMMA_TEX(m.gamma)}$; círculos: prior a 1 y 2 desviaciones`)} />
          </div>
          <Plot x={[-ext, ext]} y={[-ext, ext]} height={narrow ? 280 : 420} grid="major" ariaLabel={en ? "Two-dimensional VIB latent: means of 300 test digits" : "Latente bidimensional del VIB: medias de 300 dígitos de test"}>
            {!det && <Circle r={1} />}
            {!det && <Circle r={2} dashed />}
            <Glyphs mu={mu} labels={VIB_LABELS} s={det ? null : m.s} showS={showS && !det} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>{en ? 'Accuracy versus input noise' : 'Exactitud frente a ruido en la entrada'}</div>
          <Plot x={[0, 0.6]} y={[0, 1]} equal={false} height={narrow ? 190 : 200} grid="major" margin={{ left: 40, bottom: 36, top: 8, right: 10 }} xLabel={en ? "noise σ" : "σ del ruido"} yLabel={en ? "accuracy" : "exactitud"} ariaLabel={en ? "Accuracy of each model versus added input noise" : "Exactitud de cada modelo frente al ruido añadido a la entrada"}>
            {VIB_MODELS.map((v, i) => (i === sel && !det ? null : <Curve key={i} points={robPts(v.rob)} color="var(--viz-5)" width={1} opacity={0.25} />))}
            <Curve points={robPts(VIB_DET.rob)} color="var(--ink-2)" width={1.75} dashed />
            {!det && <Curve points={robPts(m.rob)} color="var(--viz-5)" width={2.5} />}
            {!det && robPts(m.rob).map((p, i) => <PointMark key={i} at={p} color="var(--viz-5)" r={3} />)}
          </Plot>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.5rem 0 0.2rem 0.25rem' }}>
            <RichText text={en ? "Variational information plane: $H(Y) - \\text{CE}$ versus rate $R$ (bits, log scale)" : "Plano de información variacional: $H(Y) - \\text{CE}$ frente a la tasa $R$ (bits, escala log)"} />
          </div>
          <Plot x={[-1.95, 3.05]} y={[-0.55, 3.75]} equal={false} height={narrow ? 190 : 200} grid={false} axes={false} ticks={false} margin={{ left: 4, bottom: 4, top: 6, right: 8 }} ariaLabel={en ? "Lower bound on I(Z;Y) versus rate on a logarithmic scale" : "Cota inferior de I(Z;Y) frente a la tasa, en escala logarítmica"}>
            {[-1, 0, 1, 2, 3].map((e) => (
              <g key={e}>
                <Segment from={[e, 0]} to={[e, 3.6]} color="var(--viz-grid)" width={1} />
                <PlotText at={[e, -0.3]} anchor={e === 3 ? 'end' : 'middle'} style={{ fontSize: 10.5 }}>
                  {e === -1 ? '0.1' : e === 0 ? '1' : e === 1 ? '10' : e === 2 ? '100' : '1000'}
                </PlotText>
              </g>
            ))}
            {[0, 1, 2, 3].map((v) => (
              <g key={`y${v}`}>
                <Segment from={[-1.6, v]} to={[3, v]} color="var(--viz-grid)" width={1} />
                <PlotText at={[-1.7, v]} anchor="end" style={{ fontSize: 10.5 }}>
                  {String(v)}
                </PlotText>
              </g>
            ))}
            <Segment from={[-1.6, VIB_HY]} to={[3, VIB_HY]} color="var(--ink-2)" width={1.25} dashed />
            <PlotText at={[-1.5, VIB_HY]} anchor="start" offset={[0, -9]} style={{ fontSize: 10.5 }}>
              H(Y)
            </PlotText>
            <Curve points={planePts} color="var(--viz-5)" width={1.5} opacity={0.5} />
            {planePts.map((p, i) => (
              <PointMark key={i} at={p} color="var(--viz-5)" r={i === sel && !det ? 6.5 : 3.5} hollow={!(i === sel && !det)} />
            ))}
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'selected VIB' : 'VIB elegido', color: 'var(--viz-5)', kind: 'line' },
            { label: en ? 'other VIBs' : 'otros VIB', color: 'var(--viz-5)', kind: 'dot' },
            { label: en ? 'deterministic MLP' : 'MLP determinista', color: 'var(--ink-2)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
