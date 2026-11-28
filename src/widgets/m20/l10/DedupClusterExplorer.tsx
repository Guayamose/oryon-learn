import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Segmented, Slider, Widget, num, pct, useNarrow} from '@/widgets/kit';
import {analyze,explicitGraph,type GraphData,type GraphNode,type Pair} from './cluster-math';
import measured from './corpus-graph-data.json';

const toy=explicitGraph();
const corpus:GraphData={nodes:measured.nodes as GraphNode[],pairs:measured.pairs as Pair[],bands:measured.config.bands,rows:measured.config.rows,description:'Muestra del corpus'};
const nextSimilarity=corpus.pairs.reduce((best,p)=>p[2]<1?Math.max(best,p[2]):best,0);
function Drawing({graph,threshold,locale='es'}:{graph:GraphData;threshold:number;locale?:Locale}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const result=analyze(graph,threshold),narrow=useNarrow();
 const degree=Array(graph.nodes.length).fill(0) as number[];
 graph.pairs.forEach(([a,b,j,c])=>{if(c>0||j>=threshold){degree[a]++;degree[b]++}});
 const ranked=graph.nodes.map((node,i)=>({i,degree:degree[i],valid:node.signature!==null})).filter(x=>x.valid).sort((a,b)=>b.degree-a.degree||a.i-b.i);
 const selected=ranked.slice(0,12).map(x=>x.i),positions=new Map(selected.map((id,i)=>{const angle=2*Math.PI*i/Math.max(selected.length,1)-Math.PI/2;return [id,{x:Number((290+205*Math.cos(angle)).toFixed(3)),y:Number((165+115*Math.sin(angle)).toFixed(3))}]}));
 const visible=graph.pairs.filter(([a,b,j,c])=>positions.has(a)&&positions.has(b)&&(c>0||j>=threshold));
 const rows=graph.pairs.filter(([, ,j,c])=>c>0||j>=threshold).sort((a,b)=>b[2]-a[2]).slice(0,8);
 return <>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,170px),1fr))',gap:'.5rem'}}><div><strong>{result.candidates}</strong> {result.candidates===1?tr("candidato"):tr("candidatos")} LSH</div><div><strong>{result.tp}</strong> {result.tp===1?tr("arista verificada"):tr("aristas verificadas")}</div><div><strong>{result.fp}</strong> {result.fp===1?tr("candidato"):tr("candidatos")} {" "}{tr("bajo umbral")}{""}</div><div><strong>{result.fn}</strong> {result.fn===1?tr("par similar no candidato"):tr("pares similares no candidatos")}</div><div><strong>{result.components.length}</strong> {result.components.length===1?tr("componente"):tr("componentes")}{""}{tr(", incluidos aislados")}{""}</div></div>
  <svg viewBox="0 0 580 335" role="img" aria-label={`${en ? "Graph with " : "Grafo con "}${selected.length}${en ? " visible nodes, " : " nodos visibles, "}${result.tp}${en ? " verified edges in the full set" : " aristas verificadas en el conjunto completo"}`} style={{display:'block',width:'100%',height:'auto'}}>
   {visible.map(([a,b,j,c])=>{const p=positions.get(a)!,q=positions.get(b)!,confirmed=c>0&&j>=threshold,missed=c===0&&j>=threshold;return <line key={`${a}-${b}`} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={confirmed?'var(--viz-1)':missed?'var(--viz-3)':'var(--ink-2)'} strokeWidth={confirmed?3:2} strokeDasharray={confirmed?undefined:'6 5'}><title>{`${graph.nodes[a].id}${en ? " and " : " y "}${graph.nodes[b].id}: J=${num(j,3)}, ${c}${en ? " bands" : " bandas"}`}</title></line>})}
   {selected.map(i=>{const p=positions.get(i)!;return <g key={i}><circle cx={p.x} cy={p.y} r="13" fill="var(--surface)" stroke="var(--viz-1)" strokeWidth="3"/><text x={p.x} y={p.y+4} textAnchor="middle" fill="var(--ink)" fontSize={narrow?14:12}>{selected.length<=3?graph.nodes[i].id:String(i+1)}</text><title>{`${graph.nodes[i].id}, ${graph.nodes[i].source}`}</title></g>})}
  </svg>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}><span style={{color:'var(--viz-1)'}}>●</span> {" "}{tr("Arista candidata y verificada · línea gris discontinua: candidato rechazado ·")}{" "}<span style={{color:'var(--viz-3)'}}>●</span> {" "}{tr("línea discontinua: par sobre umbral que LSH no propuso.")}{""}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("El dibujo muestra")}{" "}{selected.length} {" "}{tr("de")}{" "}{graph.nodes.filter(x=>x.signature!==null).length} {" "}{tr("documentos válidos, priorizando los de mayor número de relaciones; en el corpus, cada número es la posición del documento en el JSON más uno. Los recuentos y componentes incluyen todas las parejas válidas. Los nodos sin shingles no reciben una semejanza Jaccard definida y se excluyen del análisis.")}{""}</p>
  {result.witness&&<p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Cadena transitiva:")}{" "}{graph.nodes[result.witness[0]].id} {" "}{tr("y")}{" "}{graph.nodes[result.witness[1]].id} {" "}{tr("comparten componente pero tienen J =")}{" "}{num(result.witness[2],3)}{""}{tr(", por debajo del umbral. La conectividad no implica que cada par del clúster sea similar.")}{""}</p>}
  {!result.witness&&<p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("No aparece una cadena con extremos bajo el umbral en este conjunto y estado.")}{""}</p>}
  <div style={{fontSize:'var(--text-xs)',color:'var(--ink-2)',display:'grid',gap:'.25rem'}}>{rows.map(([a,b,j,c])=><div key={`${a}-${b}`}>{graph.nodes[a].id} / {graph.nodes[b].id}: J = {num(j,3)} · {c} {" "}{tr("bandas ·")}{" "}{c===0?tr("no candidato"):j>=threshold?tr("candidato verificado"):tr("candidato rechazado")}</div>)}{rows.length===0&&<div>{""}{tr("No hay relaciones para mostrar con este umbral.")}{""}</div>}</div>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Precisión de candidatos")}{" "}{result.tp+result.fp?pct(result.tp/(result.tp+result.fp),1):tr("no definida")} {" "}{tr("· exhaustividad")}{" "}{result.tp+result.fn?pct(result.tp/(result.tp+result.fn),1):tr("no definida")}{""}{tr(". El umbral se aplica al Jaccard exacto después de generar candidatos; cambiarlo no recalcula las firmas ni las bandas.")}{""}</p>
 </>;
}
export default function DedupClusterExplorer({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [threshold,setThreshold]=useState(.6),[mode,setMode]=useState<'corpus'|'example'>('corpus');
 const graph=mode==='corpus'?corpus:toy;
 return <Widget locale={locale} layout="bottom" hint={tr("Cambia el umbral y distingue candidatos, verificación y componentes.")} onReset={()=>{setThreshold(.6);setMode('corpus')}} controls={<><Segmented label={tr("Datos")} value={mode} onChange={setMode} options={[{value:'corpus',label:tr("Corpus medido")},{value:'example',label:tr("Tres conjuntos")}]}/><Slider label={tr("Umbral de Jaccard")} value={threshold} min={.1} max={.95} step={.05} onChange={setThreshold} format={v=>num(v,2)}/></>}>
  {mode==='corpus'?<p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Muestra medida:")}{" "}{graph.nodes.length} {" "}{tr("documentos redactados del laboratorio anterior,")}{" "}{graph.pairs.length} {" "}{tr("pares válidos, shingles de")}{" "}{measured.config.shingle_words} {" "}{tr("palabras,")}{" "}{graph.bands} {" "}{tr("bandas de")}{" "}{graph.rows} {" "}{tr("filas y semilla")}{" "}{measured.config.seed}{""}{tr(". Solo se observó un candidato, un duplicado exacto; la mayor semejanza no exacta es")}{" "}{num(nextSimilarity,4)}{""}{tr(". Esta muestra no demuestra cadenas transitivas ni representa toda la web.")}{""}</p>:<p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Modelo matemático explícito: A=")}{""}{'{1,2,3,4}'}, B={'{1,2,3,4,5}'} y C={'{2,3,4,5,6}'}{""}{tr(". Se calculan firmas de 16 mínimos en 8 bandas de 2, con funciones deterministas hᵢ(x) = ((1 + (31i + 13) mod 100)x + (47i + 11) mod 101) mod 101. Este ejemplo no es una medición de corpus.")}{""}</p>}
  <Drawing locale={locale} graph={graph} threshold={threshold}/>
  {mode==='corpus'&&<p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("La firma utiliza un prehash finito y el Jaccard exacto se verifica con tuplas completas de palabras, no con el prehash. Datos exportados sin textos ni PII; el JSON conserva semilla, parámetros y hashes de procedencia. La muestra incluye dos páginas WARC y documentos FineWeb ya filtrados.")}{""}</p>}
 </Widget>;
}
