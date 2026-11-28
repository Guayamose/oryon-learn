import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Toggle, Readout } from '@/widgets/kit';
const defects=['Baseline sin búsqueda comparable','Una sola semilla','Referencia no verificada','Mecanismo sin control'];
export default function AuditPaper({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
const [marked,setMarked]=useState([false,false,false,false]);const [reveal,setReveal]=useState(false);return <Widget locale={locale} layout="bottom" hint={tr("Caso artificial con cuatro defectos plantados. La lista no sustituye leer datos, código y fuentes.")} onReset={()=>{setMarked([false,false,false,false]);setReveal(false);}} controls={defects.map((x,i)=><Toggle key={x} label={tr(x)} checked={marked[i]} onChange={v=>setMarked(a=>a.map((x,j)=>i===j?v:x))}/>)} readouts={<Readout label={tr("Señalados")} value={`${marked.filter(Boolean).length} / 4`}/> }>
 <p><strong>{""}{tr("Mini paper ficticio:")}{""}</strong> {" "}{tr("«Nuestro método gana a la baseline. Ajustamos 20 configuraciones del nuevo método y usamos los valores por defecto de la baseline. Ejecutamos una semilla. Citamos “Unicorn Optimizer, 2030” sin enlace ni identificador. La ganancia demuestra que el mecanismo X causa la mejora, sin ablación».")}{""}</p>
 <button type="button" onClick={()=>setReveal(!reveal)}>{reveal?tr("Ocultar comprobación"):tr("Comparar con defectos plantados")}</button>
 {reveal&&<p>{""}{tr("Defectos plantados:")}{" "}{defects.map(tr).join('; ')}{""}{tr(". Has marcado")}{" "}{marked.filter(Boolean).length}{""}{tr(". La referencia es ficticia en este ejercicio, no una búsqueda bibliográfica real.")}{""}</p>}
 </Widget>;}
