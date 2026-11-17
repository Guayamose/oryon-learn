import { useState } from 'react';
import { Widget,Plot,PointMark,Segmented,Readout,Legend } from '@/widgets/kit';
import data from './eight_samples.json';
type Mode='center'|'noncenter';
export default function Centering(){
 const [mode,setMode]=useState<Mode>('center'),s=data[mode],points=s.s.map((x,i)=>({x,y:s.aux[i],div:s.div[i]})),bound=mode==='center'?40:4,visible=points.filter(v=>v.x>=-4&&v.x<=3&&Math.abs(v.y)<=bound);
 return <Widget layout="bottom" hint="Una cadena HMC corta por parametrización, misma semilla. La figura muestra el primer colegio; los ejes y el número fuera de ventana se explicitan. No demuestra convergencia." onReset={()=>setMode('center')} controls={<Segmented label="Parametrización" value={mode} onChange={setMode} options={[{value:'center',label:'Centrada (θ)'},{value:'noncenter',label:'No centrada (z)'}]}/>} readouts={<><Readout label="Divergencias" value={String(points.filter(p=>p.div).length)}/><Readout label="Fuera de ventana" value={String(points.length-visible.length)}/><Readout label="Muestras" value={String(points.length)}/></>}>
 <Legend items={[{label:'Estado',color:'var(--viz-1)',kind:'dot'},{label:'Transición divergente',color:'var(--viz-8)',kind:'dot'}]}/><Plot x={[-4,3]} y={[-bound,bound]} equal={false} height={280} xLabel="log τ" yLabel={mode==='center'?'θ₁':'z₁'} ariaLabel="Geometría centrada y no centrada"><g opacity={.65}>{visible.filter(p=>!p.div).map((p,i)=><PointMark key={`n${i}`} at={[p.x,p.y]} color="var(--viz-1)" r={2}/>)}</g>{visible.filter(p=>p.div).map((p,i)=><PointMark key={`d${i}`} at={[p.x,p.y]} color="var(--viz-8)" r={4}/>)}</Plot>
 </Widget>;
}
