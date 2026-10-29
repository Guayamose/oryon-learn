import { useState } from 'react';
import { Widget, Slider, Readout, Toggle, Legend, num, pct, r2 } from '@/widgets/kit';
import spectrum from './spectrum.json';

// Espectro medido en la ejecución corta del laboratorio y una referencia gaussiana
// (384 x 128, numpy default_rng(0), reescalada a la misma norma de Frobenius).
const values: number[] = spectrum.singular_values;
const gauss: number[] = spectrum.gaussian_reference;
const energy = (s: number[], r: number) => {
  const total = s.reduce((acc, v) => acc + v * v, 0);
  return s.slice(0, r).reduce((acc, v) => acc + v * v, 0) / total;
};
const stableRank = values.reduce((acc, v) => acc + v * v, 0) / (values[0] * values[0]);

export default function RankSpectrum() {
  const [rank, setRank] = useState(4);
  const [showGauss, setShowGauss] = useState(true);
  const captured = energy(values, rank);
  const capturedGauss = energy(gauss, rank);
  const max = Math.max(values[0], gauss[0]);
  const n = values.length;
  const x = (i: number) => 52 + (i / (n - 1)) * 390;
  const y = (v: number) => 236 - (v / max) * 190;
  const cut = r2((x(rank - 1) + x(Math.min(rank, n - 1))) / 2);
  return (
    <Widget
      hint="Arrastra el rango: las barras azules son la mejor aproximación de rango r (Eckart, Young y Mirsky). Compara con el ruido gaussiano para ver cuánto más concentrada está la actualización."
      onReset={() => { setRank(4); setShowGauss(true); }}
      controls={
        <>
          <Slider label="Rango r" value={rank} min={1} max={n} step={1} onChange={setRank} />
          <Toggle label="Referencia gaussiana" checked={showGauss} onChange={setShowGauss} />
        </>
      }
      readouts={
        <>
          <Readout label="Energía retenida" value={pct(captured, 1)} color="var(--viz-1)" emphasis />
          <Readout label="Error relativo de Frobenius" value={num(Math.sqrt(Math.max(0, 1 - captured)), 3)} />
          <Readout label="Energía, ruido gaussiano" value={pct(capturedGauss, 1)} color="var(--viz-2)" />
          <Readout label="Rango estable" value={num(stableRank, 2)} />
        </>
      }
    >
      <svg viewBox="0 0 480 272" role="img" aria-label="Valores singulares de una actualización completa y de una matriz gaussiana" style={{ width: '100%', maxHeight: 320 }}>
        <line x1="52" y1="236" x2="442" y2="236" stroke="var(--ink-3)" />
        <line x1="52" y1="40" x2="52" y2="236" stroke="var(--ink-3)" />
        {values.map((v, i) => (
          <line key={i} x1={r2(x(i))} x2={r2(x(i))} y1="236" y2={r2(y(v))} stroke={i < rank ? 'var(--viz-1)' : 'var(--ink-3)'} strokeWidth="2" />
        ))}
        {showGauss && gauss.map((v, i) => (i % 2 === 0 ? <circle key={`g${i}`} cx={r2(x(i))} cy={r2(y(v))} r="1.8" fill="var(--viz-2)" /> : null))}
        {rank < n && <line x1={cut} x2={cut} y1="40" y2="236" stroke="var(--ink-2)" strokeDasharray="3 3" />}
        <text x="52" y="28" fill="var(--ink-2)" fontSize="12">Valor singular σᵢ (máximo {num(values[0] * 1000, 2)}·10⁻³)</text>
        <text x="52" y="252" textAnchor="middle" fill="var(--ink-2)" fontSize="12">1</text>
        <text x="442" y="252" textAnchor="middle" fill="var(--ink-2)" fontSize="12">{n}</text>
        <text x="247" y="268" textAnchor="middle" fill="var(--ink-2)" fontSize="12">Índice i</text>
      </svg>
      <Legend
        items={[
          { label: 'σᵢ conservados (i ≤ r)', color: 'var(--viz-1)' },
          { label: 'σᵢ descartados', color: 'var(--ink-3)' },
          ...(showGauss ? [{ label: 'Gaussiana, misma forma y norma', color: 'var(--viz-2)', kind: 'dot' as const }] : []),
        ]}
      />
    </Widget>
  );
}
