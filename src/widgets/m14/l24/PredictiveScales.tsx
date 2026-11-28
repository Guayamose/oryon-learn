import type { Locale } from '@/lib/i18n';
import {useWidgetLocale} from '@/widgets/kit/locale';
import { useMemo,useState } from 'react';
import { Widget,LineChart,Segmented,Readout,num,rng } from '@/widgets/kit';
type Prior='uniform'|'wide'|'regular';
export default function PredictiveScales({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [prior,setPrior]=useState<Prior>('regular');
 const out=useMemo(()=>{const r=rng(2425),draws=Array.from({length:2000},()=>{const tau=prior==='uniform'?100*r.uniform():Math.abs(r.normal())*(prior==='wide'?100:1);return tau*r.normal();}),sorted=[...draws].sort((a,b)=>a-b);return {sample:draws.slice(0,24).map((v,i)=>[i+1,v] as [number,number]),q05:sorted[100],q95:sorted[1900],outside:draws.filter(v=>Math.abs(v)>5).length/draws.length};},[prior]);
 return <Widget locale={localeOverride} layout="bottom" hint={en?'In these example units, [−5,5] is considered a reference range. The flat prior is made proper by truncation to [0,100]; the result depends on scale and units.':'En estas unidades de ejemplo se considera una zona de referencia [−5,5]. El prior plano se hace propio al truncarlo a [0,100]; el resultado depende de escala y unidades.'} onReset={()=>setPrior('regular')} controls={<Segmented label={en?'Prior for τ':'Prior para τ'} value={prior} onChange={setPrior} options={[{value:'uniform',label:en?'Uniform [0,100]':'Uniforme [0,100]'},{value:'wide',label:'Half-normal(100)'},{value:'regular',label:'Half-normal(1)'}]}/>} readouts={<><Readout label={en?'5th percentile':'Percentil 5'} value={num(out.q05,2)}/><Readout label={en?'95th percentile':'Percentil 95'} value={num(out.q95,2)}/><Readout label={en?'Outside [−5,5]':'Fuera de [−5,5]'} value={num(100*out.outside,1)+' %'}/></>}>
 <LineChart series={[{name:en?'24 predictive values':'24 valores predictivos',points:out.sample,color:'var(--viz-1)'}]} x={{label:en?'Simulation':'Simulación'}} y={{label:en?'Group value':'Valor de grupo'}} height={260}/>
 </Widget>;
}
