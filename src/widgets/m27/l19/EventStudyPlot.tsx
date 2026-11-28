import { useMemo, useState } from 'react';
import { Legend, Readout, Segmented, Slider, Widget, num, r2, useWidth } from '@/widgets/kit';
import { coefficients, makeClusters, panel } from './event-model';

export default function EventStudyPlot({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [trend, setTrend] = useState(0), [effect, setEffect] = useState(1), [reference, setReference] = useState('-1');
  const [ref, width] = useWidth<HTMLDivElement>(640, 260);
  const clusters = useMemo(makeClusters, []), data = panel(clusters, trend, effect), points = coefficients(data, clusters, Number(reference));
  const max = Math.max(.5, ...points.flatMap(p => [Math.abs(p.estimate - 1.96*p.se), Math.abs(p.estimate + 1.96*p.se)])) * 1.12;
  const left = 45, right = width - 18, top = 16, bottom = 230;
  const x = (t: number) => left + (t + 3) / 5 * (right - left), y = (v: number) => bottom - (v + max) / (2 * max) * (bottom - top);
  const p0 = points.find(p => p.t === 0)!;
  const paragraph = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '.6rem 0' };
  return <Widget locale={locale} layout="bottom" hint={en ? "Change the trend, dynamics and omitted period; compare the uncertainty bars." : "Cambia la tendencia, la dinámica y el período omitido; compara las barras de incertidumbre."} onReset={() => { setTrend(0); setEffect(1); setReference('-1'); }}
    controls={<><Slider label={en ? "Differential trend per period" : "Tendencia diferencial por período"} min={-.5} max={.5} step={.05} value={trend} onChange={setTrend}/><Slider label={en ? "Initial effect" : "Efecto inicial"} min={-1} max={2} step={.1} value={effect} onChange={setEffect}/><Segmented label={en ? "Reference period" : "Período de referencia"} value={reference} onChange={setReference} options={[{value:'-3',label:'−3'},{value:'-2',label:'−2'},{value:'-1',label:'−1'}]}/></>}
    readouts={<><Readout label={en ? "Coefficient at t=0" : "Coeficiente en t=0"} value={num(p0.estimate,3)} emphasis/><Readout label={en ? "Cluster standard error" : "Error por clúster"} value={num(p0.se,3)}/><Readout label={en ? "Clusters per group" : "Clústeres por grupo"} value="20"/></>}>
    <p style={paragraph}>{en ? "Each point compares the group gap in that period with the gap in the omitted period. Bars show pointwise 95% normal intervals, not a simultaneous band." : "Cada punto compara la brecha entre grupos en ese período con la brecha del período omitido. Las barras muestran intervalos normales puntuales del 95 %, no una banda simultánea."}</p>
    <div ref={ref} style={{width:'100%'}}><svg width="100%" height="270" viewBox={'0 0 '+width+' 270'} role="img" aria-label={en ? "Event study with cluster intervals and selected reference period" : "Estudio de eventos con intervalos por clúster y período de referencia elegido"}>
      <rect x={r2(x(-.5))} y={top} width={r2(right-x(-.5))} height={bottom-top} fill="var(--viz-1)" fillOpacity=".08"/>
      <line x1={left} x2={right} y1={r2(y(0))} y2={r2(y(0))} stroke="var(--line)"/>
      <text x={left-6} y={top+4} textAnchor="end" fill="var(--ink-2)" fontSize="10">{num(max,1)}</text><text x={left-6} y={y(0)+4} textAnchor="end" fill="var(--ink-2)" fontSize="10">0</text><text x={left-6} y={bottom} textAnchor="end" fill="var(--ink-2)" fontSize="10">{num(-max,1)}</text>
      {points.map(p => <g key={p.t}><line x1={x(p.t)} x2={x(p.t)} y1={r2(y(p.estimate-1.96*p.se))} y2={r2(y(p.estimate+1.96*p.se))} stroke="var(--viz-2)" strokeWidth="2"/><line x1={x(p.t)-4} x2={x(p.t)+4} y1={r2(y(p.estimate-1.96*p.se))} y2={r2(y(p.estimate-1.96*p.se))} stroke="var(--viz-2)"/><line x1={x(p.t)-4} x2={x(p.t)+4} y1={r2(y(p.estimate+1.96*p.se))} y2={r2(y(p.estimate+1.96*p.se))} stroke="var(--viz-2)"/><circle cx={x(p.t)} cy={r2(y(p.estimate))} r="4" fill="var(--viz-2)"/><text x={x(p.t)} y="248" textAnchor="middle" fill="var(--ink-2)" fontSize="11">{p.t}</text></g>)}
      <text x={(left+right)/2} y="267" textAnchor="middle" fill="var(--ink)" fontSize="12">{en ? 'Relative time' : 'Tiempo relativo'}</text>
    </svg></div>
    <Legend items={[{label:en ? 'Coefficient and pointwise interval' : 'Coeficiente e intervalo puntual',color:'var(--viz-2)'},{label:en ? 'After the intervention' : 'Después de la intervención',color:'var(--viz-1)',kind:'area'}]}/>
    <p style={paragraph}>{en ? "Reproducible panel: 40 independent clusters, 20 per group, observed from t=−3 to t=2; simultaneous treatment from t=0. The outcome has common trend 0.3t, random cluster intercepts and slopes, and AR(1) disturbances. For treated units d(t+1) is added and, from t=0, τ(1+0.4t). Controls adjust d and τ; the fixed seed is 2719." : "Panel reproducible: 40 clústeres independientes, 20 por grupo, observados entre t=−3 y t=2; tratamiento simultáneo desde t=0. El resultado tiene tendencia común 0,3t, interceptos y pendientes aleatorios de clúster y perturbaciones AR(1). Para tratados se suma d(t+1) y, desde t=0, τ(1+0,4t). Los controles manejan d y τ; la semilla fija es 2719."}</p>
    <p style={paragraph}>{en ? "For each contrast, the sample variance of changes within each group is divided by its 20 clusters and the two are added. This retains temporal dependence within clusters. The normal approximation requires enough independent clusters; with few, intervals may have poor coverage. The omitted point is zero by construction, not evidence of no uncertainty." : "Para cada contraste se calcula la varianza muestral de los cambios dentro de cada grupo, dividida por sus 20 clústeres, y se suman ambas. Esto conserva la dependencia temporal dentro del clúster. La aproximación normal depende de suficientes clústeres independientes; con pocos, estos intervalos pueden cubrir mal. El punto omitido es cero por construcción, no evidencia de ausencia de incertidumbre."}</p>
  </Widget>;
}
