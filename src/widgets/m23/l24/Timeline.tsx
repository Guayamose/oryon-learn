import {useState} from 'react';
import {Widget,Select,Slider,Readout,LineChart,num} from '@/widgets/kit';

type Policy='todo'|'ventana'|'resumen'|'mascara';
const block=(name:string,n:number)=>Array.from({length:n},(_,i)=>`${name}:${i}`);
const system=block('sistema',100);
function prompt(policy:Policy,step:number,period:number){
  let content=[...system],start=1;
  if(policy==='ventana')start=Math.max(1,step-4);
  if(policy==='resumen'){
    const cut=Math.floor((step-1)/period)*period;
    if(cut){content.push(...block(`resumen-${cut}`,200));start=cut+1;}
  }
  for(let i=start;i<=step;i++){
    content.push(...block(`accion-${i}`,120));
    content.push(...block(policy==='mascara'&&i<=step-3?`oculta-${i}`:`observacion-${i}`,policy==='mascara'&&i<=step-3?16:900));
  }
  return content;
}
function simulate(policy:Policy,steps:number,period:number){
  let previous:string[]=[],plain=0,cached=0;
  const points:{step:number;size:number;plain:number;cached:number;prefix:number;invalidated:boolean}[]=[];
  for(let step=1;step<=steps;step++){
    const current=prompt(policy,step,period);let prefix=0;
    while(prefix<previous.length&&prefix<current.length&&previous[prefix]===current[prefix])prefix++;
    plain+=current.length;cached+=current.length-prefix;
    points.push({step,size:current.length,plain,cached,prefix,invalidated:step>1&&prefix<previous.length});previous=current;
  }
  return points;
}
/** Modelo de tokens y éxito observado en el laboratorio ReAct de tres tareas. */
export default function Timeline({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [policy,setPolicy]=useState('todo'),[steps,setSteps]=useState(12),[period,setPeriod]=useState(5);
  const rows=simulate(policy as Policy,steps,period),last=rows[rows.length-1];
  const counts={sistema:0,accion:0,observacion:0,resumen:0};
  for(const token of prompt(policy as Policy,steps,period)){
    if(token.startsWith('sistema:'))counts.sistema++;
    else if(token.startsWith('accion-'))counts.accion++;
    else if(token.startsWith('resumen-'))counts.resumen++;
    else counts.observacion++;
  }
  return <Widget locale={locale} layout="bottom" hint={en ? "The curve models tokens and ideal caching. Displayed success comes from the local experiment, not the simulation." : "La curva es un modelo de tokens y caché ideal. El éxito mostrado procede del experimento local, no de la simulación."} onReset={()=>{setPolicy('todo');setSteps(12);setPeriod(5);}}
    controls={<><Select label={en ? "Policy" : "Política"} value={policy} onChange={setPolicy} options={[{value:'todo',label:(en ? 'All' : 'Todo')},{value:'ventana',label:(en ? 'Last five steps' : 'Últimos cinco pasos')},{value:'resumen',label:(en ? 'Periodic summary' : 'Resumen periódico')},{value:'mascara',label:(en ? 'Mask old observations' : 'Enmascarar observaciones antiguas')}]}/><Slider label={en ? "Steps" : "Pasos"} value={steps} min={1} max={30} step={1} onChange={setSteps}/>{policy==='resumen'&&<Slider label={en ? "Summary period" : "Periodo del resumen"} value={period} min={2} max={10} step={1} onChange={setPeriod}/>}</>}
    readouts={<><Readout label={en ? "Current context" : "Contexto actual"} value={String(last.size)}/><Readout label={en ? "System / actions / observations / summary" : "Sistema / acciones / observaciones / resumen"} value={`${counts.sistema} / ${counts.accion} / ${counts.observacion} / ${counts.resumen}`}/><Readout label={en ? "Reused prefix" : "Prefijo reutilizado"} value={String(last.prefix)}/><Readout label={en ? "Prefill without / with cache" : "Prefill sin / con caché"} value={`${plainFormat(last.plain)} / ${plainFormat(last.cached)}`}/><Readout label={en ? "Prefix invalidated" : "Prefijo invalidado"} value={last.invalidated?(en ? 'yes' : 'sí'):'no'}/><Readout label={en ? "Measured success: three tasks" : "Éxito medido: tres tareas"} value="0/3"/></>}>
    <LineChart series={[{name:(en ? 'Without cache' : 'Sin caché'),points:rows.map(r=>[r.step,r.plain])},{name:(en ? 'Ideal prefix' : 'Prefijo ideal'),dashed:true,points:rows.map(r=>[r.step,r.cached])}]} x={{label:(en ? 'Step' : 'Paso'),domain:[1,30]}} y={{label:(en ? 'Cumulative tokens' : 'Tokens acumulados'),domain:[0,Math.max(1000,last.plain*1.05)]}} height={260}/>
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{en ? "Each step adds 120 action and 900 observation tokens; the system uses 100. The simulated summary uses 200 and replaces prior steps. The mask uses 16. The 0/3 result is from the local 0.5B FP16 agent: all four policies failed all three tasks, a sample too small to generalize. Curve sizes are illustrative assumptions." : "Cada paso añade 120 tokens de acción y 900 de observación; el sistema ocupa 100. El resumen simulado ocupa 200 y sustituye los pasos anteriores. La máscara ocupa 16. El resultado 0/3 procede del agente local de 0.5B FP16: las cuatro políticas fallaron en las tres tareas, una muestra demasiado pequeña para generalizar. Los tamaños de la curva son hipótesis ilustrativas."}</p>
  </Widget>;
}
function plainFormat(n:number){return num(n,0);}
