import { useState } from 'react';
import { Legend, Readout, Slider, Widget, num, pct, r2, useWidth } from '@/widgets/kit';

type Point = { label: string; kind: 'nunca' | 'temprana' | 'tardia'; value: number; weight: number };
const color = { nunca: 'var(--viz-1)', temprana: 'var(--viz-2)', tardia: 'var(--viz-3)' };

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function calculate(lastEffect: number) {
  // Panel del laboratorio: tres cohortes iguales en cuatro periodos.
  const outcomes = [[0, 1, 1, lastEffect], [0, 0, 0, 1], [0, 0, 0, 0]];
  const treatment = [[0, 1, 1, 1], [0, 0, 0, 1], [0, 0, 0, 0]];
  const share = 1 / 3;
  const averages = treatment.map(mean);
  const timeMeans = treatment[0].map((_, t) => mean(treatment.map(row => row[t])));
  const grand = mean(averages);
  const residual = treatment.map((row, g) => row.map((value, t) => value - averages[g] - timeMeans[t] + grand));
  const variance = mean(residual.map(row => mean(row.map(value => value * value))));
  const did = (treated: number, control: number, before: number[], after: number[]) =>
    mean(after.map(t => outcomes[treated][t])) - mean(before.map(t => outcomes[treated][t]))
    - mean(after.map(t => outcomes[control][t])) + mean(before.map(t => outcomes[control][t]));
  const early = averages[0], late = averages[1];
  const points: Point[] = [
    { label: 'Temprana frente a nunca', kind: 'nunca', value: did(0, 2, [0], [1, 2, 3]), weight: share * share * early * (1 - early) / variance },
    { label: 'Tardía frente a nunca', kind: 'nunca', value: did(1, 2, [0, 1, 2], [3]), weight: share * share * late * (1 - late) / variance },
    { label: 'Temprana frente a tardía aún no tratada', kind: 'temprana', value: did(0, 1, [0], [1, 2]), weight: share * share * (early - late) * (1 - early) / variance },
    { label: 'Tardía frente a temprana ya tratada', kind: 'tardia', value: did(1, 0, [1, 2], [3]), weight: share * share * late * (early - late) / variance },
  ];
  return {
    points,
    twfe: points.reduce((sum, point) => sum + point.weight * point.value, 0),
    meanAtt: mean([outcomes[0][1], outcomes[0][2], outcomes[0][3], outcomes[1][3]]),
  };
}

