import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Readout, Legend, num, r2 } from '@/widgets/kit';

// Una muestra, con ventaja fija: min(r A, clip(r, 1-ε, 1+ε) A).
// Las curvas son el modelo analítico de PPO, no mediciones de entrenamiento.
const R_MAX = 2.4;
const clip = (r: number, epsilon: number) => Math.max(1 - epsilon, Math.min(1 + epsilon, r));
const objective = (r: number, advantage: number, epsilon: number) => Math.min(r * advantage, clip(r, epsilon) * advantage);
const atKink = (r: number, advantage: number, epsilon: number) => Math.abs(r - (advantage > 0 ? 1 + epsilon : 1 - epsilon)) < 1e-9;
const slope = (r: number, advantage: number, epsilon: number, en: boolean) => {
  if (atKink(r, advantage, epsilon)) return (en ? "undefined at the kink" : "no definida en el quiebre");
  if ((advantage > 0 && r > 1 + epsilon) || (advantage < 0 && r < 1 - epsilon)) return '0.00';
  return num(advantage, 2);
};

function ObjectivePlot({ advantage, epsilon, ratio, en }: { advantage: number; epsilon: number; ratio: number; en: boolean }) {
  const left = 53, right = 420, top = 18, bottom = 174;
  const magnitude = Math.abs(advantage);
  const sign = Math.sign(advantage);
  const x = (r: number) => r2(left + (right - left) * r / R_MAX);
  const y = (v: number) => r2(advantage > 0 ? bottom - (bottom - top) * v / (R_MAX * magnitude) : top + (bottom - top) * -v / (R_MAX * magnitude));
  const knots = [0, 1 - epsilon, 1 + epsilon, R_MAX];
  const path = (fn: (r: number) => number) => knots.map((r, i) => `${i ? 'L' : 'M'}${x(r)},${y(fn(r))}`).join(' ');
  const color = advantage > 0 ? 'var(--viz-1)' : 'var(--viz-3)';
  return <div style={{ minWidth: 0 }}>
    <div style={{ color: 'var(--ink-2)', fontSize: '0.85rem', fontWeight: 650, margin: '0.8rem 0 0.1rem' }}>
      {advantage > 0 ? (en ? "Positive advantage" : "Ventaja positiva") : (en ? "Negative advantage" : "Ventaja negativa")}: A = {advantage > 0 ? '+' : ''}{num(advantage, 2)}
    </div>
    <svg viewBox="0 0 440 220" role="img" aria-label={(en ? `Objectives with ${advantage > 0 ? 'positive' : 'negative'} advantage versus the probability ratio` : `Objetivos con ventaja ${advantage > 0 ? 'positiva' : 'negativa'} frente a la razón de probabilidades`)} style={{ width: '100%', maxWidth: 620, display: 'block', margin: '0 auto' }}>
      <rect x={x(1 - epsilon)} y={top} width={r2(x(1 + epsilon) - x(1 - epsilon))} height={bottom - top} fill="var(--viz-1)" opacity="0.08" />
      {[0, 1, 2].map(t => <g key={t}>
        <line x1={x(t)} x2={x(t)} y1={top} y2={bottom} stroke="var(--viz-grid)" />
        <text x={x(t)} y={bottom + 18} textAnchor="middle" fontSize="14" fill="var(--ink-2)">{num(t, 0)}</text>
      </g>)}
      {[0, 1, 2].map(t => <g key={t}>
        <line x1={left} x2={right} y1={y(sign * t * magnitude)} y2={y(sign * t * magnitude)} stroke="var(--viz-grid)" />
        <text x={left - 7} y={y(sign * t * magnitude) + 5} textAnchor="end" fontSize="13" fill="var(--ink-2)">{num(sign * t * magnitude, 1)}</text>
      </g>)}
      <line x1={x(ratio)} x2={x(ratio)} y1={top} y2={bottom} stroke="var(--ink-2)" strokeDasharray="3 4" />
      <path d={path(r => r * advantage)} fill="none" stroke="var(--ink-2)" strokeWidth="1.8" strokeDasharray="6 4" />
      <path d={path(r => objective(r, advantage, epsilon))} fill="none" stroke={color} strokeWidth="3" />
      <circle cx={x(ratio)} cy={y(objective(ratio, advantage, epsilon))} r="5" fill={color} stroke="var(--surface)" strokeWidth="1.5" />
      <circle cx={x(1)} cy={y(advantage)} r="3.5" fill="var(--ink)" />
      <text x={(left + right) / 2} y="215" textAnchor="middle" fontSize="15" fill="var(--ink-2)">{en ? "Ratio r = new π / old π" : "Razón r = π nueva / π anterior"}</text>
    </svg>
  </div>;
}

