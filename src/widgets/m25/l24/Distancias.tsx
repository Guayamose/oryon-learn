import { useState } from 'react';
import { Widget, Slider, Readout, num, r2 } from '@/widgets/kit';

/** Contraejemplo: distancias de aristas idénticas, nueva distancia tras EGNN distinta. */
export default function Distancias(){const [a,setA]=useState(.1);const hex=Array.from({length:6},(_,i)=>{const t=2*Math.PI*i/6-Math.PI/2;return [r2(100+55*(1+a)*Math.cos(t)),r2(92+55*(1+a)*Math.sin(t))] as [number,number];});
 const tri=[0,1].map(g=>Array.from({length:3},(_,i)=>{const t=2*Math.PI*i/3-Math.PI/2;return [r2((g?151:49)+32*(1+3*a)*Math.cos(t)),r2(92+32*(1+3*a)*Math.sin(t))] as [number,number];}));
 return <Widget layout="bottom" hint="Aumenta el coeficiente de la actualización; después compara las longitudes nuevas de aristas." onReset={()=>setA(.1)} controls={<Slider label="Coeficiente de actualización" value={a} min={0} max={.2} step={.01} onChange={setA}/>} readouts={<><Readout label="Arista del hexágono" value={num(1+a,3)}/><Readout label="Arista de los triángulos" value={num(1+3*a,3)}/></>}>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 220px),1fr))',gap:'1rem'}}>{[hex,tri.flat()].map((points,g)=><div key={g} style={{minWidth:0,textAlign:'center'}}><strong>{g?'Dos triángulos':'Hexágono'}</strong><svg viewBox="0 0 200 185" role="img" aria-label={g?'Dos triángulos':'Hexágono'} style={{width:'100%',maxWidth:260}}>{(g?[[0,1],[1,2],[2,0],[3,4],[4,5],[5,3]]:[[0,1],[1,2],[2,3],[3,4],[4,5],[5,0]]).map(([u,v],i)=><line key={i} x1={points[u][0]} y1={points[u][1]} x2={points[v][0]} y2={points[v][1]} stroke="var(--ink-3)" strokeWidth="2"/>)}{points.map(([x,y],i)=><circle key={i} cx={x} cy={y} r={6} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth="2"/>)}</svg></div>)}</div>
 </Widget>;}
