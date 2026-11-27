import {useState} from 'react';
import {Widget,Segmented,LineChart,Readout} from '@/widgets/kit';
import {algorithms} from './measured';

export default function LengthLab(){
 const [task,setTask]=useState<'copy'|'addition'>('copy'),[metric,setMetric]=useState<'exact'|'token'>('exact');
 const rows=algorithms.filter(x=>x.task===task);
 if(!rows.length)return <p>El experimento aún no está disponible.</p>;
 const labels:Record<string,string>={absolute:'Absoluta',rope:'RoPE',alibi:'ALiBi',nope:'Sin posición'};
 return <Widget layout="bottom" hint="Generación voraz, incluida la terminación EOS. Cada punto usa 32 ejemplos; estos resultados no garantizan extrapolación ilimitada." onReset={()=>{setTask('copy');setMetric('exact');}}
 controls={<><Segmented label="Tarea" value={task} onChange={setTask} options={[{value:'copy',label:'Copia'},{value:'addition',label:'Suma binaria'}]}/><Segmented label="Métrica" value={metric} onChange={setMetric} options={[{value:'exact',label:'Secuencia completa'},{value:'token',label:'Por token'}]}/></>}
 readouts={<><Readout label="Longitudes de entrenamiento" value="4–20"/><Readout label="Semilla y pasos" value={`51 · ${rows[0].steps}`}/></>}>
 <LineChart series={rows.map(x=>({name:labels[x.mode],points:x.metrics.map(m=>[m.n,metric==='exact'?m.exact:m.token_accuracy] as [number,number])}))} x={{label:'Longitud de entrada'}} y={{label:metric==='exact'?'Secuencias exactas':'Precisión por token',domain:[0,1]}} height={250}/>
 </Widget>;
}
