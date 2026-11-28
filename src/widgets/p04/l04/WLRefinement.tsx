import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, useWidth, r2 } from '@/widgets/kit';
import type {Locale} from '@/lib/i18n';

type Mode='indistinguibles'|'distinguibles';
const cycle: [number,number][]=[[0,1],[1,2],[2,3],[3,4],[4,5],[5,0]];
const triangles: [number,number][]=[[0,1],[1,2],[2,0],[3,4],[4,5],[5,3]];
const star: [number,number][]=[[0,1],[0,2],[0,3],[0,4],[0,5]];
const tokens=['var(--viz-1)','var(--viz-2)','var(--viz-3)','var(--viz-4)','var(--viz-5)','var(--viz-6)'];
function colors(graphs:[number,number][][],steps:number) {
  let c=graphs.map(()=>Array(6).fill(0));
  for(let t=0;t<steps;t++) {
    const signatures=graphs.map((edges,g)=>Array.from({length:6},(_,i)=>{
      const neighbors:number[]=[];
      edges.forEach(([u,v])=>{if(u===i)neighbors.push(c[g][v]);if(v===i)neighbors.push(c[g][u]);});
      neighbors.sort((a,b)=>a-b); return `${c[g][i]}|${neighbors.join(',')}`;
    }));
    const palette=[...new Set(signatures.flat())].sort();
    c=signatures.map(row=>row.map(s=>palette.indexOf(s)));
  }
  return c;
}
const histogram=(c:number[])=>[...new Set(c)].sort((a,b)=>a-b).map(k=>`${k}: ${c.filter(v=>v===k).length}`).join(' · ');

/** Ejecuta 1-WL simultáneamente sobre dos grafos usando una paleta compartida. */
export default function WLRefinement({locale='es'}:{locale?:Locale}){
  const english=locale==='en';
  const [mode,setMode]=useState<Mode>('indistinguibles'), [step,setStep]=useState(0);
  const [ref,width]=useWidth<HTMLDivElement>(620,280);
  const graphs=[cycle,mode==='indistinguibles'?triangles:star], c=colors(graphs,step);
  const panel=width/2, centerY=105, radius=Math.min(65,panel*.32);
  const point=(g:number,i:number):[number,number]=>{
    if(g===1 && mode==='distinguibles' && i===0)return [r2(panel*(g+.5)),centerY];
    const index=g===1 && mode==='distinguibles'?i-1:i;
    const count=g===1 && mode==='distinguibles'?5:6;
    const angle=-Math.PI/2+2*Math.PI*index/count;
    return [r2(panel*(g+.5)+radius*Math.cos(angle)),r2(centerY+radius*Math.sin(angle))];
  };
  return <Widget hint={english?'Compare histograms at each iteration and change the graph pair.':'Compara histogramas en cada iteración y cambia la pareja de grafos.'} onReset={()=>{setMode('indistinguibles');setStep(0);}}
    controls={<><Segmented label={english?'Pair':'Pareja'} value={mode} onChange={setMode} options={[{value:'indistinguibles',label:english?'Two triangles':'Dos triángulos'},{value:'distinguibles',label:english?'Star':'Estrella'}]}/><Slider label={english?'1-WL iterations':'Iteraciones de 1-WL'} value={step} min={0} max={4} step={1} onChange={setStep}/></>}
    readouts={<><Readout label={english?'Cycle histogram':'Histograma ciclo'} value={histogram(c[0])}/><Readout label={english?'Second graph histogram':'Histograma segundo grafo'} value={histogram(c[1])}/></>}>
    <Legend items={[...new Set(c.flat())].sort((a,b)=>a-b).map(i=>({label:`Color ${i}`,color:tokens[i],kind:'dot' as const}))}/>
    <div ref={ref} style={{minWidth:0}}><svg width={width} height="190" role="img" aria-label={english?'Comparison of two graphs and 1-WL colors':'Comparación de dos grafos y colores de 1-WL'}>
      {graphs.flatMap((edges,g)=>edges.map(([u,v],i)=>{const a=point(g,u),b=point(g,v);return <line key={`e${g}-${i}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="var(--line-strong)" strokeWidth="1.5"/>;}))}
      {graphs.flatMap((_,g)=>Array.from({length:6},(_,i)=>{const p=point(g,i); return <circle key={`n${g}-${i}`} cx={p[0]} cy={p[1]} r="6" fill={tokens[c[g][i]]} stroke="var(--surface)" strokeWidth="2"/>;}))}
      <text x={r2(panel*.5)} y="185" textAnchor="middle" fill="var(--ink-2)" fontSize="12">{english?'6-cycle':'Ciclo de 6'}</text>
      <text x={r2(panel*1.5)} y="185" textAnchor="middle" fill="var(--ink-2)" fontSize="12">{mode==='indistinguibles'?(english?'Two triangles':'Dos triángulos'):(english?'6-star':'Estrella de 6')}</text>
    </svg></div>
    <div style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',textAlign:'center'}}>{english?'Histogram: color number and node count':'Histograma: número de color y cantidad de nodos'}</div>
  </Widget>;
}
