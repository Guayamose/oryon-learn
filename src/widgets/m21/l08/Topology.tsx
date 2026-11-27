import {useState} from 'react';
import {Widget,Slider,Readout} from '@/widgets/kit';

export default function Topology(){
  const [g,setG]=useState(4),[nodes,setNodes]=useState(4),[local,setLocal]=useState(100),[net,setNet]=useState(25),[size,setSize]=useState(256);
  const bytes=size*2**20, a=10e-6;
  const ring=(p:number,bw:number,n:number)=>p===1?0:2*(p-1)*(a+n/(p*bw*1e9));
  const flat=ring(g*nodes,nodes===1?local:net,bytes), hier=ring(g,local,bytes)+ring(nodes,net,bytes);
  return <Widget layout="bottom" hint="Un modelo secuencial ilustrativo, no un simulador de rutas o de NCCL." onReset={()=>{setG(4);setNodes(4);setLocal(100);setNet(25);setSize(256);}}
    controls={<><Slider label="GPU por nodo" min={1} max={8} step={1} value={g} onChange={setG}/><Slider label="Nodos" min={1} max={8} step={1} value={nodes} onChange={setNodes}/><Slider label="Enlace local (GB/s)" min={10} max={200} step={10} value={local} onChange={setLocal}/><Slider label="Red (GB/s)" min={5} max={100} step={5} value={net} onChange={setNet}/><Slider label="Mensaje (MiB)" min={1} max={512} step={1} value={size} onChange={setSize}/></>}
    readouts={<><Readout label="Anillo plano" value={`${(flat*1000).toFixed(2)} ms`}/><Readout label="Jerárquico simplificado" value={`${(hier*1000).toFixed(2)} ms`} emphasis/><Readout label="Etapa más lenta" value={g===1&&nodes===1?'Ninguna':ring(g,local,bytes)/2>ring(nodes,net,bytes)?'Local':'Red'}/></>}>
    <div style={{display:'flex',flexWrap:'wrap',gap:'0.5rem'}}>{Array.from({length:nodes},(_,i)=><div key={i} style={{padding:'0.6rem',border:'1px solid var(--line)',borderRadius:'var(--r-sm)',background:'var(--surface)'}}>Nodo {i+1}<br/>{Array.from({length:g},(_,j)=><span key={j} style={{display:'inline-block',margin:'0.15rem',padding:'0.2rem',background:'var(--accent-soft)'}}>GPU {j}</span>)}</div>)}</div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>El plano supone todos los saltos al ancho de red si hay varios nodos, o al ancho local si hay uno. El jerárquico suma reducción local, anillo entre representantes y difusión local; cada etapa local se aproxima por media ida de anillo. No incluye solapamiento ni contención.</p>
  </Widget>;
}
