import { useState } from 'react';
import { Widget, Slider, Readout, num, r2 } from '@/widgets/kit';

// Modelo discreto exacto: tres acciones en un solo estado y valores Q fijos.
function softPolicy(q: number[], alpha: number) {
  const maximum = Math.max(...q);
  const weights = q.map(value => Math.exp((value - maximum) / alpha));
  const normalizer = weights.reduce((sum, value) => sum + value, 0);
  const probabilities = weights.map(weight => weight / normalizer);
  const expected = probabilities.reduce((sum, p, i) => sum + p * q[i], 0);
  const entropy = -probabilities.reduce((sum, p) => sum + (p > 0 ? p * Math.log(p) : 0), 0);
  return { probabilities, expected, entropy, objective: expected + alpha * entropy };
}

export default function SoftPolicy() {
  const [q0, setQ0] = useState(-1);
  const [q1, setQ1] = useState(0);
  const [q2, setQ2] = useState(1);
  const [alpha, setAlpha] = useState(0.5);
  const q = [q0, q1, q2];
  const { probabilities, expected, entropy, objective } = softPolicy(q, alpha);
  const left = 78, right = 325, top = 30, height = 29;
  const x = (v: number) => r2(left + v * (right - left));
  return <Widget layout="bottom" onReset={() => { setQ0(-1); setQ1(0); setQ2(1); setAlpha(0.5); }}
    hint="Sube α para observar cómo se reparten las probabilidades; cambia los valores y prueba qué ocurre cuando dos acciones empatan."
    controls={<>
      <Slider label="Valor Q de la acción 1" value={q0} min={-2} max={2} step={0.1} onChange={setQ0} format={v => num(v, 1)} />
      <Slider label="Valor Q de la acción 2" value={q1} min={-2} max={2} step={0.1} onChange={setQ1} format={v => num(v, 1)} />
      <Slider label="Valor Q de la acción 3" value={q2} min={-2} max={2} step={0.1} onChange={setQ2} format={v => num(v, 1)} />
      <Slider label="Temperatura α" value={alpha} min={0.1} max={2} step={0.05} onChange={setAlpha} format={v => num(v, 2)} />
    </>}
    readouts={<>
      <Readout label="Valor esperado Eπ[Q]" value={num(expected, 6)} />
      <Readout label="Entropía H(π), nats" value={num(entropy, 6)} />
      <Readout label="Contribución αH(π)" value={num(alpha * entropy, 6)} />
      <Readout label="Objetivo suave Eπ[Q] + αH(π)" value={num(objective, 6)} emphasis />
    </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: '0.84rem', lineHeight: 1.5 }}>
      Un solo estado con tres acciones y valores Q fijados por los deslizadores. La política óptima para este problema discreto tiene πᵢ proporcional a exp(Qᵢ/α). Las alturas son probabilidades calculadas por la fórmula, no mediciones de entrenamiento.
    </p>
    <svg viewBox="0 0 400 240" role="img" aria-label="Probabilidades de la política de Boltzmann en las tres acciones" style={{ width: '100%', maxWidth: 650, display: 'block', margin: '0 auto' }}>
      {[0, 0.25, 0.5, 0.75, 1].map(v => <g key={v}>
        <line x1={x(v)} x2={x(v)} y1="20" y2="181" stroke="var(--viz-grid)" />
        <text x={x(v)} y="205" textAnchor="middle" fontSize="14" fill="var(--ink-2)">{num(v, 2)}</text>
      </g>)}
      {probabilities.map((p, i) => <g key={i}>
        <text x={left - 7} y={top + 47 * i + 19} textAnchor="end" fontSize="14" fill="var(--ink)">Acción {i + 1}</text>
        <rect x={left} y={top + 47 * i} width={Math.max(0, x(p) - left)} height={height} rx="3" fill={['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)'][i]} />
        <text x="392" y={top + 47 * i + 19} textAnchor="end" fontSize="14" fill="var(--ink)">{num(p, 4)}</text>
      </g>)}
      <text x={(left + right) / 2} y="231" textAnchor="middle" fontSize="14" fill="var(--ink-2)">Probabilidad</text>
    </svg>
    <p style={{ color: 'var(--ink-2)', fontSize: '0.82rem', lineHeight: 1.5 }}>
      El objetivo es el máximo sobre las distribuciones de estas tres acciones, manteniendo Q fijo. La entropía satisface 0 ≤ H ≤ log 3; sus unidades son nats. Si α se aproxima a cero, la masa se concentra en las acciones de valor máximo, repartida entre ellas en caso de empate. Esto ilustra un paso de mejora de política; en SAC continuo se usa una familia parametrizada y una optimización aproximada.
    </p>
  </Widget>;
}
