import { useMemo, useState } from 'react';
import { Legend, Readout, Segmented, Slider, Widget, num, r2, useWidth } from '@/widgets/kit';
import { coefficients, makeClusters, panel } from './event-model';

export default function EventStudyPlot() {
  const [trend, setTrend] = useState(0), [effect, setEffect] = useState(1), [reference, setReference] = useState('-1');
  const [ref, width] = useWidth<HTMLDivElement>(640, 260);
  const clusters = useMemo(makeClusters, []), data = panel(clusters, trend, effect), points = coefficients(data, clusters, Number(reference));
  const max = Math.max(.5, ...points.flatMap(p => [Math.abs(p.estimate - 1.96*p.se), Math.abs(p.estimate + 1.96*p.se)])) * 1.12;
  const left = 45, right = width - 18, top = 16, bottom = 230;
  const x = (t: number) => left + (t + 3) / 5 * (right - left), y = (v: number) => bottom - (v + max) / (2 * max) * (bottom - top);
  const p0 = points.find(p => p.t === 0)!;
  const paragraph = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '.6rem 0' };
  return <Widget layout="bottom" hint="Cambia la tendencia, la dinámica y el período omitido; compara las barras de incertidumbre." onReset={() => { setTrend(0); setEffect(1); setReference('-1'); }}
    controls={<><Slider label="Tendencia diferencial por período" min={-.5} max={.5} step={.05} value={trend} onChange={setTrend}/><Slider label="Efecto inicial" min={-1} max={2} step={.1} value={effect} onChange={setEffect}/><Segmented label="Período de referencia" value={reference} onChange={setReference} options={[{value:'-3',label:'−3'},{value:'-2',label:'−2'},{value:'-1',label:'−1'}]}/></>}
    readouts={<><Readout label="Coeficiente en t=0" value={num(p0.estimate,3)} emphasis/><Readout label="Error por clúster" value={num(p0.se,3)}/><Readout label="Clústeres por grupo" value="20"/></>}>
    <p style={paragraph}>Cada punto compara la brecha entre grupos en ese período con la brecha del período omitido. Las barras muestran intervalos normales puntuales del 95 %, no una banda simultánea.</p>
    <div ref={ref} style={{width:'100%'}}><svg width="100%" height="270" viewBox={'0 0 '+width+' 270'} role="img" aria-label="Estudio de eventos con intervalos por clúster y período de referencia elegido">
      <rect x={r2(x(-.5))} y={top} width={r2(right-x(-.5))} height={bottom-top} fill="var(--viz-1)" fillOpacity=".08"/>
      <line x1={left} x2={right} y1={r2(y(0))} y2={r2(y(0))} stroke="var(--line)"/>
      <text x={left-6} y={top+4} textAnchor="end" fill="var(--ink-2)" fontSize="10">{num(max,1)}</text><text x={left-6} y={y(0)+4} textAnchor="end" fill="var(--ink-2)" fontSize="10">0</text><text x={left-6} y={bottom} textAnchor="end" fill="var(--ink-2)" fontSize="10">{num(-max,1)}</text>
      {points.map(p => <g key={p.t}><line x1={x(p.t)} x2={x(p.t)} y1={r2(y(p.estimate-1.96*p.se))} y2={r2(y(p.estimate+1.96*p.se))} stroke="var(--viz-2)" strokeWidth="2"/><line x1={x(p.t)-4} x2={x(p.t)+4} y1={r2(y(p.estimate-1.96*p.se))} y2={r2(y(p.estimate-1.96*p.se))} stroke="var(--viz-2)"/><line x1={x(p.t)-4} x2={x(p.t)+4} y1={r2(y(p.estimate+1.96*p.se))} y2={r2(y(p.estimate+1.96*p.se))} stroke="var(--viz-2)"/><circle cx={x(p.t)} cy={r2(y(p.estimate))} r="4" fill="var(--viz-2)"/><text x={x(p.t)} y="248" textAnchor="middle" fill="var(--ink-2)" fontSize="11">{p.t}</text></g>)}
      <text x={(left+right)/2} y="267" textAnchor="middle" fill="var(--ink)" fontSize="12">Tiempo relativo</text>
    </svg></div>
    <Legend items={[{label:'Coeficiente e intervalo puntual',color:'var(--viz-2)'},{label:'Después de la intervención',color:'var(--viz-1)',kind:'area'}]}/>
    <p style={paragraph}>Panel reproducible: 40 clústeres independientes, 20 por grupo, observados entre t=−3 y t=2; tratamiento simultáneo desde t=0. El resultado tiene tendencia común 0,3t, interceptos y pendientes aleatorios de clúster y perturbaciones AR(1). Para tratados se suma d(t+1) y, desde t=0, τ(1+0,4t). Los controles manejan d y τ; la semilla fija es 2719.</p>
    <p style={paragraph}>Para cada contraste se calcula la varianza muestral de los cambios dentro de cada grupo, dividida por sus 20 clústeres, y se suman ambas. Esto conserva la dependencia temporal dentro del clúster. La aproximación normal depende de suficientes clústeres independientes; con pocos, estos intervalos pueden cubrir mal. El punto omitido es cero por construcción, no evidencia de ausencia de incertidumbre.</p>
  </Widget>;
}
