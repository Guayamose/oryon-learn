import {useState} from 'react';
import {Widget, Select, Readout, BarChart, num} from '@/widgets/kit';
import data from './complement.json';

/** Contrasta un grupo aislado con su complemento bajo la misma ablación. */
export default function IOICompleteness(){
 const [i,setI]=useState('0'),r=data.rows[Number(i)];
 return <Widget layout="bottom" hint="Selecciona un grupo y compara las dos intervenciones; los valores pueden salir del intervalo de cero a uno." onReset={()=>setI('0')}
 controls={<Select label="Grupo candidato" value={i} onChange={setI} options={data.rows.map((x,j)=>({value:String(j),label:x.group}))}/>}
 readouts={<><Readout label="Fidelidad normalizada" value={num(r.faithfulness,3)}/><Readout label="Completitud normalizada" value={num(r.completeness,3)}/><Readout label="Referencia ablacionada" value={num(data.baseline,3)}/></>}>
 <div style={{padding:'1rem'}}><p>Fidelidad conserva solo el grupo entre los siete estudiados. Completitud compara el complemento, que conserva los demás. El resto del modelo permanece activo en ambas intervenciones.</p>
 <BarChart data={[{label:'Fidelidad',value:r.faithfulness},{label:'Completitud',value:r.completeness}]}/></div></Widget>;
}
