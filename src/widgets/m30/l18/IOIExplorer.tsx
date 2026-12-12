import {useState} from 'react';
import {Widget, Select, Readout, BarChart, num} from '@/widgets/kit';
import data from './ioi.json';

const groupName=(s:string,en:boolean)=>en?s.split('+').map(x=>({movedoras:'name movers',negativas:'negative',respaldo:'backup',inhibición:'inhibition',duplicado:'duplicate',previo:'previous',inducción:'induction'} as Record<string,string>)[x]??x).join(' + '):s;
/** Compara intervenciones medidas en clases y cabezas de GPT-2. */
export default function IOIExplorer({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [choice,setChoice]=useState('0');
 const i=Number(choice),row=data.rows[i];
 const options=data.rows.map((r,j)=>({value:String(j),label:`${groupName(r.group,en)}: ${r.heads.map(h=>`${h[0]}.${h[1]}`).join(', ')}`}));
 return <Widget layout="bottom" hint={en ? "Choose a head or group. Compare its ablation on the clean input and its patch from the clean to corrupted input." : "Elige una cabeza o un grupo. Compara su ablación en la entrada limpia y su parche desde la entrada limpia a la corrupta."} onReset={()=>setChoice('0')}
 controls={<Select label={en ? "Intervention" : "Intervención"} value={choice} onChange={setChoice} options={options}/>}
 readouts={<><Readout label={en ? "Clean" : "Limpio"} value={num(data.clean,3)}/><Readout label={en ? "Without write" : "Sin escritura"} value={num(row.zero,3)}/><Readout label={en ? "Corrupted" : "Corrupto"} value={num(data.corrupt,3)}/><Readout label={en ? "Exact patch" : "Parche exacto"} value={num(row.patch,3)}/><Readout label={en ? "Exact patch change from corrupted" : "Cambio exacto del parche respecto al corrupto"} value={num(row.patch-data.corrupt,3)}/><Readout label={en ? "Linear estimate of change" : "Estimación lineal del cambio"} value={num(row.attribution,3)}/></>}>
 <div style={{padding:'1rem'}}><p>{en ? "Mean indirect-object minus subject logit difference over four pairs. Ablation removes the output at all positions; patching copies those same outputs between the two inputs." : "Media de diferencia de logits objeto indirecto menos sujeto en cuatro pares. La ablación elimina la salida en todas las posiciones; el parche copia esas mismas salidas entre las dos entradas."}</p>
 <BarChart data={[{label:en?'Clean':'Limpio',value:data.clean},{label:en?'Ablation':'Ablación',value:row.zero},{label:en?'Corrupted':'Corrupto',value:data.corrupt},{label:en?'Patch':'Parche',value:row.patch}]}/>
 </div></Widget>;
}
