import { useState } from 'react';
import { Widget, Slider, Readout, num } from '@/widgets/kit';
import Graph from './Graph';
import { adjacency, graph, ppr, push } from './lib';

export default function Personalized({ locale = 'es' }: { locale?: 'es' | 'en' }){
  const en = locale === 'en';
  const [seed,setSeed]=useState(1),[alpha,setAlpha]=useState(.15),[epsilon,setEpsilon]=useState(.01);const edges=graph(1),a=adjacency(8,edges),p=ppr(a,seed-1,alpha),result=push(a,seed-1,alpha,epsilon);
  let frontier=[seed-1], visited=new Set(frontier),radius=0, mass=p[seed-1];while(mass<.9-1e-12&&frontier.length){const next:number[]=[];for(const u of frontier)for(let v=0;v<8;v++)if(a[u][v]&&!visited.has(v)){visited.add(v);next.push(v);mass+=p[v];}frontier=next;radius++;}
  return <Widget locale={locale} layout="bottom" hint={en ? 'Size shows exact PageRank; a dashed ring marks each node processed by push. Residual mass bounds L1 error.' : 'El tamaño es PageRank exacto; un aro discontinuo marca cada nodo procesado por push. La suma residual acota el error L1.'} onReset={()=>{setSeed(1);setAlpha(.15);setEpsilon(.01);}} controls={<><Slider label={en ? 'Seed' : 'Semilla'} value={seed} min={1} max={8} step={1} onChange={setSeed}/><Slider label={en ? 'Teleportation α' : 'Teletransporte α'} value={alpha} min={.01} max={.9} step={.01} onChange={setAlpha}/><Slider label={en ? 'Tolerance ε' : 'Tolerancia ε'} value={epsilon} min={.001} max={.05} step={.001} onChange={setEpsilon}/></>} readouts={<><Readout label={en ? '90% radius' : 'Radio con 90 %'} value={String(radius)}/><Readout label={en ? 'Nodes processed' : 'Nodos procesados'} value={String(result.touched.size)}/><Readout label={en ? 'Residual mass' : 'Masa residual'} value={num(result.r.reduce((s,x)=>s+x,0),4)}/></>}>
  <Graph locale={locale} edges={edges} values={p} seed={seed-1} highlight={result.touched}/><div style={{fontFamily:'var(--font-mono)',fontSize:'.8rem',overflowWrap:'anywhere'}}>PPR = [{p.map(x=>num(x,3)).join(', ')}]<br/>push = [{result.p.map(x=>num(x,3)).join(', ')}]</div>
  </Widget>;
}
