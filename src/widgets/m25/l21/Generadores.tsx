import { useState } from 'react';
import { Widget, Segmented, Button, Readout } from '@/widgets/kit';
type G='c4'|'d4'|'cubo';
type M=number[][];
const I:M=[[1,0,0],[0,1,0],[0,0,1]], rz:M=[[0,-1,0],[1,0,0],[0,0,1]], rx:M=[[1,0,0],[0,0,-1],[0,1,0]], flip:M=[[1,0,0],[0,-1,0],[0,0,1]];
const mul=(a:M,b:M)=>a.map(row=>b[0].map((_,j)=>row.reduce((sum,x,k)=>sum+x*b[k][j],0)));
const key=(a:M)=>a.flat().join(',');
const generators:Record<G,M[]>={c4:[rz],d4:[rz,flip],cubo:[rz,rx]};
const names:Record<G,string[]>={c4:['Giro z 90°'],d4:['Giro z 90°','Reflexión'],cubo:['Giro z 90°','Giro x 90°']};
function closure(g:G){const found:M[]=[I]; const seen=new Set([key(I)]);for(let i=0;i<found.length;i++){for(const gen of generators[g]){const next=mul(found[i],gen), k=key(next);if(!seen.has(k)){seen.add(k);found.push(next);}}}return found;}
const groups:Record<G,M[]>={c4:closure('c4'),d4:closure('d4'),cubo:closure('cubo')};
export default function Generadores({locale='es'}:{locale?:'es'|'en'}) { const en=locale==='en';
 const [group,setGroup]=useState<G>('c4');const [current,setCurrent]=useState<M>(I);const [seen,setSeen]=useState<string[]>([key(I)]);const [edges,setEdges]=useState<[string,string][]>([]);
 const all=groups[group], currentIndex=all.findIndex(m=>key(m)===key(current));
 function select(g:G){setGroup(g);setCurrent(I);setSeen([key(I)]);setEdges([]);}
 function apply(gen:M){const next=mul(current,gen),k=key(next);setSeen(old=>old.includes(k)?old:[...old,k]);setEdges(old=>[...old,[key(current),k]]);setCurrent(next);}
 const pos=(i:number)=>{const a=2*Math.PI*i/all.length-Math.PI/2;return [180+130*Math.cos(a),160+130*Math.sin(a)];};
 const points=group==='cubo'?Array.from({length:8},(_,i)=>[i&1?1:-1,i&2?1:-1,i&4?1:-1]):[[1,0,0],[0,.8,0],[-.65,-.3,0]];
 const projected=points.map(p=>{const v=current.map(row=>row.reduce((sum,a,j)=>sum+a*p[j],0));return [80+48*(v[0]+.4*v[2]),80-48*(v[1]+.3*v[2])];});
 const figureEdges=group==='cubo'?Array.from({length:8},(_,i)=>[1,2,4].filter(bit=>(i&bit)===0).map(bit=>[i,i|bit])).flat():[[0,1],[1,2],[2,0]];
 return <Widget locale={locale} hint={en?"Apply generators: traversed Cayley-graph elements and transitions appear.":"Aplica generadores: aparecen los elementos y transiciones recorridos del grafo de Cayley."} onReset={()=>select('c4')}
 controls={<><Segmented label={en?"Group":"Grupo"} value={group} onChange={select} options={[{value:'c4',label:'C₄'},{value:'d4',label:'D₄'},{value:'cubo',label:en?'Cube':'Cubo'}]}/>{generators[group].map((gen,i)=><Button key={i} onClick={()=>apply(gen)}>{en?({'Giro z 90°':'Rotate z 90°','Giro x 90°':'Rotate x 90°','Reflexión':'Reflection'} as Record<string,string>)[names[group][i]]:names[group][i]}</Button>)}</>}
 readouts={<><Readout label={en?"Elements discovered":"Elementos descubiertos"} value={`${seen.length} / ${all.length}`}/><Readout label={en?"Current element":"Elemento actual"} value={String(currentIndex)}/></>}>
 <div style={{padding:'1rem',color:'var(--ink)'}}><svg viewBox="0 0 360 320" role="img" aria-label={en?"Cayley graph: discovered elements and visited transitions":"Grafo de Cayley: elementos descubiertos y transiciones visitadas"} style={{width:'100%',maxHeight:'20rem'}}>{edges.map(([a,b],i)=>{const ia=all.findIndex(m=>key(m)===a),ib=all.findIndex(m=>key(m)===b),[x,y]=pos(ia),[xx,yy]=pos(ib);return <line key={i} x1={x} y1={y} x2={xx} y2={yy} stroke="var(--ink-2)" strokeWidth="2"/>;})}{all.map((m,i)=>{const [x,y]=pos(i),shown=seen.includes(key(m));return <g key={i}><circle cx={x} cy={y} r={all.length>10?14:15} fill={i===currentIndex?'var(--viz-1)':shown?'var(--viz-2)':'var(--viz-surface)'} stroke="var(--ink-2)"/><text x={x} y={y+5} textAnchor="middle" fontSize="16" fill="var(--ink)">{i}</text></g>;})}</svg><p>{en?"Transformed figure and current matrix:":"Figura transformada y matriz actual:"}</p><svg viewBox="0 0 160 160" role="img" aria-label={en?"Figure transformed by the current matrix, with a marked vertex":"Figura transformada por la matriz actual, con un vértice señalado"} style={{width:'100%',height:'auto',maxHeight:'10rem'}}>{figureEdges.map(([i,j],k)=><line key={k} x1={projected[i][0]} y1={projected[i][1]} x2={projected[j][0]} y2={projected[j][1]} stroke="var(--ink-2)" strokeWidth="3"/>)}<circle cx={projected[0][0]} cy={projected[0][1]} r="5" fill="var(--viz-1)"/></svg><table style={{textAlign:'center',borderCollapse:'collapse'}}><tbody>{current.map((row,i)=><tr key={i}>{row.map((x,j)=><td key={j} style={{padding:'0.2rem 0.8rem'}}>{x}</td>)}</tr>)}</tbody></table><p style={{color:'var(--ink-2)'}}>{en?"Each button computes the current matrix multiplied on the right by the generator exactly. Thus ρ(gh) = ρ(g)ρ(h); elements and edges are discovered by traversing them. D₄ has eight elements; proper cube rotations have 24.":"Cada botón calcula exactamente la matriz actual multiplicada a la derecha por el generador. Así ρ(gh) = ρ(g)ρ(h); los elementos y aristas claros se descubren al recorrerlos. D₄ tiene ocho elementos; las rotaciones propias del cubo, 24."}</p></div>
 </Widget>;
}
