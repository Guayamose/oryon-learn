import { useState } from 'react';
import { Widget, Segmented, Readout, r2 } from '@/widgets/kit';
import { solve } from './lib';

const points=Array.from({length:24},(_,i)=>{const j=i%12,theta=Math.PI*j/11;return i<12?[Math.cos(theta),Math.sin(theta)]:[1-Math.cos(theta),.5-Math.sin(theta)];});
const distance=(i:number,j:number)=>Math.hypot(points[i][0]-points[j][0],points[i][1]-points[j][1]);
const adjacency=Array.from({length:24},()=>Array(24).fill(0));
for(let i=0;i<24;i++){const ns=Array.from({length:24},(_,j)=>j).filter(j=>j!==i).sort((a,b)=>distance(i,a)-distance(i,b)||a-b).slice(0,4);for(const j of ns)adjacency[i][j]=adjacency[j][i]=1;}
const initial=()=>Array.from({length:24},(_,i)=>i===0||i===5?0:i===12||i===17?1:-1);

export default function Harmonic({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const en = locale === 'en';
 const [labels,setLabels]=useState<number[]>(initial),[choice,setChoice]=useState('0');const known=labels.map((x,i)=>x>=0?i:-1).filter(i=>i>=0), unknown=labels.map((x,i)=>x<0?i:-1).filter(i=>i>=0);
 let scores:number[]|null=null;
 if(known.length){try{const matrix=unknown.map(i=>unknown.map(j=>i===j?adjacency[i].reduce((s:number,x:number)=>s+x,0):-adjacency[i][j]));const rhs=unknown.map(i=>known.reduce((s,j)=>s+adjacency[i][j]*labels[j],0));const vals=solve(matrix,rhs);scores=labels.map((x,i)=>x>=0?x:vals[unknown.indexOf(i)]);}catch{scores=null;}}
 const nearest=known.length?points.map((_,i)=>{const j=[...known].sort((a,b)=>distance(i,a)-distance(i,b)||a-b)[0];return labels[j];}):null;
 const assign=(i:number)=>setLabels(labels.map((v,j)=>j===i?(v===Number(choice)?-1:Number(choice)):v));
 const color=(v:number)=>v>=.5?'var(--viz-5)':'var(--viz-1)';
 const draw=(vals:number[]|null,editable:boolean)=><svg viewBox="0 0 360 220" width="100%" height="220" role={editable?'group':'img'} aria-label={editable?(en ? 'Graph and harmonic solution; click a node to change its label' : 'Grafo y solución armónica; pulsa un nodo para cambiar su etiqueta'):(en ? 'Nearest labeled neighbor prediction' : 'Predicción del vecino etiquetado más cercano')}>
   {editable&&adjacency.flatMap((row,i)=>row.map((yes:number,j:number)=>yes&&j>i?<line key={`${i}-${j}`} x1={r2(120+points[i][0]*95)} y1={r2(125-points[i][1]*90)} x2={r2(120+points[j][0]*95)} y2={r2(125-points[j][1]*90)} stroke="var(--line-strong)"/>:null))}
   {points.map(([x,y],i)=><g key={i} role={editable?'button':undefined} tabIndex={editable?0:undefined} aria-label={editable?`${en ? 'Node' : 'Nodo'} ${i+1}, ${labels[i]<0?(en ? 'unlabeled' : 'sin etiqueta'):`${en ? 'class' : 'clase'} ${labels[i]}`}`:undefined} onClick={editable?()=>assign(i):undefined} onKeyDown={editable?(e)=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();assign(i);}}:undefined} style={{cursor:editable?'pointer':'default'}}><circle cx={r2(120+x*95)} cy={r2(125-y*90)} r={labels[i]>=0?9:7} fill={vals?color(vals[i]):'var(--surface)'} stroke={labels[i]>=0?'var(--ink)':'var(--surface)'} strokeWidth={labels[i]>=0?2:1}/>{vals&&<text x={r2(120+x*95)} y={r2(125-y*90)} textAnchor="middle" dominantBaseline="central" fontSize="9" fontWeight="bold" fill="var(--ink)" stroke="var(--surface)" strokeWidth="2" paintOrder="stroke" pointerEvents="none">{vals[i]>=.5?1:0}</text>}</g>)}
 </svg>;
 return <Widget locale={locale} layout="bottom" hint={en ? 'Choose a class and click a node to set or remove it. Outlines mark known labels; numbers and colors show class 0 or 1.' : 'Elige una clase y pulsa un nodo para fijarla o quitarla. El contorno marca etiquetas conocidas; los números y colores muestran la clase 0 o 1.'} onReset={()=>{setLabels(initial());setChoice('0');}} controls={<Segmented label={en ? 'Label on click' : 'Etiqueta al pulsar'} value={choice} onChange={setChoice} options={[{value:'0',label:en ? 'Class 0' : 'Clase 0'},{value:'1',label:en ? 'Class 1' : 'Clase 1'}]}/>} readouts={<><Readout label={en ? 'Known labels' : 'Etiquetas conocidas'} value={String(known.length)}/><Readout label={en ? 'Harmonic / 1-NN disagreements' : 'Desacuerdos armónico / 1-NN'} value={scores&&nearest?String(scores.filter((x,i)=>(x>=.5?1:0)!==nearest[i]).length):(en ? 'no solution' : 'sin solución')}/></>}>
  <div style={{fontSize:'.9rem',color:'var(--ink)'}}>{en ? 'Harmonic solution on graph' : 'Solución armónica sobre el grafo'}</div>{draw(scores,true)}<div style={{fontSize:'.9rem',color:'var(--ink)'}}>{en ? '1-NN in coordinates, without edges' : '1-NN en coordenadas, sin aristas'}</div>{draw(nearest,false)}{!scores&&<p>{en ? 'The harmonic solution needs at least one label per component; add labels to solve.' : 'La solución armónica necesita al menos una etiqueta en cada componente; añade etiquetas para resolver.'}</p>}
 </Widget>;
}
