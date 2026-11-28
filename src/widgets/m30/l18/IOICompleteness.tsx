import {useState} from 'react';
import {Widget, Select, Readout, BarChart, num} from '@/widgets/kit';
import data from './complement.json';

const groupName=(s:string,en:boolean)=>en?s.split('+').map(x=>({movedoras:'name movers',negativas:'negative',respaldo:'backup',inhibición:'inhibition',duplicado:'duplicate',previo:'previous',inducción:'induction'} as Record<string,string>)[x]??x).join(' + '):s;
/** Contrasta un grupo aislado con su complemento bajo la misma ablación. */
export default function IOICompleteness({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [i,setI]=useState('0'),r=data.rows[Number(i)];
 return <Widget layout="bottom" hint={en ? "Select a group and compare the two interventions; values may fall outside zero to one." : "Selecciona un grupo y compara las dos intervenciones; los valores pueden salir del intervalo de cero a uno."} onReset={()=>setI('0')}
 controls={<Select label={en ? "Candidate group" : "Grupo candidato"} value={i} onChange={setI} options={data.rows.map((x,j)=>({value:String(j),label:groupName(x.group,en)}))}/>}
 readouts={<><Readout label={en ? "Normalized faithfulness" : "Fidelidad normalizada"} value={num(r.faithfulness,3)}/><Readout label={en ? "Normalized completeness" : "Completitud normalizada"} value={num(r.completeness,3)}/><Readout label={en ? "Ablated baseline" : "Referencia ablacionada"} value={num(data.baseline,3)}/></>}>
 <div style={{padding:'1rem'}}><p>{en ? "Faithfulness retains only the group among the seven studied. Completeness compares its complement, which retains the others. The rest of the model remains active in both interventions." : "Fidelidad conserva solo el grupo entre los siete estudiados. Completitud compara el complemento, que conserva los demás. El resto del modelo permanece activo en ambas intervenciones."}</p>
 <BarChart data={[{label:en?'Faithfulness':'Fidelidad',value:r.faithfulness},{label:en?'Completeness':'Completitud',value:r.completeness}]}/></div></Widget>;
}
