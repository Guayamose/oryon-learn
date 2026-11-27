import {useState} from 'react';
import {Widget,Segmented,Slider,LineChart,Readout,num} from '@/widgets/kit';
import {depthResults} from './measured';

export default function DepthWall(){
 const [task,setTask]=useState<'parity'|'permutation'>('parity'),[depth,setDepth]=useState(1);
 const rows=depthResults.filter(r=>r.task===task && r.depth===depth);
 if(!rows.length)return <p>El entrenamiento aún no está disponible.</p>;
 const random=task==='parity'?.5:1/120;
 const data=rows.map(row=>({name:row.mode==='direct'?'Respuesta directa':'Estados intermedios',points:row.rows.map(p=>[p.length,p.accuracy] as [number,number])}));
 const points:[number,number][]=[[8,random],[32,random]];
 return <Widget layout="bottom" hint="La precisión mide solo la respuesta final generada y cada punto usa 128 ejemplos. La línea discontinua es azar uniforme entre los estados posibles; datos finitos no son un teorema de imposibilidad." onReset={()=>{setTask('parity');setDepth(1);}}
 controls={<><Segmented label="Tarea" value={task} onChange={setTask} options={[{value:'parity',label:'Paridad'},{value:'permutation',label:'Permutaciones de S₅'}]}/><Slider label="Capas" min={1} max={8} step={1} value={depth} onChange={setDepth}/></>}
 readouts={<><Readout label="Longitudes entrenadas" value="2–12"/><Readout label="Pasos por modelo" value={String(rows[0].steps)}/><Readout label="Azar uniforme" value={num(random,3)}/></>}>
 <LineChart series={[...data,{name:'Azar uniforme',points,dashed:true}]} x={{label:'Longitud de entrada'}} y={{label:'Exactitud final',domain:[0,1]}} height={250}/>
 </Widget>;
}
