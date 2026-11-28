import {useState} from 'react';
import {Widget, Select, Toggle, Readout} from '@/widgets/kit';

type Node='none'|'a'|'b'|'join'|'sum';
const labels:Record<Exclude<Node,'none'>,string>={a:'Leer A',b:'Leer B',join:'Unir',sum:'Sumar'};
const duration:Record<Exclude<Node,'none'>,number>={a:2,b:3,join:2,sum:1};

/** Dos lecturas paralelas, unión y suma; fallo único y reparación determinista. */
export default function PlanDAG({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
 const [fail,setFail]=useState<Node>('a'),[repair,setRepair]=useState(false);
 const failed=fail!=='none';
 let calls=4,time=6;
 if(failed){
  if(repair){calls=5;time=fail==='a'?7:6+duration[fail as Exclude<Node,'none'>];}
  else if(fail==='a'||fail==='b'){calls=2;time=3;}
  else if(fail==='join'){calls=3;time=5;}
  else {calls=4;time=6;}
 }
 const state=(node:Exclude<Node,'none'>)=>{
  if(!failed)return (en ? 'complete' : 'terminada');
  if(repair)return node===fail?(en ? 'retried and complete' : 'repetida y terminada'):(en ? 'complete' : 'terminada');
  if(node===fail)return (en ? 'failed' : 'falló');
  if((fail==='a'||fail==='b')&&(node==='join'||node==='sum'))return (en ? 'blocked' : 'bloqueada');
  if(fail==='join'&&node==='sum')return (en ? 'blocked' : 'bloqueada');
  return (en ? 'complete' : 'terminada');
 };
 return <Widget locale={locale} layout="bottom" hint={en ? "Choose a failure and apply local repair. Reads run in parallel and the retry starts after the failed attempt ends." : "Escoge un fallo y aplica la reparación local. Las lecturas se ejecutan en paralelo y el reintento empieza al terminar el intento fallido."}
  onReset={()=>{setFail('a');setRepair(false)}}
  controls={<><Select label={en ? "Initial failure" : "Fallo inicial"} value={fail} onChange={v=>{setFail(v as Node);setRepair(false)}} options={[
   {value:'none',label:(en ? 'No failure' : 'Sin fallo')},{value:'a',label:(en ? 'Read A' : 'Leer A')},{value:'b',label:(en ? 'Read B' : 'Leer B')},
   {value:'join',label:(en ? 'Join' : 'Unir')},{value:'sum',label:(en ? 'Sum' : 'Sumar')}]}/>
   <Toggle label={en ? "Repair and continue" : "Reparar y continuar"} checked={repair} onChange={setRepair}/></>}
  readouts={<><Readout label={en ? "Calls" : "Llamadas"} value={String(calls)}/><Readout label={en ? "Total time (units)" : "Tiempo total (unidades)"} value={String(time)}/></>}>
  <div style={{padding:'1rem',color:'var(--ink)'}}>
   <p>{en ? "Read A (2) and read B (3) finish in parallel; join (2) requires both reads and sum (1) requires the join." : "Leer A (2) y leer B (3) terminan en paralelo; unir (2) necesita ambas lecturas y sumar (1) necesita la unión."}</p>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(125px,1fr))',gap:'.5rem'}}>
    {(['a','b','join','sum'] as const).map(node=><div key={node} style={{border:'1px solid var(--line)',borderRadius:6,padding:'.6rem',background:'var(--surface-2)'}}>
     <strong>{en ? ({a:"Read A",b:"Read B",join:"Join",sum:"Sum"} as Record<Exclude<Node,"none">,string>)[node] : labels[node]}</strong><br/>{state(node)}</div>)}
   </div>
   <p>{en ? "Dependencies: A and B → join → sum. After a failure, one local retry succeeds by construction; earlier results do not change." : "Dependencias: A y B → unir → sumar. Si hay un fallo, una sola repetición local tiene éxito por construcción; los resultados anteriores no cambian."}</p>
  </div>
 </Widget>;
}
