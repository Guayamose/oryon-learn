import type { Locale } from '@/lib/i18n';
import {useEffect,useState} from 'react';
import {Widget,Select,Segmented,Readout,num} from '@/widgets/kit';
import {patternData} from './patternData';

type Step={id:string;ms:number;tokens:number;deps:readonly string[]};
const labels:Record<string,string>={cadena:'Cadena',ruta:'Enrutador',paralelo:'Paralelización',orquestador:'Orquestador y trabajadores',evaluador:'Evaluador y optimizador'};
function metrics(nodes:Step[]){
 const finish:Record<string,number>={};
 for(const n of nodes)finish[n.id]=n.ms+Math.max(0,...n.deps.map(d=>finish[d]??0));
 return {critical:Math.max(...Object.values(finish)),tokens:nodes.reduce((s,n)=>s+n.tokens,0)};
}
export default function Patterns({ locale = 'es' }: { locale?: Locale }){
 const en = locale === 'en';
 const nodeLabels: Record<string, string> = { extraer: 'extract', resolver: 'solve', enrutar: 'route', 'trabajador 1': 'worker 1', 'trabajador 2': 'worker 2', 'trabajador 3': 'worker 3', combinar: 'combine', plan: 'plan', borrador: 'draft', evaluar: 'evaluate', revisar: 'revise', 'ruta previa': 'prior router' };
 const nodeLabel = (id: string) => en ? nodeLabels[id] ?? id : id;
 const [pattern,setPattern]=useState('cadena'),[compose,setCompose]=useState('no'),[step,setStep]=useState(0),[playing,setPlaying]=useState(false);
 const record=patternData.find(r=>r.pattern===pattern)!;
 const router=patternData.find(r=>r.pattern==='ruta')!.nodes[0];
 const nodes:Step[]=compose==='si'?[{...router,id:'ruta previa'},...record.nodes.map(n=>({...n,deps:n.deps.length?n.deps:['ruta previa']}))]:[...record.nodes];
 useEffect(()=>{if(!playing)return;const timer=setTimeout(()=>{if(step>=nodes.length-1)setPlaying(false);else setStep(step+1)},650);return()=>clearTimeout(timer)},[playing,step,nodes.length]);
 const m=metrics(nodes),depth:Record<string,number>={};
 for(const node of nodes)depth[node.id]=node.deps.length?1+Math.max(...node.deps.map(d=>depth[d])):0;
 const layers=Array.from({length:Math.max(...Object.values(depth))+1},(_,i)=>nodes.filter(n=>depth[n.id]===i));
 return <Widget locale={locale} layout="bottom" hint={en ? "One GSM8K question and one run per pattern on shared CPU. The parallel critical path is an estimate using durations measured serially." : "Una pregunta GSM8K y una ejecución por patrón en CPU compartida. El camino paralelo es una estimación con duraciones medidas en serie."} onReset={()=>{setPattern('cadena');setCompose('no');setPlaying(false);setStep(0);}}
 controls={<><Select label={en ? "Pattern" : "Patrón"} value={pattern} onChange={v=>{setPattern(v);setPlaying(false);setStep(0)}} options={Object.entries(labels).map(([value,label])=>({value,label:en ? ({cadena:'Chain',ruta:'Router',paralelo:'Parallelization',orquestador:'Orchestrator and workers',evaluador:'Evaluator and optimizer'} as Record<string,string>)[value] : label}))}/><Segmented label={en ? "Prior router" : "Enrutador previo"} value={compose} onChange={v=>{setCompose(v);setPlaying(false);setStep(0)}} options={[{value:'no',label:'No'},{value:'si',label:(en ? "Yes" : 'Sí')}]}/></>}
 readouts={<><Readout label={en ? "Estimated critical path (ms)" : "Camino estimado (ms)"} value={num(m.critical,0)}/><Readout label="Tokens" value={num(m.tokens,0)}/><Readout label={en ? "Hypothetical cost" : "Coste hipotético"} value={num(m.tokens/1000000,6)}/><Readout label={en ? "Exact match" : "Coincidencia exacta"} value={compose==='si'?(en ? "not run" : 'sin ejecutar'):record.exact?(en ? "yes" : 'sí'):'no'}/></>}>
 <div style={{padding:'1rem',color:'var(--ink)'}}><p><strong>{en ? "Question:" : "Pregunta:"}</strong> {record.question} <strong>{en ? "Reference:" : "Referencia:"}</strong> {record.gold}.</p>
 <p><button type="button" onClick={()=>{if(!playing&&step>=nodes.length-1)setStep(0);setPlaying(!playing)}}>{playing?(en ? "Pause" : 'Pausar'):(en ? "Animate steps" : 'Animar pasos')}</button> <span>{en ? "The animation illustrates order and does not replay the measured times." : "La animación ilustra el orden y no reproduce los tiempos medidos."}</span></p>
 <div tabIndex={0} aria-label={en ? "Step graph by level; scroll horizontally" : "Grafo de pasos por niveles; desplaza horizontalmente"} style={{display:'flex',alignItems:'center',gap:8,overflowX:'auto',padding:'0.5rem 0'}}>{layers.map((layer,i)=><div key={i} style={{display:'flex',alignItems:'center',gap:8}}>{i>0&&<span aria-hidden="true">→</span>}<div style={{display:'grid',gap:6}}>{layer.map(n=><span key={n.id} style={{whiteSpace:'nowrap',padding:'0.4rem 0.6rem',border:'1px solid var(--border)',borderRadius:6,background:'var(--surface-2)',fontWeight:nodes.findIndex(x=>x.id===n.id)===step?700:400,textDecoration:nodes.findIndex(x=>x.id===n.id)===step?'underline':'none'}}>{nodeLabel(n.id)}</span>)}</div></div>)}</div>
 <ol>{nodes.map(n=><li key={n.id}><strong>{nodeLabel(n.id)}</strong>: {n.ms} ms, {n.tokens} tokens; {en ? 'depends on' : 'depende de'} {n.deps.length?n.deps.map(nodeLabel).join(', '):(en ? "start" : 'inicio')}.</li>)}</ol>
 <p><strong>{en ? "Original run answer:" : "Respuesta de la ejecución original:"}</strong> {record.answer}</p>
 <p>{en ? "Illustrative cost is one unit per million tokens, not a price. The prior router combines separately measured traces. That composition was not run and its quality is unknown. Independent nodes were measured serially; the critical path assumes they could overlap without waiting." : "Coste ilustrativo: una unidad por millón de tokens, no un precio. El enrutador previo combina trazas medidas por separado: esa composición no se ejecutó y su calidad no se conoce. Los nodos independientes se midieron en serie; el camino crítico supone que podrían solaparse sin esperas."}</p></div>
 </Widget>;
}
