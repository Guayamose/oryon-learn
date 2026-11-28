import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Plot,PointMark,Segmented,Slider,Readout} from '@/widgets/kit';
import data from './active.json';
type Strategy='azar'|'entropia'|'bald';
export default function ActiveQueries({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [method,setMethod]=useState<Strategy>('bald'),[n,setN]=useState(12); const chosen=data.traces[method].chosen.slice(0,n); const noisy=chosen.filter(i=>data.flip[i]>0).length;
 return <Widget locale={locale} layout="bottom" hint={en ? "The approximation uses 5,000 particles from a GP prior. In the strip x > 0.9, the model knows labels are fair coin flips. Gray dots are unqueried. Blue and orange dots are queried labels 0 and 1." : "Aproximación por 5000 partículas de un prior GP; en la franja x > 0.9 las etiquetas son una moneda justa conocida por el modelo. Gris: no consultado; azul/naranja: etiquetas consultadas 0/1. Es una simulación, no una regla universal."} onReset={()=>{setMethod('bald');setN(12)}} controls={<><Segmented label={en ? "Acquisition" : "Adquisición"} value={method} onChange={setMethod} options={[{value:'azar',label:(en ? "Random" : "Azar")},{value:'entropia',label:(en ? "Entropy" : "Entropía")},{value:'bald',label:'BALD'}]}/><Slider label={en ? "Queries" : "Consultas"} min={0} max={12} step={1} value={n} onChange={setN}/></>} readouts={<><Readout label={en ? "Queries in the noisy strip" : "Consultas en franja ruidosa"} value={`${noisy} ${en ? 'of' : 'de'} ${n}`}/><Readout label={en ? "Final particle ESS" : "ESS de partículas al final"} value={data.traces[method].ess.toFixed(0)}/></>}>
 <Plot x={[-2.1,2.1]} y={[-2.1,2.1]} height={280} xLabel="x₁" yLabel="x₂" equal={false} ariaLabel={en ? "Active learning queries" : "Consultas de aprendizaje activo"}>{data.points.map((p,i)=><PointMark key={i} at={[p[0],p[1]]} r={chosen.includes(i)?5:2.5} color={chosen.includes(i)?(data.labels[i]?'var(--viz-2)':'var(--viz-1)'):'var(--ink-3)'}/>)}</Plot>
 </Widget>
}
