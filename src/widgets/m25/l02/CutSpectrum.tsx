import { useState } from 'react';
import { Widget, Toggle, Readout, useWidth, r2 } from '@/widgets/kit';
import { eigSym, laplacian, TWO_TRIANGLES, type Edge } from './lib';

const P=[[0.1,0.25],[0.1,0.75],[0.35,0.5],[0.65,0.5],[0.9,0.25],[0.9,0.75]];

/** Relaciona el espectro del Laplaciano con las componentes que nacen al cortar aristas. */
export default function CutSpectrum({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [active,setActive]=useState(TWO_TRIANGLES.map(()=>true));
  const [ref,w]=useWidth<HTMLDivElement>(500,240); const h=180;
  const edges=TWO_TRIANGLES.filter((_,i)=>active[i]).map(([u,v])=>[u,v,1] as Edge);
  const eigen=eigSym(laplacian(6,edges)).values;
  const component=Array(6).fill(-1); let count=0;
  for(let u=0;u<6;u++) if(component[u]<0) {component[u]=count; const q=[u]; for(let i=0;i<q.length;i++) for(const [a,b] of edges) {const v=a===q[i]?b:b===q[i]?a:-1; if(v>=0&&component[v]<0){component[v]=count;q.push(v);}} count++;}
  const groups=Array.from({length:count},(_,c)=>component.map((x,i)=>x===c?i+1:null).filter(x=>x!==null).join(','));
  return <Widget locale={locale} layout="bottom" hint={en ? 'Disable the bridge, then cut interior edges. Each component has an indicator in the kernel.' : 'Desactiva el puente y después corta aristas interiores. Cada componente tiene un indicador en el núcleo.'} onReset={()=>setActive(TWO_TRIANGLES.map(()=>true))}
    controls={<>{TWO_TRIANGLES.map(([u,v],i)=><Toggle key={i} label={en ? `Edge ${u+1} to ${v+1}` : `Arista ${u+1} a ${v+1}`} checked={active[i]} onChange={value=>setActive(active.map((x,j)=>j===i?value:x))}/>)}</>}
    readouts={<><Readout label={en ? 'Components' : 'Componentes'} value={String(count)}/><Readout label={en ? 'Zero eigenvalues' : 'Autovalores cero'} value={String(eigen.filter(x=>Math.abs(x)<1e-8).length)}/></>}>
    <div ref={ref} style={{minWidth:0}}><svg width={w} height={h} role="img" aria-label={en ? 'Graph with active edges and components' : 'Grafo con aristas activas y componentes'}>
      {TWO_TRIANGLES.map(([u,v],i)=><line key={i} x1={r2(P[u][0]*w)} y1={r2(P[u][1]*h)} x2={r2(P[v][0]*w)} y2={r2(P[v][1]*h)} stroke={active[i]?'var(--viz-1)':'var(--line)'} strokeWidth="2" strokeDasharray={active[i]?undefined:'4 4'}/>)}
      {P.map(([x,y],i)=><g key={i}><circle cx={r2(x*w)} cy={r2(y*h)} r="16" fill="var(--surface)" stroke="var(--ink-2)"/><text x={r2(x*w)} y={r2(y*h+4)} textAnchor="middle" fill="var(--ink)" fontSize="12">{i+1}</text></g>)}
    </svg></div>
    <div style={{color:'var(--ink-2)',fontSize:'0.85rem'}}>{en ? 'Component indicators, written as node sets' : 'Indicadores de componentes, escritos como conjuntos de nodos'}: {groups.map(g=>`{${g}}`).join(' · ')}</div>
    <svg viewBox="0 0 320 85" width="100%" height="85" role="img" aria-label={en ? 'Laplacian eigenvalues on a line' : 'Autovalores del Laplaciano sobre una recta'}>
      <line x1="25" y1="68" x2="305" y2="68" stroke="var(--ink-2)"/>
      {eigen.map((v,i)=>{const repeated=eigen.slice(0,i).filter(x=>Math.abs(x-v)<1e-7).length;return <circle key={i} cx={r2(25+280*v/6)} cy={r2(60-repeated*10)} r="4" fill="var(--viz-1)"/>;})}
      <text x="25" y="82" textAnchor="middle" fill="var(--ink)" fontSize="11">0</text><text x="305" y="82" textAnchor="middle" fill="var(--ink)" fontSize="11">6</text>
    </svg>
    <div style={{display:'flex',flexWrap:'wrap',gap:'0.5rem',padding:'1rem 0',color:'var(--ink)'}}>{en ? 'Spectrum' : 'Espectro'}: {eigen.map((v,i)=><span key={i} style={{padding:'0.2rem 0.4rem',background:'var(--surface-2)',borderRadius:'var(--r-xs)'}}>{v.toFixed(3)}</span>)}</div>
  </Widget>;
}
