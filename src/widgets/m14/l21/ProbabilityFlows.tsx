import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget,Slider,Readout,num } from '@/widgets/kit';
import {useWidgetLocale} from '@/widgets/kit/locale';
export default function ProbabilityFlows({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [p,setP]=useState([.5,.5,.5]);
 const P=p.map((v,i)=>Array.from({length:3},(_,j)=>j===(i+1)%3?v:j===(i+2)%3?1-v:0));
 const global=Math.max(...[0,1,2].map(j=>Math.abs(P.reduce((s,row)=>s+row[j]/3,0)-1/3)));
 let detailed=0;for(let i=0;i<3;i++)for(let j=0;j<3;j++)detailed=Math.max(detailed,Math.abs((P[i][j]-P[j][i])/3));
 const pts=[[300,25],[100,180],[500,180]];
 const set=(i:number,v:number)=>setP(a=>a.map((x,j)=>j===i?v:x));
 return <Widget locale={localeOverride} layout="bottom" hint={en?'Each row divides probability between the next and previous neighbor. With all three probabilities at 1 a stationary nonreversible cycle appears.':'Cada fila reparte la probabilidad entre el vecino siguiente y el anterior. Con las tres probabilidades iguales a 1 aparece un ciclo estacionario no reversible.'} onReset={()=>setP([.5,.5,.5])}
 controls={<>{p.map((v,i)=><Slider key={i} label={en?`State ${i+1}: probability toward next`:`Estado ${i+1}: probabilidad hacia el siguiente`} min={0} max={1} step={.05} value={v} onChange={x=>set(i,x)}/>)}</>}
 readouts={<><Readout label={en?'Maximum global balance error':'Error máximo de balance global'} value={num(global,4)}/><Readout label={en?'Maximum detailed balance error':'Error máximo de balance detallado'} value={num(detailed,4)}/></>}>
 <div style={{maxWidth:600,margin:'0 auto',padding:'.5rem'}}><svg viewBox="0 0 600 220" role="img" aria-label={en?'Three states and flows in both directions':'Tres estados y flujos en ambos sentidos'} style={{width:'100%',height:'auto'}}>
 <defs><marker id="flow-arrow21" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="var(--viz-1)"/></marker></defs>
 {pts.map((a,i)=>{const b=pts[(i+1)%3],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy),nx=-dy/length,ny=dx/length,ux=dx/length,uy=dy/length;return <g key={i}><line x1={a[0]+ux*25+nx*8} y1={a[1]+uy*25+ny*8} x2={b[0]-ux*25+nx*8} y2={b[1]-uy*25+ny*8} stroke="var(--viz-1)" strokeWidth="2" markerEnd="url(#flow-arrow21)"/><line x1={b[0]-ux*25-nx*8} y1={b[1]-uy*25-ny*8} x2={a[0]+ux*25-nx*8} y2={a[1]+uy*25-ny*8} stroke="var(--viz-1)" strokeWidth="2" markerEnd="url(#flow-arrow21)"/><text x={(a[0]+b[0])/2+nx*22} y={(a[1]+b[1])/2+ny*22} fill="var(--ink-2)" textAnchor="middle" fontSize="20">{num(P[i][(i+1)%3]/3,3)}</text><text x={(a[0]+b[0])/2-nx*22} y={(a[1]+b[1])/2-ny*22} fill="var(--ink-2)" textAnchor="middle" fontSize="20">{num(P[(i+1)%3][i]/3,3)}</text></g>;})}
 {pts.map((v,i)=><g key={i}><circle cx={v[0]} cy={v[1]} r="20" fill="var(--surface-2)" stroke="var(--ink-2)"/><text x={v[0]} y={v[1]+5} textAnchor="middle" fill="var(--ink)" fontSize="20">{i+1}</text></g>)}</svg></div>
 <div style={{padding:'0 1rem .5rem',color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en?'π = (1/3, 1/3, 1/3); each arrow shows flow πᵢPᵢⱼ. Global error measures πP − π.':'π = (1/3, 1/3, 1/3); cada flecha muestra el flujo πᵢPᵢⱼ. El error global mide πP − π.'}</div>
 </Widget>;
}
