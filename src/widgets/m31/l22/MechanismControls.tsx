import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Toggle, Readout } from '@/widgets/kit';
const options=[{label:'Igualar cómputo y búsquedas',alternative:'Más presupuesto de búsqueda'},{label:'Controlar tasa efectiva',alternative:'Cambio de tasa efectiva'},{label:'Comparar regularización total',alternative:'Cantidad total de decay distinta'}];
export default function MechanismControls({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [checks,setChecks]=useState([false,false,false]);const remaining=options.filter((_,i)=>!checks[i]);
 return <Widget locale={locale} layout="bottom" hint={tr("Ejercicio hipotético: marcar un control no demuestra que se haya ejecutado. Un control real requiere protocolo y resultados.")} onReset={()=>setChecks([false,false,false])} controls={options.map((x,i)=><Toggle key={x.label} label={tr(x.label)} checked={checks[i]} onChange={v=>setChecks(xs=>xs.map((x,j)=>j===i?v:x))}/>)} readouts={<Readout label={tr("Controles propuestos")} value={`${3-remaining.length} / 3`}/>}>
  <p>{""}{tr("Una mejora hipotética podría tener otras explicaciones. Señala los controles que incluirías y especifica cómo ejecutarlos.")}{""}</p>
  <p>{remaining.length?`${en ? "Still uncontrolled in the plan: " : "Aún sin controlar en el plan: "}${remaining.map(x=>tr(x.alternative)).join('; ')}.`:tr("El plan incluye los tres controles propuestos. Aún faltan experimentos y otras explicaciones posibles.")}</p>
 </Widget>;
}
