import { useState } from 'react';
import { Widget, Toggle, Readout } from '@/widgets/kit';
const defects=['Baseline sin búsqueda comparable','Una sola semilla','Referencia no verificada','Mecanismo sin control'];
export default function AuditPaper(){const [marked,setMarked]=useState([false,false,false,false]);const [reveal,setReveal]=useState(false);return <Widget layout="bottom" hint="Caso artificial con cuatro defectos plantados. La lista no sustituye leer datos, código y fuentes." onReset={()=>{setMarked([false,false,false,false]);setReveal(false);}} controls={defects.map((x,i)=><Toggle key={x} label={x} checked={marked[i]} onChange={v=>setMarked(a=>a.map((x,j)=>i===j?v:x))}/>)} readouts={<Readout label="Señalados" value={`${marked.filter(Boolean).length} / 4`}/> }>
 <p><strong>Mini paper ficticio:</strong> «Nuestro método gana a la baseline. Ajustamos 20 configuraciones del nuevo método y usamos los valores por defecto de la baseline. Ejecutamos una semilla. Citamos “Unicorn Optimizer, 2030” sin enlace ni identificador. La ganancia demuestra que el mecanismo X causa la mejora, sin ablación».</p>
 <button type="button" onClick={()=>setReveal(!reveal)}>{reveal?'Ocultar comprobación':'Comparar con defectos plantados'}</button>
 {reveal&&<p>Defectos plantados: {defects.join('; ')}. Has marcado {marked.filter(Boolean).length}. La referencia es ficticia en este ejercicio, no una búsqueda bibliográfica real.</p>}
 </Widget>;}