export default function PPOClip({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [epsilon, setEpsilon] = useState(0.2);
  const [ratio, setRatio] = useState(1.4);
  const [magnitude, setMagnitude] = useState(1.5);
  const positive = objective(ratio, magnitude, epsilon);
  const negative = objective(ratio, -magnitude, epsilon);
  return <Widget layout="bottom"
    hint={en ? "Move r to both sides of the clipping band and change ε. The objective flattens on the side favorable to the sample and keeps its slope on the other side." : "Mueve r a cada lado de la banda y cambia ε. La meseta aparece en el extremo favorable a la muestra; en el extremo desfavorable la pendiente no desaparece."}
    onReset={() => { setEpsilon(0.2); setRatio(1.4); setMagnitude(1.5); }}
    controls={<>
      <Slider label={en ? "Probability ratio r" : "Razón de probabilidades r"} value={ratio} min={0} max={R_MAX} step={0.01} onChange={setRatio} format={v => num(v, 2)} />
      <Slider label={en ? "Margin ε" : "Margen ε"} value={epsilon} min={0.05} max={0.5} step={0.01} onChange={setEpsilon} format={v => num(v, 2)} />
      <Slider label={en ? "Advantage magnitude |A|" : "Magnitud de la ventaja |A|"} value={magnitude} min={0.5} max={2} step={0.1} onChange={setMagnitude} format={v => num(v, 1)} />
    </>}
    readouts={<>
      <Readout label={en ? "Clipping band" : "Banda de recorte"} value={(en ? `${num(1 - epsilon, 2)} to ${num(1 + epsilon, 2)}` : `${num(1 - epsilon, 2)} a ${num(1 + epsilon, 2)}`)} />
      <Readout label={en ? "PPO with positive A" : "PPO con A positiva"} value={num(positive, 3)} color="var(--viz-1)" />
      <Readout label={en ? "Slope with respect to r, positive A" : "Pendiente respecto a r, A positiva"} value={slope(ratio, magnitude, epsilon, en)} />
      <Readout label={en ? "PPO with negative A" : "PPO con A negativa"} value={num(negative, 3)} color="var(--viz-3)" />
      <Readout label={en ? "Slope with respect to r, negative A" : "Pendiente respecto a r, A negativa"} value={slope(ratio, -magnitude, epsilon, en)} />
      <Readout label={en ? "Unclipped − PPO, positive A" : "Diferencia sin recorte − PPO, A positiva"} value={num(ratio * magnitude - positive, 3)} />
      <Readout label={en ? "Unclipped − PPO, negative A" : "Diferencia sin recorte − PPO, A negativa"} value={num(-ratio * magnitude - negative, 3)} />
    </>}>
    <div style={{ color: 'var(--ink-2)', fontSize: '0.84rem', lineHeight: 1.5 }}>
      {en ? "For one sample with a fixed advantage, PPO takes the minimum of rA and clip(r, 1 − ε, 1 + ε)A. The shaded region marks the clipping interval and the reference point marks r = 1. The ratio is defined when the action's previous probability or density is positive." : "Modelo de una muestra con ventaja fija: PPO toma el mínimo de rA y clip(r, 1 − ε, 1 + ε)A. La banda sombreada es el intervalo del recorte; el punto de referencia representa r = 1. La razón está definida cuando la probabilidad o densidad anterior de la acción es positiva."}
    </div>
    <ObjectivePlot en={en} advantage={magnitude} epsilon={epsilon} ratio={ratio} />
    <ObjectivePlot en={en} advantage={-magnitude} epsilon={epsilon} ratio={ratio} />
    <Legend items={[
      { label: (en ? "Unclipped term rA" : "Término sin recortar rA"), color: 'var(--ink-2)', kind: 'dash' },
      { label: (en ? "PPO objective, positive advantage" : "Objetivo PPO, ventaja positiva"), color: 'var(--viz-1)' },
      { label: (en ? "PPO objective, negative advantage" : "Objetivo PPO, ventaja negativa"), color: 'var(--viz-3)' },
      { label: (en ? "Previous policy: r = 1" : "Política anterior: r = 1"), color: 'var(--ink)', kind: 'dot' },
    ]} />
    <div style={{ color: 'var(--ink-2)', fontSize: '0.82rem', lineHeight: 1.5, marginTop: '0.5rem' }}>
      {en ? "The slope is with respect to r at fixed A. At a kink the derivative is undefined. Other samples and terms can still move the parameters, so a plateau for one sample provides no hard bound on the ratio or on the policy's overall KL divergence." : "La pendiente mostrada es respecto a r y mantiene A fija. En un quiebre no hay derivada única. Una meseta para una muestra no impone un límite duro a la razón ni a la divergencia KL de toda la política: otras muestras y términos pueden seguir moviendo los parámetros."}
    </div>
  </Widget>;
}
