import type { Locale } from '@/lib/i18n';
import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,LineChart} from '@/widgets/kit';
import {innovations} from './lib';
import {useWidgetLocale} from '@/widgets/kit/locale';
export default function InnovationWhiteness({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [logQ,setLogQ]=useState(-2),q=10**logQ,v=useMemo(()=>innovations(q),[q]),n=v.v.length,limit=1.96/Math.sqrt(n),sum=v.nis.reduce((a,b)=>a+b,0),outside=v.nis.filter(x=>x<.0009820691171752583||x>5.023886187314888).length;
 return <Widget locale={localeOverride} layout="bottom" hint={en?'The true process has Q=0.1 and R=1. Change assumed Q and examine residuals and correlations.':'El proceso verdadero tiene Q=0.1 y R=1. Cambia Q supuesto y examina residuos y correlaciones.'} onReset={()=>setLogQ(-2)} controls={<Slider label={en?'log₁₀ assumed Q':'log₁₀ Q supuesto'} min={-3} max={.3} step={.1} value={logQ} onChange={setLogQ}/>} readouts={<><Readout label={en?'Assumed Q':'Q supuesto'} value={q.toFixed(4)}/><Readout label={en?'NIS sum':'Suma NIS'} value={sum.toFixed(2)}/><Readout label={en?'95 % χ² interval with 200 degrees':'Intervalo χ² 95 % con 200 grados'} value={en?'162.73 to 241.06':'162.73 a 241.06'}/><Readout label={en?'Individual NIS outside 95 %':'NIS individuales fuera del 95 %'} value={String(outside)}/></>}>
 <LineChart height={180} x={{label:en?'time':'tiempo'}} y={{label:en?'normalized innovation':'innovación normalizada'}} series={[{name:en?'Innovation':'Innovación',points:v.v.map((x,i)=>[i+1,x] as [number,number]),color:'var(--viz-1)'}]}/>
 <LineChart height={180} x={{label:en?'lag':'retardo'}} y={{label:en?'autocorrelation':'autocorrelación',domain:[-1,1]}} series={[{name:'ACF',points:v.acf.map((x,i)=>[i+1,x] as [number,number]),color:'var(--viz-5)'},{name:en?'±1.96/√200, approximate guide':'±1.96/√200, guía aproximada',points:[[1,limit],[10,limit]],color:'var(--ink-2)',dashed:true},{name:en?'lower limit':'límite inferior',points:[[1,-limit],[10,-limit]],color:'var(--ink-2)',dashed:true}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>{en?'One synthetic 200-step realization, seed 53. χ² limits apply to NIS, not autocorrelation. ACF bands are an approximate guide; multiple simultaneous checks may produce an excursion by chance.':'Una realización sintética de 200 pasos, semilla 53. Los límites χ² corresponden a NIS, no a la autocorrelación. Las bandas de ACF son una guía aproximada; varias comprobaciones simultáneas pueden producir alguna salida por azar.'}</p>
 </Widget>;
}
