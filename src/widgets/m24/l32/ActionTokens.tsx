import {useState} from 'react';
import {Widget,Segmented,Readout,Legend} from '@/widgets/kit';
import data from './action-sample.json';
import synthetic from './synthetic-7d.json';
type Method='uniform'|'10'|'30'|'100';
type Dim='0'|'1'|'2'|'3'|'4'|'5'|'6';
type Task='push'|'synthetic';
const metrics:Record<Method,{length:string;error:string;entropy:string}>={uniform:{length:'40',error:'0.00610',entropy:'7.165'},'10':{length:'6.42',error:'0.01671',entropy:'5.330'},'30':{length:'11.25',error:'0.00697',entropy:'5.675'},'100':{length:'18.33',error:'0.00287',entropy:'6.348'}};
export default function ActionTokens(){
 const [method,setMethod]=useState<Method>('30'),[dim,setDim]=useState<Dim>('0'),[task,setTask]=useState<Task>('push');
 const n=Number(dim),target=task==='push'?data.source:synthetic.sample.source,decoded=task==='push'?data[method]:synthetic.sample[method];
 const low=task==='push'?0:-1,high=1;
 const ypos=(v:number)=>210-(v-low)/(high-low)*180;
 const path=(a:number[][])=>a.map((p,i)=>`${i===0?'M':'L'} ${35+i*330/(a.length-1)} ${ypos(p[n])}`).join(' ');
 const selected=task==='push'?metrics[method]:{length:String(synthetic.metrics[method].length),error:synthetic.metrics[method].rmse.toFixed(5),entropy:synthetic.metrics[method].entropy.toFixed(3)};
 const corr=task==='push'?(dim==='0'?'0.994':'0.991'):synthetic.metrics.correlations[n].toFixed(3);
 const dims:Dim[]=task==='push'?['0','1']:['0','1','2','3','4','5','6'];
 return <Widget hint="Push-T: acciones registradas en simulación, 20 pasos a 10 Hz. Siete dimensiones: trayectorias sintéticas de 50 pasos a 50 Hz; no son un robot físico."
 onReset={()=>{setMethod('30');setDim('0');setTask('push')}} controls={<><Segmented label="Trayectoria" value={task} onChange={v=>{setTask(v);setDim('0')}} options={[{value:'push',label:'Push-T simulado'},{value:'synthetic',label:'7D sintética'}]}/><Segmented label="Método / escala DCT" value={method} onChange={setMethod} options={[{value:'uniform',label:'Uniforme'},{value:'10',label:'10'},{value:'30',label:'30'},{value:'100',label:'100'}]}/><Segmented label="Dimensión" value={dim} onChange={setDim} options={dims.map((value,i)=>({value,label:task==='push'?(i===0?'x':'y'):String(i+1)}))}/></>}
 readouts={<><Readout label="Tokens por chunk (media)" value={selected.length}/><Readout label="RMSE normalizada" value={selected.error}/><Readout label="Entropía por símbolo" value={`${selected.entropy} bits`}/><Readout label="Correlación de bins uniformes consecutivos" value={corr}/></>}>
 <Legend items={[{label:'acción original',color:'var(--viz-1)',kind:'line'},{label:'reconstruida',color:'var(--viz-2)',kind:'line'}]}/>
 <svg viewBox="0 0 400 245" role="img" aria-label="Acción original y reconstruida en el tiempo" style={{width:'100%',height:'auto',display:'block'}}>
 {(task==='push'?[0,.5,1]:[-1,0,1]).map(v=><g key={v}><line x1="35" x2="365" y1={ypos(v)} y2={ypos(v)} stroke="var(--viz-grid)"/><text x="7" y={ypos(v)+4} fill="var(--ink-2)" fontSize="11">{v}</text></g>)}
 <path d={path(target)} fill="none" stroke="var(--viz-1)" strokeWidth="2.5"/><path d={path(decoded)} fill="none" stroke="var(--viz-2)" strokeWidth="2" strokeDasharray="5 3"/>
 <text x="165" y="238" fill="var(--ink-2)" fontSize="11">paso de control</text>
 </svg><p style={{padding:'0 1rem',color:'var(--ink-2)'}}>La correlación usa índices uniformes consecutivos de la dimensión elegida en {task==='push'?'12 chunks simulados de dos episodios':'16 chunks sintéticos'} reservados; no se calcula sobre identificadores arbitrarios de BPE. La longitud de símbolos no cuenta bytes ni el coste de transmitir el diccionario.</p>
 </Widget>;
}
