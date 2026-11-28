import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Readout, Legend, num, r2, useWidth } from '@/widgets/kit';

// Ejemplo didáctico explícito, no puntuaciones medidas en MuJoCo.
const FIXED = [10, 20, 30, 40, 50, 60, 70];
const INITIAL = 160;

export default function BootstrapLens({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [extreme, setExtreme] = useState(INITIAL);
  const [ref, width] = useWidth<HTMLDivElement>();
  const sorted = [...FIXED, extreme].sort((a, b) => a - b);
  const mean = sorted.reduce((a, b) => a + b, 0) / sorted.length;
  const iqm = sorted.slice(2, 6).reduce((a, b) => a + b, 0) / 4;
  const left = 30;
  const right = Math.max(left + 100, width - 45);
  const x = (value: number) => r2(left + (right - left) * value / 200);
  const top = 24;
  const bottom = 232;

  return (
    <Widget
      hint={en ? "Move the extreme score and compare the mean with the mean of the middle 50%." : "Mueve la puntuación extrema y compara la media con la media del 50 % central."}
      onReset={() => setExtreme(INITIAL)}
      controls={<Slider label={en ? "Extreme score in the example" : "Puntuación extrema del ejemplo"} value={extreme} min={70} max={200} step={1} onChange={setExtreme} color="var(--viz-2)" />}
      readouts={
        <>
          <Readout label={en ? "Mean of all eight" : "Media de las ocho"} value={num(mean, 2)} color="var(--viz-2)" />
          <Readout label={en ? "IQM: mean of the central four" : "IQM: media de las cuatro centrales"} value={num(iqm, 2)} color="var(--viz-1)" emphasis />
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <div style={{ padding: '0.25rem 0.5rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
          {en ? "Eight illustrative scores, sorted from lowest to highest." : "Ocho puntuaciones ilustrativas, ordenadas de menor a mayor. No son resultados experimentales."}
        </div>
        <Legend items={[
          { label: (en ? "Middle four" : "Cuatro centrales"), color: 'var(--viz-1)', kind: 'dot' },
          { label: (en ? "Two from each tail" : "Dos de cada cola"), color: 'var(--ink-3)', kind: 'dot' },
          { label: (en ? "Mean" : "Media"), color: 'var(--viz-2)', kind: 'dash' },
          { label: 'IQM', color: 'var(--viz-1)', kind: 'line' },
        ]} />
        <svg viewBox={`0 0 ${width} 270`} width="100%" role="img" aria-label={(en ? `Sorted scores: ${sorted.join(', ')}. Mean ${num(mean, 2)}, interquartile mean ${num(iqm, 2)}.` : `Puntuaciones ordenadas: ${sorted.join(', ')}. Media ${num(mean, 2)}, media intercuartílica ${num(iqm, 2)}.`)}>
          {[0, 50, 100, 150, 200].map((tick) => (
            <g key={tick}>
              <line x1={x(tick)} x2={x(tick)} y1={top} y2={bottom} stroke="var(--viz-grid)" strokeWidth="1" />
              <text x={x(tick)} y="255" textAnchor="middle" fill="var(--ink-2)" fontSize="11">{tick}</text>
            </g>
          ))}
          <line x1={x(mean)} x2={x(mean)} y1={top} y2={bottom} stroke="var(--viz-2)" strokeWidth="2" strokeDasharray="5 4" />
          <line x1={x(iqm)} x2={x(iqm)} y1={top} y2={bottom} stroke="var(--viz-1)" strokeWidth="2" />
          {sorted.map((value, index) => {
            const y = 36 + index * 27;
            const central = index >= 2 && index < 6;
            return (
              <g key={index}>
                <text x="12" y={y + 4} textAnchor="middle" fill="var(--ink-2)" fontSize="11">{index + 1}</text>
                <circle cx={x(value)} cy={y} r="5" fill={central ? 'var(--viz-1)' : 'var(--ink-3)'} stroke="var(--viz-surface)" strokeWidth="1" />
                <text x={width - 5} y={y + 4} textAnchor="end" fill="var(--ink-2)" fontSize="11">{value}</text>
              </g>
            );
          })}
        </svg>
        <div style={{ padding: '0 0.5rem 0.5rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
          {en ? "The IQM drops positions 1, 2, 7, and 8 and averages positions 3 through 6." : "Se descartan las posiciones 1, 2, 7 y 8; la IQM promedia las posiciones 3 a 6."}
        </div>
      </div>
    </Widget>
  );
}
