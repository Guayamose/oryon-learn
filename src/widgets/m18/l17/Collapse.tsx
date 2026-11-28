import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Toggle, Slider, Segmented, Readout, useWidth, r2, num } from '@/widgets/kit';
import data from './router-training.json';

type Metric='loss'|'entropy'|'drop'|'z';

/** Muestra ocho ejecuciones reales de la regresión sintética de la lección. */
export default function Collapse({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [aux,setAux]=useState(false),[z,setZ]=useState(false),[bias,setBias]=useState(false);
  const [point,setPoint]=useState(50),[metric,setMetric]=useState<Metric>('loss');
  const [ref,w]=useWidth<HTMLDivElement>(300);
  const run=data.find(r=>r.aux===aux && r.z_loss===z && r.balance===bias)!;
  const values=run.records.map(r=>r[metric]);
  const ymax=Math.max(...values,1e-6)*1.1;
  const left=45,right=Math.max(150,w-16),top=18,bottom=155;
  const X=(i:number)=>r2(left+(right-left)*i/50),Y=(v:number)=>r2(bottom-(bottom-top)*v/ymax);
  const sample=run.records[point];
  return <Widget locale={locale} hint={tr("Los ocho recorridos se calcularon con el código de la lección: regresión top-1 y capacidad de 100 por experto, una semilla determinista.", "The eight runs were calculated with lesson code: top-1 regression and capacity of 100 per expert, one deterministic seed.")} onReset={()=>{setAux(false);setZ(false);setBias(false);setPoint(50);setMetric('loss');}}
    controls={<><Toggle label={tr("Pérdida de equilibrio", "Balance loss")} checked={aux} onChange={setAux} /><Toggle label="Z-loss" checked={z} onChange={setZ} /><Toggle label={tr("Sesgos de selección", "Selection biases")} checked={bias} onChange={setBias} /><Segmented label={tr("Curva", "Curve")} value={metric} options={[{value:'loss',label:tr("Pérdida", "Loss")},{value:'entropy',label:tr("Entropía", "Entropy")},{value:'drop',label:tr("Descartes", "Drops")},{value:'z',label:'Z-loss'}]} onChange={setMetric} /><Slider label={tr("Paso en decenas", "Step in tens")} min={0} max={50} step={1} value={point} onChange={setPoint} /></>}
    readouts={<><Readout label={tr("Paso", "Step")} value={String(sample.step)} /><Readout label={tr("Pérdida de regresión", "Regression loss")} value={num(sample.loss,4)} /><Readout label={tr("Carga del experto 0", "Expert 0 load")} value={`${num(100*sample.load0,1)} %`} /><Readout label={tr("Descartes", "Drops")} value={`${num(100*sample.drop,1)} %`} /><Readout label={tr("Entropía de carga", "Load entropy")} value={num(sample.entropy,3)} /><Readout label={tr("Z-loss sin coeficiente", "Z-loss without coefficient")} value={num(sample.z,3)} /><Readout label={tr("Pendientes finales E0 / E1", "Final slopes E0 / E1")} value={`${num(run.slopes[0],2)} / ${num(run.slopes[1],2)}`} /></>}>
    <div ref={ref} style={{width:'100%'}}><svg width={w} height={180} role="img" aria-label={tr("Curva medida de la regresión según la configuración del router", "Measured regression curve by router configuration")}>
      <line x1={left} x2={right} y1={bottom} y2={bottom} stroke="var(--viz-axis)" /><line x1={left} x2={left} y1={top} y2={bottom} stroke="var(--viz-axis)" />
      <polyline points={values.map((v,i)=>`${X(i)},${Y(v)}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth="2" />
      <circle cx={X(point)} cy={Y(values[point])} r="4" fill="var(--viz-2)" />
      <text x={left-5} y={top+4} textAnchor="end" fill="var(--ink-2)" fontSize="11">{num(ymax,2)}</text><text x={left-5} y={bottom+4} textAnchor="end" fill="var(--ink-2)" fontSize="11">0</text>
      <text x={left} y="175" fill="var(--ink-2)" fontSize="11">0</text><text x={right} y="175" textAnchor="end" fill="var(--ink-2)" fontSize="11">{tr("500 pasos", "500 steps")}</text>
    </svg></div>
  </Widget>;
}
