import {useState} from 'react';
import {Widget,Select,Readout,num} from '@/widgets/kit';
import {userData} from './userData';

export default function UserNoise(){
 const [condition,setCondition]=useState('7B-0.8'),[task,setTask]=useState('0');
 const run=userData.find(r=>r.name===condition)!,item=run.tasks[Number(task)];
 return <Widget layout="bottom" hint="Usuarios sintéticos y dos respuestas del agente por usuario; una muestra pequeña de tareas sencillas." onReset={()=>{setCondition('7B-0.8');setTask('0');}}
 controls={<><Select label="Simulador y temperatura" value={condition} onChange={setCondition} options={userData.map(r=>({value:r.name,label:r.name.replace('-',', temperatura ')}))}/><Select label="Tarea" value={task} onChange={setTask} options={Array.from({length:10},(_,i)=>({value:String(i),label:String(i+1)}))}/></>}
 readouts={<><Readout label="Éxito de la condición" value={num(run.summary.success,3)}/><Readout label="Varianza entre usuarios" value={num(run.summary.user_variance_unclipped,3)}/><Readout label="Varianza residual" value={num(run.summary.agent_residual_variance,3)}/></>}>
 <div style={{padding:'1rem',color:'var(--ink)'}}><p><strong>Dato pedido:</strong> {item.field}. <strong>Valor del perfil sintético:</strong> {item.secret}.</p>
 {item.draws.map((draw,i)=><section key={i}><p><strong>Usuario {i+1}:</strong> {draw.user}</p><ul>{draw.answers.map((a,j)=><li key={j}>Agente {j+1}: {a} ({draw.successes[j]?'acierto':'fallo'})</li>)}</ul></section>)}
 <p>La estimación por momentos promedia los cuadrados entre usuarios y dentro de cada usuario en las diez tareas. Con dos réplicas puede dar un componente entre usuarios negativo: se muestra sin recortar. No separa la interacción usuario-agente ni estima la variación de personas reales.</p></div>
 </Widget>;
}
