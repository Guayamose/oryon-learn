import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, useWidth, r2 } from '@/widgets/kit';
import records from './cifar-50.json';

type Metric='accuracy'|'seconds'|'peak_mib';

/** Mediciones de una ejecución real CIFAR-10 documentada en la lección. */
export default function Measured({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (spanish: string, english: string) => en ? english : spanish;

  const [metric,setMetric]=useState<Metric>('accuracy'),[point,setPoint]=useState(2);
  const [ref,w]=useWidth<HTMLDivElement>(300);
  const value=(row:typeof records[number])=>metric==='accuracy'?row.accuracy*100:row[metric];
  const max=Math.max(...records.map(value))*1.15;
  const left=45,right=Math.max(150,w-15),top=18,bottom=155;
  const X=(i:number)=>r2(left+(right-left)*i/2),Y=(v:number)=>r2(bottom-(bottom-top)*v/max);
  const lengths=[64,256,1024], unit=metric==='accuracy'?'%':metric==='seconds'?'s':'MiB';
  const selected=records.filter(row=>row.T===lengths[point]);
  return <Widget locale={locale} hint={tr("Un ensayo de 50 pasos, una semilla, 2048 imágenes de ajuste y 256 de validación. T menores cambian la resolución, además de la longitud.","One 50-step run, one seed, 2048 training images and 256 validation images. Smaller T also changes resolution as well as length.")} onReset={()=>{setMetric('accuracy');setPoint(2);}}
    controls={<><Segmented label={tr("Medida","Metric")} value={metric} options={[{value:'accuracy',label:tr("Precisión","Accuracy")},{value:'seconds',label:tr("Tiempo","Time")},{value:'peak_mib',label:tr("Memoria","Memory")}]} onChange={setMetric} /><Slider label={tr("Punto: 0 = 64, 1 = 256, 2 = 1024","Point: 0 = 64, 1 = 256, 2 = 1024")} min={0} max={2} step={1} value={point} onChange={setPoint} /></>}
    readouts={<><Readout label={tr("Longitud","Length")} value={String(lengths[point])} />{selected.map(row=><Readout key={row.model} label={row.model==='ssm'?'SSM diagonal':'Transformer'} value={`${value(row).toFixed(2)} ${unit}`} />)}<Readout label={tr("Azar con 10 clases","Chance with 10 classes")} value="10 %" /></>}>
    <div ref={ref} style={{width:'100%'}}><svg width={w} height={180} role="img" aria-label={tr("Comparación local SSM y transformer frente a longitud","Local SSM and transformer comparison against length")}>
      <line x1={left} x2={right} y1={bottom} y2={bottom} stroke="var(--viz-axis)" /><line x1={left} x2={left} y1={top} y2={bottom} stroke="var(--viz-axis)" />
      {(['ssm','transformer'] as const).map((kind,j)=>{const rows=records.filter(r=>r.model===kind).sort((a,b)=>a.T-b.T);return <g key={kind}><polyline points={rows.map((r,i)=>`${X(i)},${Y(value(r))}`).join(' ')} fill="none" stroke={j===0?'var(--viz-1)':'var(--viz-2)'} strokeWidth="2" strokeDasharray={j===0?undefined:'8 4'} />{rows.map((r,i)=>j===0?<circle key={r.T} cx={X(i)} cy={Y(value(r))} r="3.5" fill="var(--viz-1)" />:<rect key={r.T} x={X(i)-3.5} y={Y(value(r))-3.5} width="7" height="7" fill="var(--viz-2)" />)}</g>;})}
      <text x={left-5} y={top+4} textAnchor="end" fill="var(--ink-2)" fontSize="10">{max.toFixed(1)}</text><text x={left-5} y={bottom+4} textAnchor="end" fill="var(--ink-2)" fontSize="10">0</text>
      {lengths.map((T,i)=><text key={T} x={X(i)} y="174" textAnchor="middle" fill="var(--ink-2)" fontSize="10">{T}</text>)}
      <text x={right} y="12" textAnchor="end" fill="var(--ink-2)" fontSize="10">{unit}</text>
    </svg><p>{tr("SSM diagonal: línea continua y círculos; Transformer: línea discontinua y cuadrados.","Diagonal SSM: solid line and circles; Transformer: dashed line and squares.")}</p></div>
  </Widget>;
}
