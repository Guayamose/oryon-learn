import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Readout, Callout, RichText, Plot, Arrow, InfiniteLine, Legend, usePlot, num, pct, r2, useNarrow } from '@/widgets/kit';
import { fitSandbox, groupAcc, envAcc, sampleEnvs, invariantScale, Phi, type Pt, type W2 } from './lib';

/*
  Interactivo 1 de m13-l20: la trampa de la correlación espuria.
  Modelo explícito (lib.ts): y = ±1, a = y con probabilidad p_e, x_c = y + ε₁ (σ_c = 1), x_s = a + 0.4 ε₂.
  Entornos de entrenamiento con p₁ = ρ + Δ y p₂ = ρ − Δ; entorno de test con p = 1 − ρ (la correlación se invierte).
  ERM, group DRO e IRMv1 se entrenan por descenso por gradiente sobre la distribución exacta (cuadratura gaussiana);
  las exactitudes por grupo son exactas, Φ(μ/s). Los puntos dibujados son una muestra solo para ver los datos.
*/

const C_POS = 'var(--viz-1)';
const C_NEG = 'var(--viz-2)';
const MODELS = [
  { key: 'erm', name: 'ERM', color: 'var(--viz-8)' },
  { key: 'dro', name: 'Group DRO', color: 'var(--viz-3)' },
  { key: 'irm', name: 'IRMv1', color: 'var(--viz-7)' },
] as const;
const BAYES_INV = Phi(1); // exactitud del mejor clasificador que solo usa x_c

function Points({ pts }: { pts: Pt[] }) {
  const { sx, sy } = usePlot();
  return (
    <g>
      {pts.map((p, i) => (
        <circle key={i} cx={r2(sx(p.xc))} cy={r2(sy(p.xs))} r={2.3} fill={p.y > 0 ? C_POS : C_NEG} opacity={0.42} />
      ))}
    </g>
  );
}

function Bars({ rows, en }: { rows: { name: string; color: string; worst: number; test: number; train: number }[]; en: boolean }) {
  const pctW = (v: number) => `${(100 * Math.max(0, Math.min(1, v))).toFixed(2)}%`;
  return (
    <div style={{ display: 'grid', gap: '0.7rem', fontSize: '0.82rem', minWidth: 0 }}>
      {rows.map((r) => (
        <div key={r.name} style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--ink)', fontWeight: 600 }}>
            <span style={{ color: r.color }}>{r.name}</span>
          </div>
          {[
            { label: en ? 'worst group' : 'peor grupo', v: r.worst, op: 1 },
            { label: en ? 'test environment' : 'entorno de test', v: r.test, op: 0.55 },
            { label: en ? 'training' : 'entrenamiento', v: r.train, op: 0.25 },
          ].map((b) => (
            <div key={b.label} style={{ display: 'grid', gridTemplateColumns: '6.6rem minmax(0, 1fr) 3.4rem', alignItems: 'center', gap: 6, marginTop: 3 }}>
              <span style={{ color: 'var(--ink-2)' }}>{b.label}</span>
              <div style={{ position: 'relative', height: 12, background: 'var(--viz-grid)', borderRadius: 3, minWidth: 0 }}>
                <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: pctW(b.v), background: r.color, opacity: b.op, borderRadius: 3 }} />
                <div style={{ position: 'absolute', left: pctW(BAYES_INV), top: -2, bottom: -2, width: 0, borderLeft: '1.5px dashed var(--ink-2)' }} />
                <div style={{ position: 'absolute', left: '50%', top: -2, bottom: -2, width: 0, borderLeft: '1px dotted var(--ink-3)' }} />
              </div>
              <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: 'var(--ink)' }}>{pct(b.v, 1)}</span>
            </div>
          ))}
        </div>
      ))}
      <div style={{ color: 'var(--ink-3)', fontSize: '0.76rem' }}>
        <RichText text={en ? `Dashed line: ${pct(BAYES_INV, 1)}, the best classifier using only $x_c$ (equal across groups and environments). Dotted: chance.` : `Línea discontinua: ${pct(BAYES_INV, 1)}, el mejor clasificador que solo usa $x_c$ (igual en todos los grupos y entornos). Punteada: azar.`} />
      </div>
    </div>
  );
}

