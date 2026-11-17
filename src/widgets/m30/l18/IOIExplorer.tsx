import {useState} from 'react';
import {Widget, Select, Readout, BarChart, num} from '@/widgets/kit';
import data from './ioi.json';

/** Compara intervenciones medidas en clases y cabezas de GPT-2. */
export default function IOIExplorer(){
 const [choice,setChoice]=useState('0');
 const i=Number(choice),row=data.rows[i];
 const options=data.rows.map((r,j)=>({value:String(j),label:`${r.group}: ${r.heads.map(h=>`${h[0]}.${h[1]}`).join(', ')}`}));
 return <Widget layout="bottom" hint="Elige una cabeza o un grupo. Compara su ablación en la entrada limpia y su parche desde la entrada limpia a la corrupta." onReset={()=>setChoice('0')}
 controls={<Select label="Intervención" value={choice} onChange={setChoice} options={options}/>}
 readouts={<><Readout label="Limpio" value={num(data.clean,3)}/><Readout label="Sin escritura" value={num(row.zero,3)}/><Readout label="Corrupto" value={num(data.corrupt,3)}/><Readout label="Parche exacto" value={num(row.patch,3)}/><Readout label="Estimación lineal del cambio" value={num(row.attribution,3)}/></>}>
 <div style={{padding:'1rem'}}><p>Media de diferencia de logits objeto indirecto menos sujeto en cuatro pares. La ablación elimina la salida en todas las posiciones; el parche copia esas mismas salidas entre las dos entradas.</p>
 <BarChart data={[{label:'Limpio',value:data.clean},{label:'Ablación',value:row.zero},{label:'Corrupto',value:data.corrupt},{label:'Parche',value:row.patch}]}/>
 </div></Widget>;
}
