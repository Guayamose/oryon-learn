import type { Locale } from '@/lib/i18n';
import {useWidgetLocale} from '@/widgets/kit/locale';
import { useState } from 'react';
import { Widget,Plot,PointMark,Segmented,Readout,Legend } from '@/widgets/kit';
import data from './eight_samples.json';
type Mode='center'|'noncenter';
export default function Centering({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [mode,setMode]=useState<Mode>('center'),s=data[mode],points=s.s.map((x,i)=>({x,y:s.aux[i],div:s.div[i]})),bound=mode==='center'?40:4,visible=points.filter(v=>v.x>=-4&&v.x<=3&&Math.abs(v.y)<=bound);
 return <Widget locale={localeOverride} layout="bottom" hint={en?'One short HMC chain per parameterization, same seed. The figure shows the first school; axes and the number outside the window are stated. It does not demonstrate convergence.':'Una cadena HMC corta por parametrización, misma semilla. La figura muestra el primer colegio; los ejes y el número fuera de ventana se explicitan. No demuestra convergencia.'} onReset={()=>setMode('center')} controls={<Segmented label={en?'Parameterization':'Parametrización'} value={mode} onChange={setMode} options={[{value:'center',label:en?'Centered (θ)':'Centrada (θ)'},{value:'noncenter',label:en?'Non-centered (z)':'No centrada (z)'}]}/>} readouts={<><Readout label={en?'Divergences':'Divergencias'} value={String(points.filter(p=>p.div).length)}/><Readout label={en?'Outside window':'Fuera de ventana'} value={String(points.length-visible.length)}/><Readout label={en?'Samples':'Muestras'} value={String(points.length)}/></>}>
 <Legend items={[{label:en?'State':'Estado',color:'var(--viz-1)',kind:'dot'},{label:en?'Divergent transition':'Transición divergente',color:'var(--viz-8)',kind:'dot'}]}/><Plot x={[-4,3]} y={[-bound,bound]} equal={false} height={280} xLabel="log τ" yLabel={mode==='center'?'θ₁':'z₁'} ariaLabel={en?'Centered and non-centered geometry':'Geometría centrada y no centrada'}><g opacity={.65}>{visible.filter(p=>!p.div).map((p,i)=><PointMark key={`n${i}`} at={[p.x,p.y]} color="var(--viz-1)" r={2}/>)}</g>{visible.filter(p=>p.div).map((p,i)=><PointMark key={`d${i}`} at={[p.x,p.y]} color="var(--viz-8)" r={4}/>)}</Plot>
 </Widget>;
}
