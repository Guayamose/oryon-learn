import {useState} from 'react';
import {Widget,Segmented,Readout,Legend} from '@/widgets/kit';
import data from './action-sample.json';
import synthetic from './synthetic-7d.json';
type Method='uniform'|'10'|'30'|'100';
type Dim='0'|'1'|'2'|'3'|'4'|'5'|'6';
type Task='push'|'synthetic';
const metrics:Record<Method,{length:string;error:string;entropy:string}>={uniform:{length:'40',error:'0.00610',entropy:'7.165'},'10':{length:'6.42',error:'0.01671',entropy:'5.330'},'30':{length:'11.25',error:'0.00697',entropy:'5.675'},'100':{length:'18.33',error:'0.00287',entropy:'6.348'}};
export default function ActionTokens({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const english = locale === 'en';
 const [method,setMethod]=useState<Method>('30'),[dim,setDim]=useState<Dim>('0'),[task,setTask]=useState<Task>('push');
 const n=Number(dim),target=task==='push'?data.source:synthetic.sample.source,decoded=task==='push'?data[method]:synthetic.sample[method];
 const low=task==='push'?0:-1,high=1;
 const ypos=(v:number)=>210-(v-low)/(high-low)*180;
 const path=(a:number[][])=>a.map((p,i)=>`${i===0?'M':'L'} ${35+i*330/(a.length-1)} ${ypos(p[n])}`).join(' ');
 const selected=task==='push'?metrics[method]:{length:String(synthetic.metrics[method].length),error:synthetic.metrics[method].rmse.toFixed(5),entropy:synthetic.metrics[method].entropy.toFixed(3)};
 const corr=task==='push'?(dim==='0'?'0.994':'0.991'):synthetic.metrics.correlations[n].toFixed(3);
 const dims:Dim[]=task==='push'?['0','1']:['0','1','2','3','4','5','6'];
 return <Widget hint={english ? "Push-T: simulated recorded actions, 20 steps at 10 Hz. Seven dimensions: synthetic 50-step trajectories at 50 Hz; these are not a physical robot." : "Push-T: acciones registradas en simulación, 20 pasos a 10 Hz. Siete dimensiones: trayectorias sintéticas de 50 pasos a 50 Hz; no son un robot físico."}
 onReset={()=>{setMethod('30');setDim('0');setTask('push')}} controls={<><Segmented label={english ? "Trajectory" : "Trayectoria"} value={task} onChange={v=>{setTask(v);setDim('0')}} options={[{value:'push',label:(english ? 'Simulated Push-T' : 'Push-T simulado')},{value:'synthetic',label:(english ? 'Synthetic 7D' : '7D sintética')}]}/><Segmented label={english ? "Method / DCT scale" : "Método / escala DCT"} value={method} onChange={setMethod} options={[{value:'uniform',label:(english ? 'Uniform' : 'Uniforme')},{value:'10',label:'10'},{value:'30',label:'30'},{value:'100',label:'100'}]}/><Segmented label={english ? "Dimension" : "Dimensión"} value={dim} onChange={setDim} options={dims.map((value,i)=>({value,label:task==='push'?(i===0?'x':'y'):String(i+1)}))}/></>}
 readouts={<><Readout label={english ? "Tokens per chunk (mean)" : "Tokens por chunk (media)"} value={selected.length}/><Readout label={english ? "Normalized RMSE" : "RMSE normalizada"} value={selected.error}/><Readout label={english ? "Entropy per symbol" : "Entropía por símbolo"} value={`${selected.entropy} bits`}/><Readout label={english ? "Consecutive uniform-bin correlation" : "Correlación de bins uniformes consecutivos"} value={corr}/></>}>
 <Legend items={[{label:(english ? 'original action' : 'acción original'),color:'var(--viz-1)',kind:'line'},{label:(english ? 'reconstructed' : 'reconstruida'),color:'var(--viz-2)',kind:'line'}]}/>
 <svg viewBox="0 0 400 245" role="img" aria-label={english ? "Original and reconstructed action over time" : "Acción original y reconstruida en el tiempo"} style={{width:'100%',height:'auto',display:'block'}}>
 {(task==='push'?[0,.5,1]:[-1,0,1]).map(v=><g key={v}><line x1="35" x2="365" y1={ypos(v)} y2={ypos(v)} stroke="var(--viz-grid)"/><text x="7" y={ypos(v)+4} fill="var(--ink-2)" fontSize="11">{v}</text></g>)}
 <path d={path(target)} fill="none" stroke="var(--viz-1)" strokeWidth="2.5"/><path d={path(decoded)} fill="none" stroke="var(--viz-2)" strokeWidth="2" strokeDasharray="5 3"/>
 <text x="165" y="238" fill="var(--ink-2)" fontSize="11">{english ? "control step" : "paso de control"}</text>
 </svg><p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{english ? "Correlation uses consecutive uniform indices of the chosen dimension in " : "La correlación usa índices uniformes consecutivos de la dimensión elegida en "}{task==='push'?(english ? "12 simulated chunks from two episodes" : "12 chunks simulados de dos episodios"):(english ? "16 synthetic chunks" : "16 chunks sintéticos")}{english ? " held out; it is not computed over arbitrary BPE identifiers. Symbol length excludes bytes and dictionary transmission cost." : " reservados; no se calcula sobre identificadores arbitrarios de BPE. La longitud de símbolos no cuenta bytes ni el coste de transmitir el diccionario."}</p>
 </Widget>;
}