export default function SpuriousSandbox({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [rho, setRho] = useState(0.9);
  const [gap, setGap] = useState(0.08);
  const [logLam, setLogLam] = useState(4);
  const [showTest, setShowTest] = useState(false);

  const p1 = Math.min(0.99, rho + gap);
  const p2 = Math.max(0.01, rho - gap);
  const pTest = 1 - rho;
  const fit = useMemo(() => fitSandbox(p1, p2, 10 ** logLam), [p1, p2, logLam]);
  const pts = useMemo(() => (showTest ? sampleEnvs([pTest], 260, 11) : sampleEnvs([p1, p2], 130, 5)), [showTest, p1, p2, pTest]);
  const wInv = invariantScale();

  const rows = MODELS.map((m) => {
    const w = fit[m.key] as W2;
    const [ga, gb] = groupAcc(w);
    return { name: m.name, color: m.color, worst: Math.min(ga, gb), test: envAcc(w, pTest), train: 0.5 * (envAcc(w, p1) + envAcc(w, p2)), w };
  });
  const ratio = (w: W2) => w[1] / w[0];
  const L = 1.9;
  const dir = (w: W2): W2 => {
    const n = Math.hypot(w[0], w[1]) || 1;
    return [(L * w[0]) / n, (L * w[1]) / n];
  };

  let status: { tone: 'info' | 'warn' | 'good'; text: string };
  if (gap < 0.005) status = { tone: 'warn', text: 'Con $\\Delta = 0$ los dos entornos son idénticos: la penalización de IRMv1 se anula en el óptimo de ERM, así que IRMv1 no puede distinguir el rasgo espurio y devuelve la solución de ERM.' };
  else if (rho < 0.55) status = { tone: 'info', text: 'Con $\\rho \\approx 0.5$ el rasgo espurio no está correlacionado con la etiqueta: los tres métodos coinciden con el clasificador invariante.' };
  else if (Math.abs(ratio(fit.irm)) > 0.15) status = { tone: 'warn', text: `ERM pone un peso ${num(ratio(fit.erm), 2)} veces el causal sobre $x_s$. IRMv1 se queda a medio camino (${num(ratio(fit.irm), 2)}): con entornos tan parecidos o con $\\lambda$ pequeño, la penalización es casi plana cerca de la invariancia.` };
  else status = { tone: 'good', text: `ERM pone un peso ${num(ratio(fit.erm), 2)} veces el causal sobre $x_s$ y en el peor grupo acierta un ${pct(rows[0].worst, 1)}. Group DRO e IRMv1 casi anulan ese peso y se acercan al ${pct(BAYES_INV, 1)} del clasificador invariante.` };
  if (en) {
    if (gap < 0.005) status = { tone: 'warn', text: 'With $\\Delta = 0$ both environments are identical: the IRMv1 penalty vanishes at the ERM optimum, so IRMv1 cannot distinguish the spurious feature and returns ERM.' };
    else if (rho < 0.55) status = { tone: 'info', text: 'With $\\rho \\approx 0.5$ the spurious feature is uncorrelated with the label, so all three methods match the invariant classifier.' };
    else if (Math.abs(ratio(fit.irm)) > 0.15) status = { tone: 'warn', text: `ERM assigns $x_s$ ${num(ratio(fit.erm), 2)} times the causal weight. IRMv1 remains in between (${num(ratio(fit.irm), 2)}): with similar environments or small $\\lambda$, the penalty is nearly flat near invariance.` };
    else status = { tone: 'good', text: `ERM assigns $x_s$ ${num(ratio(fit.erm), 2)} times the causal weight and achieves ${pct(rows[0].worst, 1)} worst-group accuracy. Group DRO and IRMv1 nearly eliminate that weight and approach the invariant classifier's ${pct(BAYES_INV, 1)}.` };
  }

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setRho(0.9);
        setGap(0.08);
        setLogLam(4);
        setShowTest(false);
      }}
      hint={en ? "Increase $\\rho$ and watch the ERM arrow turn toward the spurious feature. Then reduce $\\Delta$ to 0 and observe IRMv1." : "Sube $\\rho$ y mira cómo gira la flecha de ERM hacia el rasgo espurio. Después reduce $\\Delta$ a 0 y observa qué le pasa a IRMv1."}
      controls={
        <>
          <Slider label={en ? "Training spurious correlation $\\rho = P(a = y)$" : "Correlación espuria en entrenamiento $\\rho = P(a = y)$"} value={rho} min={0.5} max={0.95} step={0.01} onChange={setRho} format={(v) => num(v, 2)} />
          <Slider label={en ? "Difference between environments $\\Delta$" : "Diferencia entre entornos $\\Delta$"} value={gap} min={0} max={0.1} step={0.01} onChange={setGap} format={(v) => `Δ = ${num(v, 2)}`} />
          <Slider label={en ? "IRMv1 penalty $\\lambda$" : "Penalización de IRMv1 $\\lambda$"} value={logLam} min={0} max={5} step={0.5} onChange={setLogLam} format={(v) => `10^${num(v, 1)}`} color={MODELS[2].color} />
          <Toggle label={en ? "Show test environment (reversed correlation)" : "Mostrar el entorno de test (correlación invertida)"} checked={showTest} onChange={setShowTest} />
        </>
      }
      readouts={
        <>
          {MODELS.map((m) => (
            <Readout key={m.key} label={`${m.name}: $w_s / w_c$`} value={num(ratio(fit[m.key] as W2), 3)} color={m.color} emphasis={m.key === 'erm'} />
          ))}
          <Readout label={en ? "IRMv1 penalty at its solution" : "Penalización IRMv1 en su solución"} value={fit.irmPen.toExponential(1).replace('-', '−')} color={MODELS[2].color} />
          <Readout label={en ? "Group DRO: minority-group weight $q$" : "Group DRO: peso del grupo minoritario $q$"} value={num(fit.q[1], 2)} color={MODELS[1].color} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.25fr) minmax(0, 1fr)', gap: '1rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-3.4, 3.4]} y={[-2.4, 2.4]} equal={false} height={narrow ? 250 : 300} ticks xLabel="x_c (causal)" yLabel={en ? "x_s (spurious)" : "x_s (espurio)"} ariaLabel={en ? "Data and decision boundaries of ERM, group DRO and IRMv1" : "Datos y fronteras de decisión de ERM, group DRO e IRMv1"}>
            <Points pts={pts} />
            <InfiniteLine point={[0, 0]} direction={[0, 1]} color="var(--ink-2)" dashed width={1.2} />
            {rows.map((r) => (
              <g key={r.name}>
                <InfiniteLine point={[0, 0]} direction={[-r.w[1], r.w[0]]} color={r.color} width={1.8} opacity={0.85} />
                <Arrow to={dir(r.w)} color={r.color} width={2.6} />
              </g>
            ))}
          </Plot>
          <Legend
            items={[
              { label: '$y = +1$', color: C_POS, kind: 'dot' },
              { label: '$y = -1$', color: C_NEG, kind: 'dot' },
              ...MODELS.map((m) => ({ label: m.name, color: m.color, kind: 'arrow' as const })),
              { label: `${en ? 'invariant' : 'invariante'} ($w_s = 0$, $w_c = ${num(wInv, 2)}$)`, color: 'var(--ink-2)', kind: 'dash' as const },
            ]}
          />
          <div style={{ fontSize: '0.78rem', color: 'var(--ink-3)' }}>
            <RichText text={showTest ? `${en ? 'Test environment' : 'Entorno de test'}: $P(a = y) = ${num(pTest, 2)}$.` : en ? `Training environments: $P(a = y) = ${num(p1, 2)}$ and $${num(p2, 2)}$ (130 points each, for display only).` : `Entornos de entrenamiento: $P(a = y) = ${num(p1, 2)}$ y $${num(p2, 2)}$ (130 puntos de cada uno, solo para dibujar).`} />
          </div>
        </div>
        <Bars rows={rows} en={en} />
      </div>
    </Widget>
  );
}
