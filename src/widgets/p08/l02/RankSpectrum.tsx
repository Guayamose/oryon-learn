import { useState } from 'react';
import { Widget, Slider, Readout, Toggle, Legend, num, pct, r2, useWidth } from '@/widgets/kit';
import spectrum from './spectrum.json';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

// Espectro medido en la ejecución corta del laboratorio y una referencia gaussiana
// (384 x 128, numpy default_rng(0), reescalada a la misma norma de Frobenius).
const values: number[] = spectrum.singular_values;
const gauss: number[] = spectrum.gaussian_reference;
const energy = (s: number[], r: number) => {
  const total = s.reduce((acc, v) => acc + v * v, 0);
  return s.slice(0, r).reduce((acc, v) => acc + v * v, 0) / total;
};
const stableRank = values.reduce((acc, v) => acc + v * v, 0) / (values[0] * values[0]);

export default function RankSpectrum({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [rank, setRank] = useState(4);
  const [showGauss, setShowGauss] = useState(true);
  const [plotRef, plotWidth] = useWidth<HTMLDivElement>(480, 260);
  const captured = energy(values, rank);
  const capturedGauss = energy(gauss, rank);
  const max = Math.max(values[0], gauss[0]);
  const n = values.length;
  const plotRight = plotWidth - 24;
  const x = (i: number) => 52 + (i / (n - 1)) * (plotRight - 52);
  const y = (v: number) => 236 - (v / max) * 190;
  const cut = r2((x(rank - 1) + x(Math.min(rank, n - 1))) / 2);
  return (
    <Widget
      locale={locale}
      hint={english ? 'Drag the rank: blue bars are the best rank-r approximation (Eckart, Young, and Mirsky). Compare Gaussian noise to see how much more concentrated the update is.' : 'Arrastra el rango: las barras azules son la mejor aproximación de rango r (Eckart, Young y Mirsky). Compara con el ruido gaussiano para ver cuánto más concentrada está la actualización.'}
      onReset={() => { setRank(4); setShowGauss(true); }}
      controls={
        <>
          <Slider label={english ? 'Rank r' : 'Rango r'} value={rank} min={1} max={n} step={1} onChange={setRank} />
          <Toggle label={english ? 'Gaussian reference' : 'Referencia gaussiana'} checked={showGauss} onChange={setShowGauss} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Retained energy' : 'Energía retenida'} value={pct(captured, 1)} color="var(--viz-1)" emphasis />
          <Readout label={english ? 'Relative Frobenius error' : 'Error relativo de Frobenius'} value={num(Math.sqrt(Math.max(0, 1 - captured)), 3)} />
          <Readout label={english ? 'Energy, Gaussian noise' : 'Energía, ruido gaussiano'} value={pct(capturedGauss, 1)} color="var(--viz-2)" />
          <Readout label={english ? 'Stable rank' : 'Rango estable'} value={num(stableRank, 2)} />
        </>
      }
    >
      <div ref={plotRef} style={{ width: '100%', minWidth: 0 }}>
      <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{english ? 'Singular value σᵢ (maximum' : 'Valor singular σᵢ (máximo'} {num(values[0] * 1000, 2)}·10⁻³)</p>
      <svg width={plotWidth} height={272} viewBox={`0 0 ${plotWidth} 272`} role="img" aria-label={english ? 'Singular values of a full update and a Gaussian matrix' : 'Valores singulares de una actualización completa y de una matriz gaussiana'} style={{ display: 'block', width: '100%', height: 'auto' }}>
        <line x1="52" y1="236" x2={r2(plotRight)} y2="236" stroke="var(--ink-3)" />
        <line x1="52" y1="40" x2="52" y2="236" stroke="var(--ink-3)" />
        {values.map((v, i) => (
          <line key={i} x1={r2(x(i))} x2={r2(x(i))} y1="236" y2={r2(y(v))} stroke={i < rank ? 'var(--viz-1)' : 'var(--ink-3)'} strokeWidth="2" />
        ))}
        {showGauss && gauss.map((v, i) => (i % 2 === 0 ? <circle key={`g${i}`} cx={r2(x(i))} cy={r2(y(v))} r="1.8" fill="var(--viz-2)" /> : null))}
        {rank < n && <line x1={cut} x2={cut} y1="40" y2="236" stroke="var(--ink-2)" strokeDasharray="3 3" />}
        <text x="52" y="252" textAnchor="middle" fill="var(--ink-2)" fontSize="14">1</text>
        <text x={r2(plotRight)} y="252" textAnchor="middle" fill="var(--ink-2)" fontSize="14">{n}</text>
        <text x={r2((52 + plotRight) / 2)} y="270" textAnchor="middle" fill="var(--ink-2)" fontSize="14">{english ? 'Index i' : 'Índice i'}</text>
      </svg>
      </div>
      <Legend
        items={[
          { label: english ? 'Retained σᵢ (i ≤ r)' : 'σᵢ conservados (i ≤ r)', color: 'var(--viz-1)' },
          { label: english ? 'Discarded σᵢ' : 'σᵢ descartados', color: 'var(--ink-3)' },
          ...(showGauss ? [{ label: english ? 'Gaussian, same shape and norm' : 'Gaussiana, misma forma y norma', color: 'var(--viz-2)', kind: 'dot' as const }] : []),
        ]}
      />
    </Widget>
  );
}
