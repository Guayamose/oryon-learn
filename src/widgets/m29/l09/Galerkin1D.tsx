import { useMemo, useState } from 'react';
import { Widget, Plot, FunctionGraph, Curve, Draggable, Legend, Slider, Readout, num } from '@/widgets/kit';

/** Galerkin P1 coincide con la interpolación nodal para Poisson 1D con k constante. */
export default function Galerkin1D({locale='es'}:{locale?:'es'|'en'}){
  const en=locale==='en';
  const [nodes,setNodes]=useState([0,.25,.5,.75,1]);
  const err=useMemo(()=>{
    let e=0;
    for(let i=0;i<nodes.length-1;i++){
      const a=nodes[i],b=nodes[i+1],s=(Math.sin(Math.PI*b)-Math.sin(Math.PI*a))/(b-a);
      e+=Math.PI*Math.PI*((b-a)/2+(Math.sin(2*Math.PI*b)-Math.sin(2*Math.PI*a))/(4*Math.PI))-2*s*(Math.sin(Math.PI*b)-Math.sin(Math.PI*a))+s*s*(b-a);
    }
    return Math.sqrt(Math.max(0,e));
  },[nodes]);
  return <Widget layout="bottom" hint={en?'Drag interior nodes or change their number. Nodal values are the Galerkin solution for this problem.':'Arrastra nodos interiores o cambia su número. Los valores nodales son la solución de Galerkin para este problema.'} onReset={()=>setNodes([0,.25,.5,.75,1])}
    controls={<Slider label={en?'Number of intervals':'Número de intervalos'} value={nodes.length-1} min={2} max={10} step={1} onChange={n=>setNodes(Array.from({length:n+1},(_,i)=>i/n))}/>}
    readouts={<Readout label={en?'Energy-norm error':'Error en norma de energía'} value={num(err,4)}/> }>
    <Legend items={[{label:en?'Exact solution':'Solución exacta',color:'var(--ink-2)',kind:'dash'},{label:en?'P1 Galerkin and interpolant':'Galerkin P1 e interpolante',color:'var(--viz-1)',kind:'line'}]}/>
    <Plot x={[-.1,1.1]} y={[-.15,1.2]} equal={false} height={260} xLabel="x" yLabel="u" ariaLabel={en?'Exact solution and Galerkin approximation':'Solución exacta y aproximación de Galerkin'}>
      <FunctionGraph f={x=>Math.sin(Math.PI*x)} domain={[0,1]} color="var(--ink-2)" dashed/>
      <Curve points={nodes.map(x=>[x,Math.sin(Math.PI*x)] as [number,number])} color="var(--viz-1)" width={2.5}/>
      {nodes.slice(1,-1).map((x,i)=><Draggable key={i} value={[x,Math.sin(Math.PI*x)]} color="var(--viz-1)" name={en?`node ${i+1}`:`nodo ${i+1}`} onChange={p=>setNodes(old=>old.map((v,j)=>j===i+1?Math.max(old[j-1]+.03,Math.min(old[j+1]-.03,p[0])):v))}/>)}
    </Plot>
  </Widget>;
}
