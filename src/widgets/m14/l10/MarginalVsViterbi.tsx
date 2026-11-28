import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Readout,LineChart} from '@/widgets/kit';
import {forbiddenModel,forbiddenY,infer,pathLog} from './lib';
import {useWidgetLocale} from '@/widgets/kit/locale';
export default function MarginalVsViterbi({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [eps,setEps]=useState(0),m=forbiddenModel(eps),r=infer(m,forbiddenY),marg=r.gamma.map(a=>a.indexOf(Math.max(...a))),score=pathLog(m,forbiddenY,marg),bad=marg.slice(1).some((v,i)=>m.A[marg[i]][v]===0);
 return <Widget locale={localeOverride} layout="bottom" hint={en?'At zero the direct transition between 1 and 3 is forbidden. Increase its probability and compare the two decisions.':'En cero la transición directa entre 1 y 3 está prohibida. Aumenta su probabilidad y compara las dos decisiones.'} onReset={()=>setEps(0)} controls={<Slider label={en?'Direct transition probability 1 ↔ 3':'Probabilidad de transición directa 1 ↔ 3'} min={0} max={.2} step={.01} value={eps} onChange={setEps}/>} readouts={<><Readout label={en?'Marginal maxima':'Máximos marginales'} value={marg.map(x=>x+1).join(' · ')}/><Readout label={en?'Viterbi path':'Camino Viterbi'} value={r.path.map(x=>x+1).join(' · ')}/><Readout label={en?'Joint log probability of marginal path':'Log conjunta del camino marginal'} value={Number.isFinite(score)?score.toFixed(3):'−∞'}/><Readout label={en?'Marginal path valid':'Camino marginal válido'} value={bad?'no':en?'yes':'sí'}/></>}>
 <LineChart height={250} x={{label:en?'time':'tiempo',domain:[1,7]}} y={{label:en?'smoothed probability':'probabilidad suavizada',domain:[0,1]}} series={[0,1,2].map((j)=>({name:`${en?'State':'Estado'} ${j+1}`,points:r.gamma.map((v,i)=>[i+1,v[j]] as [number,number]),color:['var(--viz-1)','var(--viz-2)','var(--viz-5)'][j]}))}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>{en?'Synthetic three-state HMM and seven binary observations (0, 1, 1, 1, 0, 1, 1). The parameter replaces the direct transition in both directions and renormalizes other entries in those rows. Lines connect discrete times.':'HMM sintético de tres estados y siete observaciones binarias (0, 1, 1, 1, 0, 1, 1). El parámetro sustituye la transición directa en ambas direcciones y renormaliza las otras entradas de esas filas. Las líneas unen tiempos discretos.'}</p>
 </Widget>;
}
