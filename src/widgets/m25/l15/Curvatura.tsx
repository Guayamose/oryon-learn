import { useMemo, useState } from 'react';
import { Widget, Select, Readout, num, r2 } from '@/widgets/kit';

// Subgrafo inducido por 18 nodos de Cora; ver selección reproducible descrita en la lección.
const ids=[1,2,45,48,49,332,606,652,654,665,1454,1662,1666,1986,2003,2122,2381,2615];
const edges=[[0,1],[0,7],[0,8],[1,5],[1,10],[1,12],[1,13],[5,9],[5,14],[5,17],[3,11],[11,16],[3,12],[4,12],[6,12],[11,12],[12,16],[2,13],[13,14],[5,15],[9,15]];
const pos=[[.5369,-.0852],[.019,.0425],[-.6143,.5681],[-.6009,-.5962],[-.2023,-.9649],[.1651,.6323],[-.0066,-.8148],[.886,-.0285],[.8172,-.2944],[.359,.9476],[-.2218,-.0198],[-.5567,-.7676],[-.2545,-.579],[-.289,.3954],[-.142,.6546],[.4635,.815],[-.4487,-.9051],[.09,1]];
const adj=ids.map(()=>new Set<number>()); for(const [u,v] of edges){adj[u].add(v);adj[v].add(u);}
function details(i:number,j:number){const di=adj[i].size,dj=adj[j].size,common=[...adj[i]].filter(x=>adj[j].has(x));
 const left=[...adj[i]].filter(x=>x!==j&&!adj[j].has(x)),right=[...adj[j]].filter(x=>x!==i&&!adj[i].has(x));
 const pairs=left.flatMap(u=>right.filter(v=>adj[u].has(v)).map(v=>[u,v]));
 const l=new Set(pairs.map(([u])=>u)),r=new Set(pairs.map(([,v])=>v));
 const gamma=Math.max(0,...[...l].map(u=>pairs.filter(x=>x[0]===u).length),...[...r].map(v=>pairs.filter(x=>x[1]===v).length));
 const square=gamma?(l.size+r.size)/(gamma*Math.max(di,dj)):0;
 return {di,dj,triangles:common.length,squares:pairs.length,gamma,value:Math.min(di,dj)===1?0:2/di+2/dj-2+2*common.length/Math.max(di,dj)+common.length/Math.min(di,dj)+square};}
const point=(i:number)=>[r2(240+180*pos[i][0]),r2(185-145*pos[i][1])];

/** Curvatura equilibrada calculada sobre una muestra inducida de Cora. */
export default function Curvatura({locale='es'}:{locale?:'es'|'en'}){const en=locale==='en';const [selected,setSelected]=useState('5');const all=useMemo(()=>edges.map(([u,v])=>details(u,v)),[]);const index=Number(selected),chosen=all[index];
return <Widget locale={locale} layout="bottom" hint={en?"Select an edge to see triangles and squares in its induced neighborhood.":"Selecciona una arista para ver los triángulos y cuadrados de su vecindad inducida."} onReset={()=>setSelected('5')} controls={<Select label={en?"Edge, Cora indices":"Arista, índices de Cora"} value={selected} onChange={setSelected} options={edges.map(([u,v],i)=>({value:String(i),label:`${ids[u]} ↔ ${ids[v]}`}))}/>} readouts={<><Readout label={en?"Curvature":"Curvatura"} value={num(chosen.value,3)}/><Readout label={en?"Degrees":"Grados"} value={`${chosen.di}, ${chosen.dj}`}/><Readout label={en?"Triangles":"Triángulos"} value={String(chosen.triangles)}/><Readout label={en?"Chordless squares":"Cuadrados sin diagonales"} value={String(chosen.squares)}/><Readout label={en?"Maximum degeneracy":"Degeneración máxima"} value={String(chosen.gamma)}/></>}>
 <div style={{display:'flex',flexWrap:'wrap',gap:12}}>{[{label:en?'Negative':'Negativa',color:'var(--div-neg)',dash:'7 3'},{label:en?'Zero':'Cero',color:'var(--ink-3)',dash:'2 3'},{label:en?'Positive':'Positiva',color:'var(--div-pos)',dash:undefined}].map(item=><span key={item.label} style={{display:'inline-flex',alignItems:'center',gap:4}}><svg width="26" height="8" aria-hidden="true"><line x1="0" x2="26" y1="4" y2="4" stroke={item.color} strokeWidth="2" strokeDasharray={item.dash}/></svg>{item.label}</span>)}</div>
 <svg viewBox="0 0 480 370" role="img" aria-label={en?"Cora citation subgraph with edges colored by curvature":"Subgrafo de citas de Cora con aristas coloreadas por curvatura"} style={{width:'100%',maxHeight:370}}>
 {edges.map(([u,v],i)=>{const [x1,y1]=point(u),[x2,y2]=point(v),c=all[i].value;return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={c<-.0001?'var(--div-neg)':c>.0001?'var(--div-pos)':'var(--ink-3)'} strokeDasharray={c<-.0001?'7 3':c>.0001?undefined:'2 3'} strokeWidth={i===index?6:2.5} onClick={()=>setSelected(String(i))} style={{cursor:'pointer'}}/>;})}
 {ids.map((id,i)=>{const [x,y]=point(i);return <g key={id}><circle cx={x} cy={y} r={8} fill="var(--viz-surface)" stroke="var(--ink)" strokeWidth="1.5"/><text x={x+9} y={y-8} fontSize="10" fill="var(--ink)">{id}</text></g>;})}
 </svg>
 </Widget>;}
