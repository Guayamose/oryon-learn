import { useState } from 'react';
import { Widget, Toggle, Slider, Segmented, Readout, useWidth, r2, num } from '@/widgets/kit';
import data from './router-training.json';

type Metric='loss'|'entropy'|'drop'|'z';

/** Muestra ocho ejecuciones reales de la regresión sintética de la lección. */
export default function Collapse() {
  const [aux,setAux]=useState(false),[z,setZ]=useState(false),[bias,setBias]=useState(false);
  const [point,setPoint]=useState(50),[metric,setMetric]=useState<Metric>('loss');
  const [ref,w]=useWidth<HTMLDivElement>(300);
  const run=data.find(r=>r.aux===aux && r.z_loss===z && r.balance===bias)!;
  const values=run.records.map(r=>r[metric]);
  const ymax=Math.max(...values,1e-6)*1.1;
  const left=45,right=Math.max(150,w-16),top=18,bottom=155;
  const X=(i:number)=>r2(left+(right-left)*i/50),Y=(v:number)=>r2(bottom-(bottom-top)*v/ymax);
  const sample=run.records[point];
  return <Widget hint="Los ocho recorridos se calcularon con el código de la lección: regresión top-1 y capacidad de 100 por experto, una semilla determinista." onReset={()=>{setAux(false);setZ(false);setBias(false);setPoint(50);setMetric('loss');}}
    controls={<><Toggle label="Pérdida de equilibrio" checked={aux} onChange={setAux} /><Toggle label="Z-loss" checked={z} onChange={setZ} /><Toggle label="Sesgos de selección" checked={bias} onChange={setBias} /><Segmented label="Curva" value={metric} options={[{value:'loss',label:'Pérdida'},{value:'entropy',label:'Entropía'},{value:'drop',label:'Descartes'},{value:'z',label:'Z-loss'}]} onChange={setMetric} /><Slider label="Paso en decenas" min={0} max={50} step={1} value={point} onChange={setPoint} /></>}
    readouts={<><Readout label="Paso" value={String(sample.step)} /><Readout label="Pérdida de regresión" value={num(sample.loss,4)} /><Readout label="Carga del experto 0" value={`${num(100*sample.load0,1)} %`} /><Readout label="Descartes" value={`${num(100*sample.drop,1)} %`} /><Readout label="Entropía de carga" value={num(sample.entropy,3)} /><Readout label="Z-loss sin coeficiente" value={num(sample.z,3)} /><Readout label="Pendientes finales E0 / E1" value={`${num(run.slopes[0],2)} / ${num(run.slopes[1],2)}`} /></>}>
    <div ref={ref} style={{width:'100%'}}><svg width={w} height={180} role="img" aria-label="Curva medida de la regresión según la configuración del router">
      <line x1={left} x2={right} y1={bottom} y2={bottom} stroke="var(--viz-axis)" /><line x1={left} x2={left} y1={top} y2={bottom} stroke="var(--viz-axis)" />
      <polyline points={values.map((v,i)=>`${X(i)},${Y(v)}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth="2" />
      <circle cx={X(point)} cy={Y(values[point])} r="4" fill="var(--viz-2)" />
      <text x={left-5} y={top+4} textAnchor="end" fill="var(--ink-2)" fontSize="11">{num(ymax,2)}</text><text x={left-5} y={bottom+4} textAnchor="end" fill="var(--ink-2)" fontSize="11">0</text>
      <text x={left} y="175" fill="var(--ink-2)" fontSize="11">0</text><text x={right} y="175" textAnchor="end" fill="var(--ink-2)" fontSize="11">500 pasos</text>
    </svg></div>
  </Widget>;
}
