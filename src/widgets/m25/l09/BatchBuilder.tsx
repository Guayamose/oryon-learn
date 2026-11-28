import { useState } from 'react';
import { Widget, Toggle, Readout, Legend, useWidth, r2 } from '@/widgets/kit';

const GRAPHS=[{n:2,edges:[[0,1],[1,0]]},{n:3,edges:[[0,1],[1,2],[2,0]]},{n:1,edges:[]}];

/** Construye una unión disjunta y muestra errores al omitir los desplazamientos. */
export default function BatchBuilder({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en=locale==='en';
  const [active,setActive]=useState([true,true,true]),[bad,setBad]=useState(false),[ref,w]=useWidth<HTMLDivElement>(500,240);
  const nodes:{graph:number,local:number}[]=[], edges:{u:number,v:number,owner:number}[]=[];
  for(let g=0;g<GRAPHS.length;g++) if(active[g]) {
    const offset=nodes.length;for(let i=0;i<GRAPHS[g].n;i++)nodes.push({graph:g,local:i});
    for(const [a,b] of GRAPHS[g].edges)edges.push({u:a+(bad?0:offset),v:b+(bad?0:offset),owner:g});
  }
  const crossed=edges.filter(e=>nodes[e.u]?.graph!==nodes[e.v]?.graph).length;
  const wrong=edges.filter(e=>nodes[e.u]?.graph!==e.owner||nodes[e.v]?.graph!==e.owner).length;
  const activeIds=active.map((yes,i)=>yes?i:-1).filter(i=>i>=0);
  const byGraph=GRAPHS.map((_,g)=>nodes.map((node,i)=>node.graph===g?i:-1).filter(i=>i>=0));
  const h=230, pos=nodes.map((node)=>{const group=byGraph[node.graph], col=(node.graph+0.5)/3;return [r2(w*col),r2(35+(node.local+1)*160/(group.length+1))];});
  return <Widget locale={locale} layout="bottom" hint={en ? 'Enable graphs and try omitting the offset. Some incorrect edges can remain within the wrong graph without crossing its boundary.' : 'Activa grafos y prueba omitir el desplazamiento. Algunas aristas erróneas pueden quedar dentro del grafo equivocado sin cruzar la frontera.'} onReset={()=>{setActive([true,true,true]);setBad(false);}}
    controls={<>{GRAPHS.map((_,i)=><Toggle key={i} label={en ? `Include graph ${i+1}` : `Incluir grafo ${i+1}`} checked={active[i]} onChange={value=>setActive(active.map((x,j)=>j===i?value:x))}/>)}<Toggle label={en ? 'Omit offset' : 'Omitir desplazamiento'} checked={bad} onChange={setBad}/></>}
    readouts={<><Readout label={en ? 'Nodes' : 'Nodos'} value={String(nodes.length)}/><Readout label={en ? 'Cross graphs' : 'Cruzan grafos'} value={String(crossed)}/><Readout label={en ? 'Assigned to wrong graph' : 'Asignadas al grafo incorrecto'} value={String(wrong)}/></>}>
    <div ref={ref} style={{minWidth:0}}><svg width={w} height={h} role="img" aria-label={en ? 'Batch as union of graphs with global indices' : 'Lote como unión de grafos con índices globales'}>
      <defs><marker id="batch-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z" fill="var(--ink-2)"/></marker></defs>
      {[0,1,2].map(g=><text key={g} x={r2(w*(g+0.5)/3)} y="18" textAnchor="middle" fill="var(--ink)" fontSize="12">{`G${g+1}`}</text>)}
      {edges.map((e,i)=>{const err=nodes[e.u]?.graph!==e.owner||nodes[e.v]?.graph!==e.owner, [x1,y1]=pos[e.u], [x2,y2]=pos[e.v], dx=x2-x1,dy=y2-y1,len=Math.hypot(dx,dy)||1,offset=nodes[e.u]?.graph===nodes[e.v]?.graph?22:0;const mx=(x1+x2)/2-dy/len*offset,my=(y1+y2)/2+dx/len*offset;return <path key={i} d={`M ${r2(x1+dx/len*15)} ${r2(y1+dy/len*15)} Q ${r2(mx)} ${r2(my)} ${r2(x2-dx/len*18)} ${r2(y2-dy/len*18)}`} fill="none" stroke={err?'var(--viz-8)':'var(--viz-1)'} strokeWidth="2" markerEnd="url(#batch-arrow)"/>;})}
      {pos.map(([x,y],i)=><g key={i}><circle cx={x} cy={y} r="14" fill="var(--surface)" stroke="var(--ink-2)"/><text x={x} y={y+4} textAnchor="middle" fill="var(--ink)" fontSize="11">{i}</text></g>)}
    </svg></div>
    <Legend items={[{label:en?'Correct edge':'Arista correcta',color:'var(--viz-1)',kind:'line'},{label:en?'Wrong index':'Índice equivocado',color:'var(--viz-8)',kind:'line'}]}/>
    <div style={{fontFamily:'var(--font-mono)',fontSize:'0.8rem',color:'var(--ink)',overflowX:'auto',lineHeight:1.7}}><div>x = [{nodes.map(n=>`[${n.graph+1}, ${n.local}]`).join(', ')}]</div><div>batch = [{nodes.map(n=>activeIds.indexOf(n.graph)).join(', ')}]</div><div>edge_index = [{edges.map(e=>e.u).join(', ')}] / [{edges.map(e=>e.v).join(', ')}]</div></div>
  </Widget>;
}
