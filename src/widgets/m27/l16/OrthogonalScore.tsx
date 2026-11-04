import { useState } from 'react';
import { Legend, Readout, Slider, Widget, fmt, r2, useWidth } from '@/widgets/kit';

/** Esperanzas exactas en el modelo indicado en el texto del interactivo. */
export function orthogonalScores(r: number, a: number, b: number) {
  const naive = -1.5 * a * r;
  const orthogonal = (a * b - .5 * b * b) * r * r;
  return { naive, orthogonal, naiveSlopeAtZero: -1.5 * a, orthogonalSlopeAtZero: 0 };
}

export default function OrthogonalScore() {
  const [r, setR] = useState(.5);
  const [a, setA] = useState(1);
  const [b, setB] = useState(1);
  const [ref, width] = useWidth<HTMLDivElement>(640, 260);
  const result = orthogonalScores(r, a, b);
  const left = 42, right = 18, top = 18, bottom = 36, height = 255;
  const plotW = width - left - right, plotH = height - top - bottom;
  const limit = Math.max(1, Math.abs(1.5 * a), Math.abs(a * b - .5 * b * b)) * 1.12;
  const sx = (v: number) => left + (v + 1) * plotW / 2;
  const sy = (v: number) => top + (limit - v) * plotH / (2 * limit);
  const path = (key: 'naive' | 'orthogonal') => Array.from({ length: 81 }, (_, i) => {
    const z = -1 + i / 40;
    return (i ? 'L' : 'M') + r2(sx(z)) + ' ' + r2(sy(orthogonalScores(z, a, b)[key]));
  }).join(' ');
  const paragraph = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', lineHeight: 1.5 };
  return <Widget layout="bottom" ariaLabel="Ortogonalidad de Neyman" hint="Mueve la perturbación y compara la pendiente de ambas esperanzas cerca de cero."
    onReset={() => { setR(.5); setA(1); setB(1); }}
    controls={<><Slider label="Perturbación r" min={-1} max={1} step={.05} value={r} onChange={setR} />
      <Slider label="Dirección del resultado a" min={-1.5} max={1.5} step={.1} value={a} onChange={setA} />
      <Slider label="Dirección del tratamiento b" min={0} max={1.5} step={.1} value={b} onChange={setB} /></>}
    readouts={<><Readout label="Score ingenuo: esperanza" value={fmt(result.naive, 3)} />
      <Readout label="Score ortogonal: esperanza" value={fmt(result.orthogonal, 3)} emphasis />
      <Readout label="Pendiente ingenua en r = 0" value={fmt(result.naiveSlopeAtZero, 3)} />
      <Readout label="Pendiente ortogonal en r = 0" value={fmt(result.orthogonalSlopeAtZero, 3)} /></>}>
    <p style={paragraph}>La perturbación cero corresponde a las funciones verdaderas. Las curvas muestran esperanzas poblacionales exactas, con el efecto fijado en su valor verdadero.</p>
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg width="100%" height={height} viewBox={'0 0 ' + width + ' ' + height} role="img" aria-label="Esperanzas del score ingenuo y del score ortogonal en función de la perturbación">
        {[-1, 0, 1].map(v => <g key={'y'+v}>
          <line x1={left} x2={width - right} y1={r2(sy(v * limit))} y2={r2(sy(v * limit))} stroke="var(--line-strong)" />
          <text x={left - 7} y={r2(sy(v * limit) + 4)} textAnchor="end" fontSize="10" fill="var(--ink-2)">{fmt(v * limit, 1)}</text>
        </g>)}
        <line x1={r2(sx(0))} x2={r2(sx(0))} y1={top} y2={height - bottom} stroke="var(--line-strong)" />
        <path d={path('naive')} fill="none" stroke="var(--viz-1)" strokeWidth="2.5" />
        <path d={path('orthogonal')} fill="none" stroke="var(--viz-2)" strokeWidth="2.5" />
        <line x1={r2(sx(r))} x2={r2(sx(r))} y1={top} y2={height - bottom} stroke="var(--ink-2)" strokeDasharray="4 4" />
        <circle cx={r2(sx(r))} cy={r2(sy(result.naive))} r="4.5" fill="var(--viz-1)" stroke="var(--surface)" strokeWidth="1" />
        <circle cx={r2(sx(r))} cy={r2(sy(result.orthogonal))} r="4.5" fill="var(--viz-2)" stroke="var(--surface)" strokeWidth="1" />
        {[-1, -.5, 0, .5, 1].map(v => <text key={v} x={r2(sx(v))} y={height - 18} textAnchor="middle" fontSize="10" fill="var(--ink-2)">{v}</text>)}
        <text x={width - right} y={height - 2} textAnchor="end" fontSize="11" fill="var(--ink-2)">perturbación r</text>
      </svg>
    </div>
    <Legend items={[{ label: 'Score ingenuo', color: 'var(--viz-1)' }, { label: 'Score ortogonal', color: 'var(--viz-2)' }, { label: 'Perturbación elegida', color: 'var(--ink-2)', kind: 'dash' }]} />
    <p style={paragraph}>Modelo: X, V y ε son independientes, centradas y de varianza uno; T = 1,5X + V e Y = 0,5T + 0,4X + ε. Las funciones verdaderas son g₀(X) = 0,4X, ℓ₀(X) = E[Y|X] = 1,15X y m₀(X) = E[T|X] = 1,5X. En el score ingenuo se usa gᵣ = g₀ + arX; en el ortogonal se usan ℓᵣ = ℓ₀ + arX y mᵣ = m₀ + brX.</p>
    <p style={paragraph}>Al tomar expectativas se obtiene -1,5ar para el score ingenuo y (ab - 0,5b²)r² para el ortogonal. Este último tiene derivada cero en r = 0, aunque puede cambiar en segundo orden. Si b = 0, queda exactamente plano para esta perturbación. La ortogonalidad no demuestra por sí sola validez de inferencia ni corrige confusión no observada.</p>
  </Widget>;
}
