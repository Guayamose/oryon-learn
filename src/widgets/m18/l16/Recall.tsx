import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Segmented, Slider, Readout, useWidth, r2 } from '@/widgets/kit';
import data from './recall-results.json';

const names=[['dense','Densa'],['local','Local'],['linear','ELU+1'],['random','Aleatoria']] as const;
const colors=['var(--viz-1)','var(--viz-2)','var(--viz-3)','var(--viz-4)'];
type Metric='accuracy'|'seconds'|'peak_mib';

/** Traza datos de una ejecución corta real documentada en la lección. */
export default function Recall({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const displayLabel = (label: string) => en ? ({ Densa: 'Dense', Aleatoria: 'Random' } as Record<string, string>)[label] ?? label : label;

  const [feature,setFeature]=useState('16');
  const [metric,setMetric]=useState<Metric>('accuracy');
  const [pairIndex,setPairIndex]=useState(0);
  const [ref,w]=useWidth<HTMLDivElement>();
  const rows=data.filter(row=>row.features===Number(feature));
  const value=(row:typeof rows[number])=>metric==='accuracy'?100*row.accuracy:row[metric];
  const ymax=Math.max(...rows.map(value))*1.15;
  const x0=44, x1=Math.max(x0+100,w-20), top=22, bottom=165;
  const x=(pairs:number)=>r2(x0+(x1-x0)*(pairs-4)/12);
  const y=(v:number)=>r2(bottom-(bottom-top)*v/ymax);
  const unit=metric==='accuracy'?'%':metric==='seconds'?'s':'MiB';
  const selected=[4,8,16][pairIndex];
  return <Widget locale={locale} hint={tr("Una semilla, 200 pasos por modelo, 256 secuencias de validación. Los tiempos incluyen preparación y primera inicialización de AdamW; GPU compartida.", "One seed, 200 steps per model, 256 validation sequences. Times include setup and initial AdamW initialization; shared GPU.")} onReset={()=>{setFeature('16');setMetric('accuracy');setPairIndex(0);}}
    controls={<><Segmented label={tr("Características m", "Features m")} value={feature} options={[{value:'16',label:'16'},{value:'32',label:'32'}]} onChange={setFeature} /><Segmented label={tr("Medida", "Metric")} value={metric} options={[{value:'accuracy',label:tr("Precisión", "Accuracy")},{value:'seconds',label:tr("Tiempo", "Time")},{value:'peak_mib',label:tr("Memoria", "Memory")}]} onChange={setMetric} /><Slider label={tr("Punto de la curva: 0 = 4, 1 = 8, 2 = 16 pares", "Curve point: 0 = 4, 1 = 8, 2 = 16 pairs")} value={pairIndex} min={0} max={2} step={1} onChange={setPairIndex} /></>}
    readouts={<><Readout label={tr("Pares seleccionados", "Selected pairs")} value={String(selected)} />{names.map(([kind,label])=>{const row=rows.find(r=>r.kind===kind && r.pairs===selected)!;return <Readout key={kind} label={displayLabel(label)} value={`${value(row).toFixed(2)} ${unit}`} />;})}<Readout label={tr("Azar para 32 valores", "Chance for 32 values")} value="3.125 %" /></>}>
    <div ref={ref} style={{width:'100%'}}>
      <svg width={w} height={200} role="img" aria-label={`${tr("Medida", "Metric")} ${metric} ${tr("frente a número de pares para cuatro modelos", "versus pair count for four models")}`}>
        <line x1={x0} y1={top} x2={x0} y2={bottom} stroke="var(--viz-axis)" /><line x1={x0} y1={bottom} x2={x1} y2={bottom} stroke="var(--viz-axis)" />
        <text x={x0-5} y={top+4} textAnchor="end" fill="var(--ink-2)" fontSize="11">{ymax.toFixed(1)}</text><text x={x0-5} y={bottom+4} textAnchor="end" fill="var(--ink-2)" fontSize="11">0</text>
        {[4,8,16].map(p=><text key={p} x={x(p)} y={bottom+17} textAnchor="middle" fill="var(--ink-2)" fontSize="11">{p}</text>)}
        {names.map(([kind],i)=>{const series=rows.filter(row=>row.kind===kind).sort((a,b)=>a.pairs-b.pairs);return <g key={kind}><polyline points={series.map(row=>`${x(row.pairs)},${y(value(row))}`).join(' ')} fill="none" stroke={colors[i]} strokeWidth="2" />{series.map(row=><circle key={row.pairs} cx={x(row.pairs)} cy={y(value(row))} r="3.5" fill={colors[i]} />)}</g>;})}
        <text x={x1} y="12" textAnchor="end" fill="var(--ink-2)" fontSize="11">{unit}</text>
        <text x={r2((x0+x1)/2)} y="199" textAnchor="middle" fill="var(--ink-2)" fontSize="11">{tr("pares clave-valor", "key-value pairs")}</text>
      </svg>
      <p>{names.map(([,label],i)=><span key={label} style={{display:'inline-block',marginRight:12}}><span style={{color:colors[i]}}>■</span> {displayLabel(label)}</span>)}</p>
    </div>
  </Widget>;
}
