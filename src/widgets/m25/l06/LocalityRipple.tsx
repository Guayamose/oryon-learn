import { useState } from 'react';
import { Widget, Slider, Readout, Legend, num, r2 } from '@/widgets/kit';
import { edges,L,mv,distances,positions } from './lib';

export default function LocalityRipple(){
 const [source,setSource]=useState(1),[degree,setDegree]=useState(0);let x:number[]=Array.from({length:8},(_,i)=>i===source-1?1:0);for(let k=0;k<degree;k++)x=mv(L,x);
 const d=distances(source-1),nonzero=x.filter(v=>Math.abs(v)>1e-10).length,max=Math.max(...x.map(Math.abs),1);
 return <Widget layout="bottom" hint="Avanza la potencia de L. Un círculo coloreado indica valor no nulo; el borde discontinuo marca el radio K. Puede haber cancelaciones dentro del radio." onReset={()=>{setSource(1);setDegree(0);}} controls={<><Slider label="Fuente" value={source} min={1} max={8} step={1} onChange={setSource}/><Slider label="Potencia K" value={degree} min={0} max={5} step={1} onChange={setDegree}/></>} readouts={<><Readout label="Nodos no nulos" value={String(nonzero)}/><Readout label="Máxima distancia no nula" value={String(Math.max(0,...x.map((v,i)=>Math.abs(v)>1e-10?d[i]:0)))}/></>}>
 <svg viewBox="0 0 400 230" width="100%" height="230" role="img" aria-label="Soporte de L elevado a K aplicado a un impulso">{edges.map(([u,v],i)=><line key={i} x1={r2(positions[u][0]*400)} y1={r2(positions[u][1]*400)} x2={r2(positions[v][0]*400)} y2={r2(positions[v][1]*400)} stroke="var(--line-strong)"/>)}{positions.map(([a,b],i)=><g key={i}><circle cx={r2(a*400)} cy={r2(b*400)} r="19" fill="none" stroke={d[i]<=degree?'var(--ink-2)':'transparent'} strokeDasharray="3 2"/><circle cx={r2(a*400)} cy={r2(b*400)} r={r2(8+7*Math.abs(x[i])/max)} fill={Math.abs(x[i])<1e-10?'var(--surface)':x[i]>0?'var(--viz-1)':'var(--viz-5)'} stroke="var(--ink-2)"/><text x={r2(a*400)} y={r2(b*400+3)} textAnchor="middle" fill="var(--ink)" fontSize="10">{i+1}</text></g>)}</svg>
 <Legend items={[{label:'Positivo',color:'var(--viz-1)',kind:'area'},{label:'Negativo',color:'var(--viz-5)',kind:'area'},{label:'Cero',color:'var(--surface)',kind:'area'}]}/><div style={{fontFamily:'var(--font-mono)',fontSize:'.8rem',overflowWrap:'anywhere'}}>L^K δ = [{x.map(v=>num(v,2)).join(', ')}]</div>
 </Widget>;
}
