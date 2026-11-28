import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Readout } from '@/widgets/kit';

type Graph='camino'|'estrella';
const permutations=(a:number[]):number[][]=>a.length===0?[[]]:a.flatMap((v,i)=>permutations([...a.slice(0,i),...a.slice(i+1)]).map(p=>[v,...p]));
const all=permutations([0,1,2,3,4]);
function adjacent(graph:Graph,a:number,b:number){return graph==='camino'?Math.abs(a-b)===1:(a===0||b===0)&&a!==b;}
function isBfs(graph:Graph,p:number[]){
  const visited=new Set([p[0]]), queue=[p[0]], output:number[]=[];
  while(queue.length){
    const u=queue.shift()!;output.push(u);
    const candidates=p.filter(v=>!visited.has(v)&&adjacent(graph,u,v));
    for(const v of candidates){visited.add(v);queue.push(v);}
  }
  return output.every((v,i)=>v===p[i]);
}
function key(graph:Graph,p:number[]){return p.flatMap(a=>p.map(b=>Number(adjacent(graph,a,b)))).join('');}

/** Enumera órdenes etiquetados y matrices distintas de un camino o estrella. */
export default function BfsOrders({locale='es'}:{locale?:'es'|'en'}) { const en=locale==='en';
  const [graph,setGraph]=useState<Graph>('camino'),[onlyBfs,setOnlyBfs]=useState(false),[index,setIndex]=useState(0);
  const orders=useMemo(()=>onlyBfs?all.filter(p=>isBfs(graph,p)):all,[graph,onlyBfs]);
  const chosen=orders[Math.min(index,orders.length-1)];
  const distinct=new Set(orders.map(p=>key(graph,p))).size;
  return <Widget locale={locale} hint={en?"Enable BFS and traverse orders; compare sequence count with distinct matrix count.":"Activa BFS y recorre los órdenes; compara el número de secuencias con el de matrices distintas."} onReset={()=>{setGraph('camino');setOnlyBfs(false);setIndex(0);}}
    controls={<><Segmented label={en?"Graph":"Grafo"} value={graph} onChange={v=>{setGraph(v);setIndex(0);}} options={[{value:'camino',label:en?'Path':'Camino'},{value:'estrella',label:en?'Star':'Estrella'}]}/>
      <Toggle label={en?"BFS orders only":"Solo órdenes BFS"} checked={onlyBfs} onChange={v=>{setOnlyBfs(v);setIndex(0);}}/>
      <Slider label={en?"Order":"Orden"} value={Math.min(index,orders.length-1)} min={0} max={orders.length-1} step={1} onChange={setIndex}/></>}
    readouts={<><Readout label={en?"Sequences":"Secuencias"} value={String(orders.length)}/><Readout label={en?"Distinct matrices":"Matrices distintas"} value={String(distinct)}/><Readout label={en?"Nodes in order":"Nodos en orden"} value={chosen.join(' → ')}/></>}>
    <svg viewBox="0 0 320 300" style={{display:'block',width:'100%'}} role="img" aria-label={en?"Adjacency matrix in the chosen order":"Matriz de adyacencia en el orden escogido"}>
      {chosen.map((v,i)=><text key={`r${i}`} x="50" y={68+i*42} textAnchor="middle" fill="var(--ink)" fontSize="15">{v}</text>)}
      {chosen.map((v,i)=><text key={`c${i}`} x={90+i*42} y="35" textAnchor="middle" fill="var(--ink)" fontSize="15">{v}</text>)}
      {chosen.flatMap((a,i)=>chosen.map((b,j)=><rect key={`${i},${j}`} x={70+j*42} y={45+i*42} width="40" height="40" fill={adjacent(graph,a,b)?'var(--viz-1)':'var(--surface-2)'} stroke="var(--line)"/>))}
    </svg>
  </Widget>;
}
