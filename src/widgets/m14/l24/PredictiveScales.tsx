import { useMemo,useState } from 'react';
import { Widget,LineChart,Segmented,Readout,num,rng } from '@/widgets/kit';
type Prior='uniform'|'wide'|'regular';
export default function PredictiveScales(){
 const [prior,setPrior]=useState<Prior>('regular');
 const out=useMemo(()=>{const r=rng(2425),draws=Array.from({length:2000},()=>{const tau=prior==='uniform'?100*r.uniform():Math.abs(r.normal())*(prior==='wide'?100:1);return tau*r.normal();}),sorted=[...draws].sort((a,b)=>a-b);return {sample:draws.slice(0,24).map((v,i)=>[i+1,v] as [number,number]),q05:sorted[100],q95:sorted[1900],outside:draws.filter(v=>Math.abs(v)>5).length/draws.length};},[prior]);
 return <Widget layout="bottom" hint="En estas unidades de ejemplo se considera una zona de referencia [−5,5]. El prior plano se hace propio al truncarlo a [0,100]; el resultado depende de escala y unidades." onReset={()=>setPrior('regular')} controls={<Segmented label="Prior para τ" value={prior} onChange={setPrior} options={[{value:'uniform',label:'Uniforme [0,100]'},{value:'wide',label:'Half-normal(100)'},{value:'regular',label:'Half-normal(1)'}]}/>} readouts={<><Readout label="Percentil 5" value={num(out.q05,2)}/><Readout label="Percentil 95" value={num(out.q95,2)}/><Readout label="Fuera de [−5,5]" value={num(100*out.outside,1)+' %'}/></>}>
 <LineChart series={[{name:'24 valores predictivos',points:out.sample,color:'var(--viz-1)'}]} x={{label:'Simulación'}} y={{label:'Valor de grupo'}} height={260}/>
 </Widget>;
}
