import {useState} from 'react';
import {Widget,Select,Readout,num} from '@/widgets/kit';
import {userData} from './userData';

export default function UserNoise({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
 const [condition,setCondition]=useState('7B-0.8'),[task,setTask]=useState('0');
 const run=userData.find(r=>r.name===condition)!,item=run.tasks[Number(task)];
 return <Widget locale={locale} layout="bottom" hint={en ? "Synthetic users and two agent responses per user; a small sample of simple tasks." : "Usuarios sintéticos y dos respuestas del agente por usuario; una muestra pequeña de tareas sencillas."} onReset={()=>{setCondition('7B-0.8');setTask('0');}}
 controls={<><Select label={en ? "Simulator and temperature" : "Simulador y temperatura"} value={condition} onChange={setCondition} options={userData.map(r=>({value:r.name,label:r.name.replace('-', en ? ', temperature ' : ', temperatura ')}))}/><Select label={en ? "Task" : "Tarea"} value={task} onChange={setTask} options={Array.from({length:10},(_,i)=>({value:String(i),label:String(i+1)}))}/></>}
 readouts={<><Readout label={en ? "Condition success" : "Éxito de la condición"} value={num(run.summary.success,3)}/><Readout label={en ? "Between-user variance" : "Varianza entre usuarios"} value={num(run.summary.user_variance_unclipped,3)}/><Readout label={en ? "Residual variance" : "Varianza residual"} value={num(run.summary.agent_residual_variance,3)}/></>}>
 <div style={{padding:'1rem',color:'var(--ink)'}}><p><strong>{en ? "Requested field:" : "Dato pedido:"}</strong> {item.field}. <strong>{en ? "Synthetic profile value:" : "Valor del perfil sintético:"}</strong> {item.secret}.</p>
 {item.draws.map((draw,i)=><section key={i}><p><strong>{en ? "User" : "Usuario"} {i+1}:</strong> {draw.user}</p><ul>{draw.answers.map((a,j)=><li key={j}>{en ? "Agent" : "Agente"} {j+1}: {a} ({draw.successes[j]?(en ? 'success' : 'acierto'):(en ? 'failure' : 'fallo')})</li>)}</ul></section>)}
 <p>{en ? "The method-of-moments estimate averages between-user and within-user squares over ten tasks. With two replicates the between-user component may be negative and is shown unclipped. It does not separate user–agent interaction or estimate variation among real people." : "La estimación por momentos promedia los cuadrados entre usuarios y dentro de cada usuario en las diez tareas. Con dos réplicas puede dar un componente entre usuarios negativo: se muestra sin recortar. No separa la interacción usuario-agente ni estima la variación de personas reales."}</p></div>
 </Widget>;
}
