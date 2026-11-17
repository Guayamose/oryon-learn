import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Slider, Toggle, Readout, rng, pct, num, type Vec2 } from '@/widgets/kit';

/** Señal observada actual contiene deliberadamente innovación del mismo mes; solo el rezago es admisible. */
export default function SortBuilder() {
  const [groups,setGroups]=useState(5),[weighted,setWeighted]=useState(true),[exclude,setExclude]=useState(true),[lagged,setLagged]=useState(true);
  const data=useMemo(()=>{
    const g=rng(28081), n=90, t=121, size=Array.from({length:n},()=>Math.exp(g.normal()));
    let state=Array.from({length:n},()=>g.normal());
    const signals:number[][]=[],returns:number[][]=[];
    for(let j=0;j<t;j++){
      const prev=state; state=prev.map(v=>.8*v+.6*g.normal());
      const innovation=Array.from({length:n},()=>g.normal());
      signals.push(state.map((v,i)=>v+.8*innovation[i]));
      returns.push(prev.map((v,i)=>.004*v+.04*innovation[i]));
    }
    return {size,signals,returns};
  },[]);
  const result=useMemo(()=>{
    const cutoff=[...data.size].sort((a,b)=>a-b)[18];
    const eligible=data.size.map((v,i)=>({v,i})).filter(o=>!exclude || o.v>cutoff).map(o=>o.i);
    const means=(indices:number[],r:number[])=>{const den=indices.reduce((s,i)=>s+(weighted?data.size[i]:1),0);return indices.reduce((s,i)=>s+r[i]*(weighted?data.size[i]:1),0)/den;};
    const spreads:number[]=[];
    for(let t=1;t<data.returns.length;t++){
      const x=data.signals[t-(lagged?1:0)], r=data.returns[t];
      const sorted=[...eligible].sort((i,j)=>x[i]-x[j]); const count=Math.floor(sorted.length/groups);
      spreads.push(means(sorted.slice(-count),r)-means(sorted.slice(0,count),r));
    }
    const mean=spreads.reduce((a,b)=>a+b,0)/spreads.length;
    const sd=Math.sqrt(spreads.reduce((s,v)=>s+(v-mean)**2,0)/(spreads.length-1));
    let sum=0; const curve=spreads.map((v,i)=>[i+1,sum+=v] as Vec2);
    const bound=Math.max(.03,...curve.map(p=>Math.abs(p[1])))*1.1;
    return {mean,t:mean/(sd/Math.sqrt(spreads.length)),curve,bound,n:eligible.length};
  },[data,groups,weighted,exclude,lagged]);
  return <Widget layout="bottom" hint="El dato contemporáneo contiene por construcción información futura: compara con el desfase válido. La curva suma spreads en unidades decimales, sin costes ni capital compuesto." onReset={()=>{setGroups(5);setWeighted(true);setExclude(true);setLagged(true);}}
    controls={<><Slider label="Número de grupos" value={groups} min={3} max={10} step={1} onChange={setGroups}/><Toggle label="Ponderar por tamaño" checked={weighted} onChange={setWeighted}/><Toggle label="Excluir microcaps" checked={exclude} onChange={setExclude}/><Toggle label="Usar desfase válido" checked={lagged} onChange={setLagged}/></>}
    readouts={<><Readout label="Activos elegibles" value={String(result.n)}/><Readout label="Spread medio mensual" value={pct(result.mean)}/><Readout label="t i.i.d. descriptivo" value={num(result.t,2)}/></>}>
    <Plot x={[-12,122]} y={[-result.bound,result.bound]} equal={false} height={260} xLabel="Mes" yLabel="Suma de spreads" ariaLabel="Suma de retornos de la cartera larga menos corta">
      <Curve points={result.curve} color="var(--viz-1)" width={2}/>
    </Plot>
  </Widget>;
}
