import { useState } from 'react';
import { Widget, Slider, Toggle, Readout, Legend, num } from '@/widgets/kit';

/** Estimación lineal de estados y memoria residual elegida, sin prometer un pico real. */
export default function Fit() {
  const [params,setParams]=useState(7.5), [p,setP]=useState(4), [memory,setMemory]=useState(16), [stage,setStage]=useState(2);
  const [act,setAct]=useState(4), [checkpoint,setCheckpoint]=useState(false), [offload,setOffload]=useState(false), [ram,setRam]=useState(32);
  const weights=stage===3?2/p:2, gradients=stage>=2?2/p:2, optimizer=offload?0:(stage>=1?12/p:12);
  const coeff=weights+gradients+optimizer;
  const residual=act*(checkpoint?0.5:1), needed=params*coeff+residual, hostCoeff=offload?12*(stage>=1?1:p):0, host=params*hostCoeff;
  const gpuMax=Math.max(0,(memory-residual)/coeff), hostMax=offload?ram/hostCoeff:Infinity;
  return <Widget hint="Compara el presupuesto de estados con la memoria disponible. El modelo omite picos de all-gather y otras reservas." onReset={()=>{setParams(7.5);setP(4);setMemory(16);setStage(2);setAct(4);setCheckpoint(false);setOffload(false);setRam(32);}}
    controls={<><Slider label="Parámetros (miles de millones)" value={params} min={1} max={30} step={0.5} onChange={setParams}/><Slider label="GPU" value={p} min={1} max={16} step={1} onChange={setP}/><Slider label="Memoria por GPU (GB)" value={memory} min={8} max={80} step={4} onChange={setMemory}/><Slider label="RAM disponible para estados (GB)" value={ram} min={8} max={128} step={8} onChange={setRam}/><Slider label="Etapa ZeRO" value={stage} min={0} max={3} step={1} onChange={setStage}/><Slider label="Activaciones (GB)" value={act} min={0} max={16} step={1} onChange={setAct}/><Toggle label="Checkpointing: mitad de activaciones en este modelo" checked={checkpoint} onChange={setCheckpoint}/><Toggle label="Estado del optimizador en CPU" checked={offload} onChange={setOffload}/></>}
    readouts={<><Readout label="GPU estimada (GB)" value={num(needed,2)}/><Readout label="CPU para estados (GB)" value={num(host,2)}/><Readout label="Máximo teórico (miles de millones)" value={num(Math.min(gpuMax,hostMax),2)}/><Readout label="Estado" value={needed<=memory&&host<=ram?'Cabe en el modelo':'Supera el presupuesto'}/></>}>
    <div style={{padding:'2rem 1rem'}}><Legend items={[{label:'Parámetros',color:'var(--viz-1)',kind:'area'},{label:'Gradientes',color:'var(--viz-2)',kind:'area'},{label:'Optimizador',color:'var(--viz-3)',kind:'area'},{label:'Activaciones',color:'var(--viz-7)',kind:'area'}]}/><p>Memoria GPU estimada: {num(needed,2)} GB</p><div style={{height:'2rem',background:'var(--surface-2)',position:'relative',display:'flex'}}>{[{n:params*weights,c:'var(--viz-1)'},{n:params*gradients,c:'var(--viz-2)'},{n:params*optimizer,c:'var(--viz-3)'},{n:residual,c:'var(--viz-7)'}].map((part,i)=><div key={i} style={{width:`${100*part.n/Math.max(needed,memory)}%`,background:part.c}}/>)}<div aria-label="Límite de memoria GPU" style={{position:'absolute',left:`${100*memory/Math.max(needed,memory)}%`,height:'100%',borderLeft:'2px solid var(--ink)'}}/></div><p>La marca vertical indica el límite de {num(memory,2)} GB.</p><p>La barra muestra una GPU; CPU suma todos los rangos en una máquina y excluye otros datos residentes en RAM.</p></div>
  </Widget>;
}
