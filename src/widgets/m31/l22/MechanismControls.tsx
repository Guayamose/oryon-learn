import { useState } from 'react';
import { Widget, Toggle, Readout } from '@/widgets/kit';
const options=[{label:'Igualar cómputo y búsquedas',alternative:'Más presupuesto de búsqueda'},{label:'Controlar tasa efectiva',alternative:'Cambio de tasa efectiva'},{label:'Comparar regularización total',alternative:'Cantidad total de decay distinta'}];
export default function MechanismControls(){
 const [checks,setChecks]=useState([false,false,false]);const remaining=options.filter((_,i)=>!checks[i]);
 return <Widget layout="bottom" hint="Ejercicio hipotético: marcar un control no demuestra que se haya ejecutado. Un control real requiere protocolo y resultados." onReset={()=>setChecks([false,false,false])} controls={options.map((x,i)=><Toggle key={x.label} label={x.label} checked={checks[i]} onChange={v=>setChecks(xs=>xs.map((x,j)=>j===i?v:x))}/>)} readouts={<Readout label="Controles propuestos" value={`${3-remaining.length} / 3`}/>}>
  <p>Una mejora hipotética podría tener otras explicaciones. Señala los controles que incluirías y especifica cómo ejecutarlos.</p>
  <p>{remaining.length?`Aún sin controlar en el plan: ${remaining.map(x=>x.alternative).join('; ')}.`:'El plan incluye los tres controles propuestos. Aún faltan experimentos y otras explicaciones posibles.'}</p>
 </Widget>;
}
