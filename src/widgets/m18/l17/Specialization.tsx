import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, useWidth, r2 } from '@/widgets/kit';
import measured from './mini-moe-results.json';

const labels=['Letras','Puntuac.','Dígitos','Código'];

/** Mapa de elecciones top-2 observadas en dos secuencias de prueba. */
export default function Specialization() {
  const [model,setModel]=useState<'moe'|'shared'>('moe');
  const [layer,setLayer]=useState('0'),[category,setCategory]=useState('0'),[expert,setExpert]=useState(0);
  const [ref,w]=useWidth<HTMLDivElement>(300);
  const values=measured.maps[model][Number(layer)];
  const left=76, right=10, cell=Math.max(20,(w-left-right)/8), top=30;
  const selected=values[Number(category)][expert]*100;
  return <Widget hint="Son elecciones anteriores al descarte en dos secuencias pequeñas; cada fila suma el 100 % de sus asignaciones, no de tokens." onReset={()=>{setModel('moe');setLayer('0');setCategory('0');setExpert(0);}}
    controls={<><Segmented label="Modelo" value={model} options={[{value:'moe',label:'Sin compartido'},{value:'shared',label:'Con compartido'}]} onChange={setModel} /><Segmented label="Capa" value={layer} options={[{value:'0',label:'1'},{value:'1',label:'2'}]} onChange={setLayer} /><Segmented label="Tipo" value={category} options={labels.map((label,i)=>({value:String(i),label}))} onChange={setCategory} /><Slider label="Experto" value={expert} min={0} max={7} step={1} onChange={setExpert} /></>}
    readouts={<><Readout label="Fracción de asignaciones" value={`${selected.toFixed(1)} %`} emphasis /><Readout label="Entrenamiento" value="20 pasos, una semilla" /></>}>
    <div ref={ref} style={{width:'100%'}}><svg width={w} height={177} role="img" aria-label="Mapa de elecciones por tipo de carácter y experto">
      {Array.from({length:8},(_,e)=><text key={e} x={r2(left+cell*(e+.5))} y="18" textAnchor="middle" fill="var(--ink-2)" fontSize="10">E{e}</text>)}
      {values.map((row,i)=><g key={i}><text x="2" y={top+i*34+20} fill="var(--ink-2)" fontSize="11">{labels[i]}</text>{row.map((value,e)=><g key={e}><rect x={r2(left+e*cell)} y={top+i*34} width={r2(cell-2)} height="30" rx="3" fill="var(--viz-1)" fillOpacity={0.08+value*.8} /><text x={r2(left+cell*(e+.5)-1)} y={top+i*34+20} textAnchor="middle" fill="var(--ink)" fontSize="10">{Math.round(value*100)}</text></g>)}</g>)}
    </svg></div>
  </Widget>;
}
