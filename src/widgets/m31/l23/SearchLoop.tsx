import { useMemo, useState } from 'react';
import { Widget, Toggle, Readout, BarChart } from '@/widgets/kit';
const train=[[.2,.5,.9,.5,.2,.3,.3,.2,.5,.7,.8,.9,.3,.3],[.4,.4,.9,.4,.6,.4,.1,.2,.5,.6,.4,.7,.1,.6],[.3,.3,.3,.6,.8,.7,.9,.2,.6,.4,.8,.1,.8,.4]];
const hold=[[.2,.6,.2,.4,.5,.7,.5,.2,.3,.3,.4,.1,.1,.4],[.45,.45,.55,.55,.2,.2,.6],[.8,.1,.1,.35,.65,.4,.6]];
const names=['Primero que cabe','Mayor espacio restante','Menor espacio restante'];
function pack(xs:number[],method:number){const bins:number[]=[];for(const x of xs){const valid=bins.map((r,i)=>({r,i})).filter(b=>b.r+1e-10>=x);if(!valid.length){bins.push(1-x);continue;}const chosen=method===0?valid[0]:valid.reduce((a,b)=>method===1?(a.r>=b.r?a:b):(a.r<=b.r?a:b));bins[chosen.i]-=x;}return bins.length;}
function mean(method:number,sets:number[][]){return sets.reduce((s,x)=>s+pack(x,method)-Math.ceil(x.reduce((a,b)=>a+b,0)-1e-10),0)/sets.length;}
export default function SearchLoop(){const [phase,setPhase]=useState(0),[varied,setVaried]=useState(false);const sets=varied?train:[train[0]];
 const best=useMemo(()=>[0,1,2].reduce((a,b)=>mean(b,sets)<mean(a,sets)?b:a,0),[varied]);
 return <Widget layout="bottom" hint="Miniatura determinista con tres heurísticas fijas y dos conjuntos; no usa un LLM ni replica el algoritmo de FunSearch." onReset={()=>{setPhase(0);setVaried(false);}} controls={<Toggle label="Usar tres instancias de selección" checked={varied} onChange={setVaried}/>} readouts={<Readout label="Etapa" value={`${phase+1} / 4`}/> }>
  <p>{['1. Dos grupos simbólicos contienen candidatos iniciales.','2. Una mutación simulada añade otra regla fija.','3. Evaluamos exceso sobre una o tres instancias.','4. Seleccionamos por entrenamiento y examinamos la reserva.'][phase]}</p>
  {phase===0&&<p>Isla A: primero que cabe; isla B: menor espacio restante. Son grupos ilustrativos de una sola iteración.</p>}
  {phase===1&&<p>La regla añadida prefiere el contenedor con mayor espacio restante. Los tres candidatos son fijos, no propuestas de un modelo.</p>}
  {phase===2&&<p>{names.map((name,i)=>`${name}: ${mean(i,sets).toFixed(3)}`).join('; ')} contenedores de exceso medio frente a la cota.</p>}
  <button type="button" onClick={()=>setPhase((phase+1)%4)}>Siguiente etapa</button>
  {phase===3&&<><p>Elegida por entrenamiento: {names[best]}. La reserva es didáctica; si la consultas repetidamente para elegir, deja de ser independiente.</p><BarChart data={[{label:'Selección',value:mean(best,sets)},{label:'Reserva',value:mean(best,hold)}]} y={{label:'Exceso medio frente a cota'}}/></>}
 </Widget>;
}
