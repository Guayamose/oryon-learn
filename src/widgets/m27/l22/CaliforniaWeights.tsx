import { useMemo, useState } from 'react';
import { Button, Legend, Readout, Slider, Widget, num, pct, r2, useWidth } from '@/widgets/kit';
import data from './california10.json';

const INITIAL = data.donors.map(() => 1 / data.donors.length);

/** Ajusta una combinación convexa de diez estados al historial de California. */
export default function CaliforniaWeights({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [weights, setWeights] = useState(INITIAL);
  const [ref, width] = useWidth<HTMLDivElement>(640, 260);
  const result = useMemo(() => {
    const synthetic = data.years.map((_, t) => data.donors.reduce((sum, donor, i) => sum + donor.values[t] * weights[i], 0));
    const gap = data.target.map((value, t) => value - synthetic[t]);
    const rmse = Math.sqrt(gap.slice(0, 19).reduce((sum, value) => sum + value * value, 0) / 19);
    const post = gap.slice(19).reduce((sum, value) => sum + value, 0) / 12;
    return { synthetic, gap, rmse, post };
  }, [weights]);

  const changeWeight = (index: number, next: number) => {
    setWeights(current => {
      const rest = 1 - current[index];
      return current.map((value, i) => i === index ? next : rest > 1e-12
        ? value * (1 - next) / rest : (1 - next) / (current.length - 1));
    });
  };
  const left = 49, right = width - 15, top = 22, bottom = 205;
  const px = (year: number) => left + (year - 1970) / 30 * (right - left);
  const max = Math.ceil(Math.max(...data.target, ...result.synthetic) / 20) * 20;
  const py = (value: number) => bottom - value / max * (bottom - top);
  const path = (values: number[]) => values.map((v, i) => `${i ? 'L' : 'M'}${r2(px(data.years[i]))},${r2(py(v))}`).join(' ');
  const muted = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', lineHeight: 1.5 };

  return <Widget locale={locale} layout="bottom" hint={en ? "Adjust donors, then compare your pre-treatment error with the minimum for this subsample." : "Ajusta los donantes y luego compara tu error previo con el mínimo de esta submuestra."}
    onReset={() => setWeights(INITIAL)}
    controls={<>
      <div style={{ display: 'grid', gridColumn: '1 / -1', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: '.35rem 1rem' }}>
        {data.donors.map((donor, i) => <Slider key={donor.name} label={donor.name} min={0} max={1} step={0.01}
          value={weights[i]} onChange={value => changeWeight(i, value)} format={value => pct(value, 1)} />)}
      </div>
      <Button onClick={() => setWeights(data.donors.map(donor => donor.optimum))}>{en ? 'Show optimum' : 'Mostrar el óptimo'}</Button>
    </>}
    readouts={<>
      <Readout label={en ? "Pre-treatment RMSE" : "Error previo RMSE"} value={num(result.rmse, 2)} emphasis />
      <Readout label={en ? "Pre-treatment minimum for these ten" : "Mínimo previo de estos diez"} value={num(data.optimumRmse, 2)} />
      <Readout label={en ? "Average post-treatment gap" : "Brecha media posterior"} value={num(result.post, 2)} />
      <Readout label={en ? "Sum of weights" : "Suma de pesos"} value={num(weights.reduce((sum, value) => sum + value, 0), 3)} />
    </>}>
    <p style={muted}>{en ? "California passed Proposition 99 in 1988; the post period starts in 1989. Fit only earlier data and observe what happens afterward." : "California aprobó la Proposición 99 en 1988; el periodo posterior comienza en 1989. Ajusta solo los datos anteriores y observa la evolución posterior."}</p>
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg width="100%" height="250" viewBox={`0 0 ${width} 250`} role="img" aria-label={en ? "California cigarette sales per capita and its synthetic control" : "Ventas de cigarrillos per cápita de California y su control sintético"}>
        <rect x={r2(px(1988.5))} y={top} width={r2(right - px(1988.5))} height={bottom - top} fill="var(--viz-3)" opacity="0.08" />
        <line x1={left} x2={right} y1={bottom} y2={bottom} stroke="var(--viz-axis)" />
        <line x1={left} x2={left} y1={top} y2={bottom} stroke="var(--viz-axis)" />
        {[0, max / 2, max].map(value => <g key={value}>
          <line x1={left} x2={right} y1={r2(py(value))} y2={r2(py(value))} stroke="var(--viz-grid)" />
          <text x={left - 7} y={r2(py(value) + 4)} textAnchor="end" fill="var(--viz-text)" fontSize="10">{num(value, 0)}</text>
        </g>)}
        <line x1={r2(px(1988.5))} x2={r2(px(1988.5))} y1={top} y2={bottom} stroke="var(--viz-axis)" strokeDasharray="4 3" />
        <path d={path(data.target)} fill="none" stroke="var(--viz-1)" strokeWidth="2.6" />
        <path d={path(result.synthetic)} fill="none" stroke="var(--viz-2)" strokeWidth="2.6" strokeDasharray="6 3" />
        {[1970, 1980, 1989, 2000].map(year => <text key={year} x={r2(px(year))} y={bottom + 17} textAnchor="middle" fill="var(--viz-text)" fontSize="10">{year}</text>)}
        <text x={left} y="13" fill="var(--viz-text)" fontSize="11">{en ? 'Packs per person per year' : 'Cajetillas por habitante y año'}</text>
        <text x={r2((left + right) / 2)} y="245" textAnchor="middle" fill="var(--viz-text)" fontSize="11">{en ? 'Year' : 'Año'}</text>
      </svg>
    </div>
    <Legend items={[
      { label: 'California', color: 'var(--viz-1)', kind: 'line' },
      { label: en ? 'Ten weighted donors' : 'Diez donantes ponderados', color: 'var(--viz-2)', kind: 'line' },
    ]} />
    <p style={muted}>{en ? "Whenever you change a weight, the others are redistributed proportionally and still sum to one. Moving a weight down from 100% divides the rest equally." : "Cada vez que cambias un peso, los demás se redistribuyen proporcionalmente y todos siguen sumando uno. Al mover un peso desde 100 %, el resto se reparte por igual."}</p>
    <p style={muted}>{en ? "The button loads the optimum of the quadratic problem for these ten states, computed with SLSQP on 19 annual sales observations from 1970 to 1988. The minimum was checked using optimality conditions. Only prior outcomes are used, so this fit does not reproduce Abadie, Diamond and Hainmueller’s specification with seven predictors and 38 donors." : "El botón carga el óptimo del problema cuadrático para estos diez estados, calculado con SLSQP sobre las 19 ventas anuales de 1970 a 1988. El mínimo se comprobó mediante las condiciones de optimalidad. Se usan solo resultados previos; por tanto, este ajuste no reproduce la especificación de siete predictores y 38 donantes de Abadie, Diamond y Hainmueller."}</p>
    <p style={muted}>{en ? 'Public data from ' : 'Datos públicos de '}<a href={data.source} target="_blank" rel="noreferrer">synthdid</a>{en ? '. The post-treatment gap is California minus its combination; causal interpretation requires, among other assumptions, no anticipation and no policy effects on donors.' : '. La brecha posterior es California menos su combinación; interpretarla causalmente requiere, entre otros supuestos, ausencia de anticipación y de efectos de la política sobre los donantes.'}</p>
  </Widget>;
}
