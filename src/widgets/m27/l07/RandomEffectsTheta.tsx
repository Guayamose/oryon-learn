import { useMemo, useState } from 'react';
import { Legend, Plot, Readout, Slider, Widget, num, r2, usePlot } from '@/widgets/kit';

type Point = [number, number];
const GROUPS = [-1, -.5, 0, .5, 1];

/** Panel balanceado explícito y cuasi-centrado con varianzas de trabajo. */
export function panelTheta(periods: number, varianceA: number, varianceU: number) {
  const theta = 1 - Math.sqrt(varianceU / (varianceU + periods * varianceA));
  const times = Array.from({ length: periods }, (_, t) => (2 * t - periods + 1) / (periods - 1));
  const points: Point[] = [];
  let withinXX = 0, betweenXX = 0;
  for (const q of GROUPS) {
    betweenXX += periods * q * q;
    for (const v of times) {
      const x = q + .6 * v;
      const y = 1 - x + 2 * q;
      points.push([x - theta * q, y - theta * (1 + q)]);
      withinXX += (.6 * v) ** 2;
    }
  }
  const pooled = (-withinXX + betweenXX) / (withinXX + betweenXX);
  const factor = (1 - theta) ** 2;
  const randomEffects = (-withinXX + factor * betweenXX) / (withinXX + factor * betweenXX);
  return { theta, points, pooled, within: -1, randomEffects, center: 1 - theta, withinXX, betweenXX };
}

function Lines({ points, pooled, randomEffects, center }: { points: Point[]; pooled: number; randomEffects: number; center: number }) {
  const { sx, sy } = usePlot();
  const line = (slope: number, color: string, dash?: string) =>
    <line x1={r2(sx(-1.7))} y1={r2(sy(center - 1.7 * slope))}
      x2={r2(sx(1.7))} y2={r2(sy(center + 1.7 * slope))}
      stroke={color} strokeWidth="2.3" strokeDasharray={dash} />;
  return <g>
    {points.map(([x,y], i) => <circle key={i} cx={r2(sx(x))} cy={r2(sy(y))} r={3}
      fill="var(--viz-1)" opacity=".65" />)}
    {line(pooled, 'var(--viz-2)', '4 4')}
    {line(-1, 'var(--viz-3)', '2 3')}
    {line(randomEffects, 'var(--viz-4)')}
  </g>;
}

/** Efectos aleatorios como transformación entre datos agrupados y within. */
export default function RandomEffectsTheta({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [periods, setPeriods] = useState(5);
  const [varianceA, setVarianceA] = useState(1);
  const [varianceU, setVarianceU] = useState(1);
  const data = useMemo(() => panelTheta(periods, varianceA, varianceU), [periods, varianceA, varianceU]);
  const paragraph = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.55rem 0' };
  return <Widget layout="bottom" hint={english ? "Change assumed variances and T; observe θ and the quasi-demeaned line." : "Cambia las varianzas supuestas y T; observa cómo cambia θ y la recta cuasi-centrada."}
    onReset={() => { setPeriods(5); setVarianceA(1); setVarianceU(1); }}
    controls={<>
      <Slider label={english ? "Assumed individual variance σₐ²" : "Varianza individual supuesta σₐ²"} min={0} max={4} step={.1} value={varianceA} onChange={setVarianceA} />
      <Slider label={english ? "Assumed transient variance σᵤ²" : "Varianza transitoria supuesta σᵤ²"} min={.2} max={4} step={.1} value={varianceU} onChange={setVarianceU} />
      <Slider label={english ? "Periods per unit T" : "Periodos por unidad T"} min={2} max={10} step={1} value={periods} onChange={setPeriods} />
    </>}
    readouts={<>
      <Readout label={english ? "Quasi-demeaning θ" : "Cuasi-centrado θ"} value={num(data.theta, 3)} emphasis />
      <Readout label={english ? "Pooled slope" : "Pendiente agrupada"} value={num(data.pooled, 3)} />
      <Readout label={english ? "RE slope" : "Pendiente RE"} value={num(data.randomEffects, 3)} />
      <Readout label={english ? "Within slope" : "Pendiente within"} value={num(data.within, 3)} />
    </>}>
    <p style={paragraph}>{english ? "The horizontal axis shows x−θx̄ᵢ and the vertical y−θȳᵢ. The solid line fits transformed points with an intercept; dashed lines show pooled and within slopes, anchored at the mean of those same points for comparison." : <> El eje horizontal muestra x−θx̄ᵢ y el vertical y−θȳᵢ. La línea continua ajusta los puntos transformados con intercepto; las líneas discontinuas muestran las pendientes agrupada y within, ancladas en la media de esos mismos puntos para compararlas.</>}</p>
    <Plot x={[-1.8,1.8]} y={[-2.1,3.1]} equal={false} height={280}
      ariaLabel={english ? "Quasi-demeaned points and pooled, random-effects and within slopes" : "Puntos cuasi-centrados y pendientes agrupada, de efectos aleatorios y within"}>
      <Lines points={data.points} pooled={data.pooled} randomEffects={data.randomEffects} center={data.center} />
    </Plot>
    <Legend items={[
      {label:english ? 'Transformed points' : 'Puntos transformados',color:'var(--viz-1)',kind:'dot'},
      {label:english ? 'Pooled slope' : 'Pendiente agrupada',color:'var(--viz-2)',kind:'dash'},
      {label:english ? 'Within slope' : 'Pendiente within',color:'var(--viz-3)',kind:'dash'},
      {label:english ? 'RE fit' : 'Ajuste RE',color:'var(--viz-4)',kind:'line'},
    ]} />
    <p style={paragraph}>{english ? "Deterministic panel with five units: qᵢ takes −1, −0.5, 0, 0.5 and 1; vₜ spans evenly spaced values from −1 to 1; xᵢₜ=qᵢ+0.6vₜ and yᵢₜ=1−xᵢₜ+2qᵢ. The variance controls are working values for constructing θ, not estimates from this panel." : <> Panel determinista con cinco unidades: qᵢ toma −1, −0,5, 0, 0,5 y 1; vₜ recorre valores equiespaciados de −1 a 1; xᵢₜ=qᵢ+0,6vₜ e yᵢₜ=1−xᵢₜ+2qᵢ. Las varianzas de los controles son valores de trabajo para construir θ, no estimaciones de este panel.</>}</p>
    <p style={paragraph}>{english ? "With an intercept and one regressor, slope is [Swithin,xy+(1−θ)²Sbetween,xy]/[Swithin,xx+(1−θ)²Sbetween,xx]. Setting σₐ²=0 gives θ=0 and pooled OLS; θ approaches 1 as individual variance dominates. This geometry does not prove effects are independent of regressors or that RE is causal." : <> Con intercepto y un regresor, la pendiente es [Swithin,xy+(1−θ)²Sbetween,xy]/[Swithin,xx+(1−θ)²Sbetween,xx]. Al poner σₐ²=0, θ=0 y coincide con pooled; θ se acerca a 1 cuando la varianza individual domina. Esta geometría no prueba que los efectos sean independientes de los regresores ni que RE sea causal.</>}</p>
  </Widget>;
}
