import {useState} from 'react';
import {Segmented, Slider, Widget, num, pct, useNarrow} from '@/widgets/kit';
import {analyze,explicitGraph,type GraphData,type GraphNode,type Pair} from './cluster-math';
import measured from './corpus-graph-data.json';

const toy=explicitGraph();
const corpus:GraphData={nodes:measured.nodes as GraphNode[],pairs:measured.pairs as Pair[],bands:measured.config.bands,rows:measured.config.rows,description:'Muestra del corpus'};
const nextSimilarity=corpus.pairs.reduce((best,p)=>p[2]<1?Math.max(best,p[2]):best,0);
function Drawing({graph,threshold}:{graph:GraphData;threshold:number}){
 const result=analyze(graph,threshold),narrow=useNarrow();
 const degree=Array(graph.nodes.length).fill(0) as number[];
 graph.pairs.forEach(([a,b,j,c])=>{if(c>0||j>=threshold){degree[a]++;degree[b]++}});
 const ranked=graph.nodes.map((node,i)=>({i,degree:degree[i],valid:node.signature!==null})).filter(x=>x.valid).sort((a,b)=>b.degree-a.degree||a.i-b.i);
 const selected=ranked.slice(0,12).map(x=>x.i),positions=new Map(selected.map((id,i)=>{const angle=2*Math.PI*i/Math.max(selected.length,1)-Math.PI/2;return [id,{x:Number((290+205*Math.cos(angle)).toFixed(3)),y:Number((165+115*Math.sin(angle)).toFixed(3))}]}));
 const visible=graph.pairs.filter(([a,b,j,c])=>positions.has(a)&&positions.has(b)&&(c>0||j>=threshold));
 const rows=graph.pairs.filter(([, ,j,c])=>c>0||j>=threshold).sort((a,b)=>b[2]-a[2]).slice(0,8);
 return <>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,170px),1fr))',gap:'.5rem'}}><div><strong>{result.candidates}</strong> {result.candidates===1?'candidato':'candidatos'} LSH</div><div><strong>{result.tp}</strong> {result.tp===1?'arista verificada':'aristas verificadas'}</div><div><strong>{result.fp}</strong> {result.fp===1?'candidato':'candidatos'} bajo umbral</div><div><strong>{result.fn}</strong> {result.fn===1?'par similar no candidato':'pares similares no candidatos'}</div><div><strong>{result.components.length}</strong> {result.components.length===1?'componente':'componentes'}, incluidos aislados</div></div>
  <svg viewBox="0 0 580 335" role="img" aria-label={`Grafo con ${selected.length} nodos visibles, ${result.tp} aristas verificadas en el conjunto completo`} style={{display:'block',width:'100%',height:'auto'}}>
   {visible.map(([a,b,j,c])=>{const p=positions.get(a)!,q=positions.get(b)!,confirmed=c>0&&j>=threshold,missed=c===0&&j>=threshold;return <line key={`${a}-${b}`} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={confirmed?'var(--viz-1)':missed?'var(--viz-3)':'var(--ink-2)'} strokeWidth={confirmed?3:2} strokeDasharray={confirmed?undefined:'6 5'}><title>{`${graph.nodes[a].id} y ${graph.nodes[b].id}: J=${num(j,3)}, ${c} bandas`}</title></line>})}
   {selected.map(i=>{const p=positions.get(i)!;return <g key={i}><circle cx={p.x} cy={p.y} r="13" fill="var(--surface)" stroke="var(--viz-1)" strokeWidth="3"/><text x={p.x} y={p.y+4} textAnchor="middle" fill="var(--ink)" fontSize={narrow?14:12}>{selected.length<=3?graph.nodes[i].id:String(i+1)}</text><title>{`${graph.nodes[i].id}, ${graph.nodes[i].source}`}</title></g>})}
  </svg>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}><span style={{color:'var(--viz-1)'}}>●</span> Arista candidata y verificada · línea gris discontinua: candidato rechazado · <span style={{color:'var(--viz-3)'}}>●</span> línea discontinua: par sobre umbral que LSH no propuso.</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>El dibujo muestra {selected.length} de {graph.nodes.filter(x=>x.signature!==null).length} documentos válidos, priorizando los de mayor número de relaciones; en el corpus, cada número es la posición del documento en el JSON más uno. Los recuentos y componentes incluyen todas las parejas válidas. Los nodos sin shingles no reciben una semejanza Jaccard definida y se excluyen del análisis.</p>
  {result.witness&&<p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Cadena transitiva: {graph.nodes[result.witness[0]].id} y {graph.nodes[result.witness[1]].id} comparten componente pero tienen J = {num(result.witness[2],3)}, por debajo del umbral. La conectividad no implica que cada par del clúster sea similar.</p>}
  {!result.witness&&<p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>No aparece una cadena con extremos bajo el umbral en este conjunto y estado.</p>}
  <div style={{fontSize:'var(--text-xs)',color:'var(--ink-2)',display:'grid',gap:'.25rem'}}>{rows.map(([a,b,j,c])=><div key={`${a}-${b}`}>{graph.nodes[a].id} / {graph.nodes[b].id}: J = {num(j,3)} · {c} bandas · {c===0?'no candidato':j>=threshold?'candidato verificado':'candidato rechazado'}</div>)}{rows.length===0&&<div>No hay relaciones para mostrar con este umbral.</div>}</div>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Precisión de candidatos {result.tp+result.fp?pct(result.tp/(result.tp+result.fp),1):'no definida'} · exhaustividad {result.tp+result.fn?pct(result.tp/(result.tp+result.fn),1):'no definida'}. El umbral se aplica al Jaccard exacto después de generar candidatos; cambiarlo no recalcula las firmas ni las bandas.</p>
 </>;
}
export default function DedupClusterExplorer(){
 const [threshold,setThreshold]=useState(.6),[mode,setMode]=useState<'corpus'|'example'>('corpus');
 const graph=mode==='corpus'?corpus:toy;
 return <Widget layout="bottom" hint="Cambia el umbral y distingue candidatos, verificación y componentes." onReset={()=>{setThreshold(.6);setMode('corpus')}} controls={<><Segmented label="Datos" value={mode} onChange={setMode} options={[{value:'corpus',label:'Corpus medido'},{value:'example',label:'Tres conjuntos'}]}/><Slider label="Umbral de Jaccard" value={threshold} min={.1} max={.95} step={.05} onChange={setThreshold} format={v=>num(v,2)}/></>}>
  {mode==='corpus'?<p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Muestra medida: {graph.nodes.length} documentos redactados del laboratorio anterior, {graph.pairs.length} pares válidos, shingles de {measured.config.shingle_words} palabras, {graph.bands} bandas de {graph.rows} filas y semilla {measured.config.seed}. Solo se observó un candidato, un duplicado exacto; la mayor semejanza no exacta es {num(nextSimilarity,4)}. Esta muestra no demuestra cadenas transitivas ni representa toda la web.</p>:<p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Modelo matemático explícito: A={'{1,2,3,4}'}, B={'{1,2,3,4,5}'} y C={'{2,3,4,5,6}'}. Se calculan firmas de 16 mínimos en 8 bandas de 2, con funciones deterministas hᵢ(x) = ((1 + (31i + 13) mod 100)x + (47i + 11) mod 101) mod 101. Este ejemplo no es una medición de corpus.</p>}
  <Drawing graph={graph} threshold={threshold}/>
  {mode==='corpus'&&<p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>La firma utiliza un prehash finito y el Jaccard exacto se verifica con tuplas completas de palabras, no con el prehash. Datos exportados sin textos ni PII; el JSON conserva semilla, parámetros y hashes de procedencia. La muestra incluye dos páginas WARC y documentos FineWeb ya filtrados.</p>}
 </Widget>;
}
