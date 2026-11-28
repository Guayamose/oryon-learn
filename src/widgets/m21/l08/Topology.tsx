import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Readout} from '@/widgets/kit';

export default function Topology({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [g,setG]=useState(4),[nodes,setNodes]=useState(4),[local,setLocal]=useState(100),[net,setNet]=useState(25),[size,setSize]=useState(256);
  const bytes=size*2**20, a=10e-6;
  const ring=(p:number,bw:number,n:number)=>p===1?0:2*(p-1)*(a+n/(p*bw*1e9));
  const flat=ring(g*nodes,nodes===1?local:net,bytes), hier=ring(g,local,bytes)+ring(nodes,net,bytes);
  return <Widget layout="bottom" hint={en ? "An illustrative sequential model of collective communication." : "Un modelo secuencial ilustrativo, no un simulador de rutas o de NCCL."} onReset={()=>{setG(4);setNodes(4);setLocal(100);setNet(25);setSize(256);}}
    controls={<><Slider label={en ? "GPUs per node" : "GPU por nodo"} min={1} max={8} step={1} value={g} onChange={setG}/><Slider label={en ? "Nodes" : "Nodos"} min={1} max={8} step={1} value={nodes} onChange={setNodes}/><Slider label={en ? "Local link (GB/s)" : "Enlace local (GB/s)"} min={10} max={200} step={10} value={local} onChange={setLocal}/><Slider label={en ? "Network (GB/s)" : "Red (GB/s)"} min={5} max={100} step={5} value={net} onChange={setNet}/><Slider label={en ? "Message (MiB)" : "Mensaje (MiB)"} min={1} max={512} step={1} value={size} onChange={setSize}/></>}
    readouts={<><Readout label={en ? "Flat ring" : "Anillo plano"} value={`${(flat*1000).toFixed(2)} ms`}/><Readout label={en ? "Simplified hierarchy" : "Jerárquico simplificado"} value={`${(hier*1000).toFixed(2)} ms`} emphasis/><Readout label={en ? "Slowest stage" : "Etapa más lenta"} value={g===1&&nodes===1?(en ? "None" : "Ninguna"):ring(g,local,bytes)/2>ring(nodes,net,bytes)?'Local':(en ? "Network" : "Red")}/></>}>
    <div style={{display:'flex',flexWrap:'wrap',gap:'0.5rem'}}>{Array.from({length:nodes},(_,i)=><div key={i} style={{padding:'0.6rem',border:'1px solid var(--line)',borderRadius:'var(--r-sm)',background:'var(--surface)'}}>{en ? 'Node' : 'Nodo'} {i+1}<br/>{Array.from({length:g},(_,j)=><span key={j} style={{display:'inline-block',margin:'0.15rem',padding:'0.2rem',background:'var(--accent-soft)'}}>GPU {j}</span>)}</div>)}</div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? "The flat model uses network bandwidth for every hop across multiple nodes, or local bandwidth for a single node. The hierarchical model adds a local reduction, a ring among representatives, and a local broadcast. Each local stage is approximated by half a ring pass. The model omits overlap and contention." : "El plano supone todos los saltos al ancho de red si hay varios nodos, o al ancho local si hay uno. El jerárquico suma reducción local, anillo entre representantes y difusión local; cada etapa local se aproxima por media ida de anillo. No incluye solapamiento ni contención."}</p>
  </Widget>;
}
