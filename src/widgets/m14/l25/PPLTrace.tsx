import type { Locale } from '@/lib/i18n';
import {useWidgetLocale} from '@/widgets/kit/locale';
import { useState } from 'react';
import { Widget,Segmented,Readout,num } from '@/widgets/kit';
import data from './trace_results.json';
type Mode='simulate'|'condition'|'substitute';
export default function PPLTrace({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [mode,setMode]=useState<Mode>('simulate'),s=data[mode];
 return <Widget locale={localeOverride} layout="bottom" hint={en?'The trace comes from mini_ppl.py with seed 9. Conditioning fixes the observed site but does not itself perform posterior inference.':'La traza procede de mini_ppl.py con semilla 9. Condicionar fija el sitio observado pero no realiza inferencia posterior por sí solo.'} onReset={()=>setMode('simulate')} controls={<Segmented label={en?'Handlers':'Manejadores'} value={mode} onChange={setMode} options={[{value:'simulate',label:en?'Simulate':'Simular'},{value:'condition',label:en?'Condition y':'Condicionar y'},{value:'substitute',label:en?'Condition y + substitute μ':'Condicionar y + sustituir μ'}]}/>} readouts={<><Readout label={en?'Joint log density':'Log conjunta'} value={num(s.mu.log_prob+s.y.log_prob,3)}/><Readout label={en?'y observed':'y observado'} value={s.y.observed?(en?'Yes':'Sí'):'No'}/></>}>
 <div style={{display:'flex',alignItems:'center',justifyContent:'center',gap:'1rem',flexWrap:'wrap',padding:'1rem',color:'var(--ink)'}}><div style={{border:'1px solid var(--viz-1)',borderRadius:'.5rem',padding:'.8rem'}}>μ ~ Normal(0,1)<br/><strong>μ = {num(s.mu.value,3)}</strong></div><div aria-hidden="true" style={{fontSize:'1.5rem'}}>→</div><div style={{border:'1px solid var(--viz-2)',borderRadius:'.5rem',padding:'.8rem'}}>{en?'Plate of 3 observations':'Placa de 3 observaciones'}<br/>y ~ Normal(μ,1)<br/><strong>y = [{s.y.value.map(v=>num(v,2)).join(', ')}]</strong></div></div>
 </Widget>;
}