export default function BaconDecomposition({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [lastEffect, setLastEffect] = useState(20);
  const [ref, width] = useWidth<HTMLDivElement>(640, 260);
  const { points, twfe, meanAtt } = calculate(lastEffect);
  const left = 52, right = width - 16, top = 24, bottom = 204;
  const low = Math.min(-1, ...points.map(point => point.value)) - 1;
  const high = Math.max(2, ...points.map(point => point.value)) + 1;
  const px = (weight: number) => left + weight / 0.5 * (right - left);
  const py = (value: number) => bottom - (value - low) / (high - low) * (bottom - top);
  const hintStyle = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '.6rem 0' };

  return <Widget locale={locale} layout="bottom" hint={en ? "Increase the last early-cohort effect and observe the comparison with an already-treated control." : "Aumenta el último efecto temprano y observa la comparación con un control ya tratado."}
    onReset={() => setLastEffect(20)}
    controls={<Slider label={en ? "Early cohort effect at t=3" : "Efecto de la cohorte temprana en t=3"} min={1} max={25} step={1} value={lastEffect} onChange={setLastEffect} />}
    readouts={<><Readout label={en ? "TWFE coefficient" : "Coeficiente TWFE"} value={num(twfe, 2)} emphasis /><Readout label={en ? "Average ATT of treated cells" : "ATT medio de celdas tratadas"} value={num(meanAtt, 2)} /></>}>
    <p style={hintStyle}>{en ? "Each point represents a DiD comparison. The horizontal axis shows its Bacon weight; the vertical axis shows its estimate." : "Cada punto representa una comparación DiD. El eje horizontal muestra su peso de Bacon; el vertical muestra su estimación."}</p>
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg width="100%" height="248" viewBox={`0 0 ${width} 248`} role="img" aria-label={en ? "Bacon comparisons by weight and estimate" : "Comparaciones de Bacon por peso y estimación"}>
        <line x1={left} x2={right} y1={r2(py(0))} y2={r2(py(0))} stroke="var(--viz-axis)" strokeDasharray="4 4" />
        <line x1={left} x2={left} y1={top} y2={bottom} stroke="var(--viz-axis)" />
        <line x1={left} x2={right} y1={bottom} y2={bottom} stroke="var(--viz-axis)" />
        {[low, 0, high].map(value => <text key={value} x={left - 8} y={r2(py(value) + 4)} textAnchor="end" fill="var(--viz-text)" fontSize="10">{num(value, 1)}</text>)}
        {[0, 0.1, 0.2, 0.3, 0.4, 0.5].map(value => <text key={value} x={r2(px(value))} y={bottom + 16} textAnchor="middle" fill="var(--viz-text)" fontSize="10">{pct(value, 0)}</text>)}
        <text x={left} y="13" fill="var(--viz-text)" fontSize="11">{en ? 'DiD estimate' : 'Estimación DiD'}</text>
        <text x={r2((left + right) / 2)} y="241" textAnchor="middle" fill="var(--viz-text)" fontSize="11">{en ? 'TWFE weight' : 'Peso en TWFE'}</text>
        {points.map((point, index) => {
          const coincident = points.filter(other => Math.abs(other.weight - point.weight) < 1e-10 && Math.abs(other.value - point.value) < 1e-10);
          const position = coincident.indexOf(point);
          const radius = 6 + 4 * (coincident.length - position - 1);
          const cx = r2(px(point.weight)), cy = r2(py(point.value));
          return <g key={point.label} fill={color[point.kind]} stroke="var(--viz-surface)" strokeWidth="2">
            {point.kind === 'nunca' ? <circle cx={cx} cy={cy} r={radius} /> : point.kind === 'temprana'
              ? <rect x={cx-radius} y={cy-radius} width={2*radius} height={2*radius} />
              : <polygon points={`${cx},${cy-radius} ${cx+radius},${cy} ${cx},${cy+radius} ${cx-radius},${cy}`} />}
            <title>{`${en ? ({ 'Temprana frente a nunca': 'Early vs never', 'Tardía frente a nunca': 'Late vs never', 'Temprana frente a tardía aún no tratada': 'Early vs not-yet-treated late', 'Tardía frente a temprana ya tratada': 'Late vs already-treated early' } as Record<string, string>)[point.label] : point.label}: ${en ? 'weight' : 'peso'} ${pct(point.weight, 0)}, DiD ${num(point.value, 2)}`}</title>
          </g>;
        })}
      </svg>
    </div>
    <Legend items={[
      { label: en ? '● Treated vs never treated' : '● Tratada frente a nunca tratada', color: color.nunca, kind: 'dot' },
      { label: en ? '■ Early vs not-yet-treated late' : '■ Temprana frente a tardía aún no tratada', color: color.temprana, kind: 'area' },
      { label: en ? '◆ Late vs already-treated early' : '◆ Tardía frente a temprana ya tratada', color: color.tardia, kind: 'area' },
    ]} />
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '.4rem .9rem', minWidth: 0 }}>
      {points.map(point => <div key={point.label} style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', minWidth: 0 }}>
        <span style={{ color: color[point.kind] }}>{point.kind === 'nunca' ? '●' : point.kind === 'temprana' ? '■' : '◆'}</span> {en ? ({ 'Temprana frente a nunca': 'Early vs never', 'Tardía frente a nunca': 'Late vs never', 'Temprana frente a tardía aún no tratada': 'Early vs not-yet-treated late', 'Tardía frente a temprana ya tratada': 'Late vs already-treated early' } as Record<string, string>)[point.label] : point.label}: {num(point.value, 2)} <span style={{ whiteSpace: 'nowrap' }}>({pct(point.weight, 0)})</span>
      </div>)}
    </div>
    <p style={hintStyle}>{en ? "If two points have the same weight and value, they are drawn concentrically. The list retains all four comparisons." : "Si dos puntos tienen el mismo peso y valor, se dibujan concéntricos. La lista conserva las cuatro comparaciones."}</p>
    <p style={hintStyle}>{en ? "The last point subtracts the increase in the effect in the already-treated early cohort. It can therefore be negative even when all true effects are positive." : "El último punto resta el aumento del efecto en la cohorte temprana, ya tratada. Por eso puede ser negativo aunque todos los efectos verdaderos sean positivos."}</p>
  </Widget>;
}
