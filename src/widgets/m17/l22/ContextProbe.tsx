import {useState} from 'react';
import {Widget,Segmented,LineChart,Readout,num} from '@/widgets/kit';
import data from './context-recorded.json';

export default function ContextProbe(){
 const [mode,setMode]=useState('shuffle'),[view,setView]=useState('one');const field=mode as 'shuffle'|'replace'|'drop';
 const series=[{name:'barajar',color:'var(--viz-1)',points:data.rows.map(r=>[r.distance,r.shuffle] as [number,number])},{name:'sustituir',color:'var(--viz-2)',points:data.rows.map(r=>[r.distance,r.replace] as [number,number])},{name:'eliminar',color:'var(--viz-3)',points:data.rows.map(r=>[r.distance,r.drop] as [number,number])}];
 const first=data.rows[0][field],last=data.rows[data.rows.length-1][field];
 return <Widget layout="bottom" hint="Los 128 objetivos son los mismos en todas las condiciones. El prefijo anterior a los últimos d tokens se perturba; el modelo y el objetivo no cambian." onReset={()=>{setMode('shuffle');setView('one')}}
  controls={<><Segmented label="Intervención" value={mode} onChange={setMode} options={[{value:'shuffle',label:'Barajar'},{value:'replace',label:'Sustituir'},{value:'drop',label:'Eliminar'}]}/><Segmented label="Escala de la gráfica" value={view} onChange={setView} options={[{value:'one',label:'Seleccionada'},{value:'all',label:'Todas'}]}/></>}
  readouts={<><Readout label="Δ NLL con d=1" value={num(first,4)}/><Readout label="Δ NLL con d=128" value={num(last,4)}/><Readout label="NLL original" value={num(data.base_nll,4)}/></>}>
  <div style={{padding:'1rem'}}><LineChart height={220} x={{label:'tokens recientes conservados d'}} y={{label:'Δ NLL'}} series={view==='all'?series:[series[['shuffle','replace','drop'].indexOf(mode)]]}/><p>El eje vertical muestra el cambio medio de NLL en nats; la escala se ajusta a las curvas visibles. Barajar preserva el multiconjunto de palabras lejanas; sustituir las toma del entrenamiento y eliminar reinicia el estado sobre el sufijo. Las diferencias pueden ser negativas en una muestra finita. En d=128 no se modifica el contexto.</p></div>
 </Widget>;
}
