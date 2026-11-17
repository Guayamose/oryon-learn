import {useState} from 'react';
import {Widget,Plot,PointMark,Segmented,Slider,Readout} from '@/widgets/kit';
import data from './active.json';
type Strategy='azar'|'entropia'|'bald';
export default function ActiveQueries(){
 const [method,setMethod]=useState<Strategy>('bald'),[n,setN]=useState(12); const chosen=data.traces[method].chosen.slice(0,n); const noisy=chosen.filter(i=>data.flip[i]>0).length;
 return <Widget layout="bottom" hint="Aproximación por 5000 partículas de un prior GP; en la franja x > 0.9 las etiquetas son una moneda justa conocida por el modelo. Gris: no consultado; azul/naranja: etiquetas consultadas 0/1. Es una simulación, no una regla universal." onReset={()=>{setMethod('bald');setN(12)}} controls={<><Segmented label="Adquisición" value={method} onChange={setMethod} options={[{value:'azar',label:'Azar'},{value:'entropia',label:'Entropía'},{value:'bald',label:'BALD'}]}/><Slider label="Consultas" min={0} max={12} step={1} value={n} onChange={setN}/></>} readouts={<><Readout label="Consultas en franja ruidosa" value={`${noisy} de ${n}`}/><Readout label="ESS de partículas al final" value={data.traces[method].ess.toFixed(0)}/></>}>
 <Plot x={[-2.1,2.1]} y={[-2.1,2.1]} height={280} xLabel="x₁" yLabel="x₂" equal={false} ariaLabel="Consultas de aprendizaje activo">{data.points.map((p,i)=><PointMark key={i} at={[p[0],p[1]]} r={chosen.includes(i)?5:2.5} color={chosen.includes(i)?(data.labels[i]?'var(--viz-2)':'var(--viz-1)'):'var(--ink-3)'}/>)}</Plot>
 </Widget>
}
