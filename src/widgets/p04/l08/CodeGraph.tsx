import { useState } from 'react';
import { Widget, Toggle, Legend, Readout } from '@/widgets/kit';
import type {Locale} from '@/lib/i18n';

// Datos producidos por autor14-attribution-prepare.py a partir de pesos y grafo verificables.
const experiment = {"index":26754,"source_ext":".c","nodes":[{"id":0,"kind":"BLOCK","code":"<empty>","attribution":0.1551426202058792},{"id":1,"kind":"METHOD","code":"","attribution":-1.7167936563491821},{"id":2,"kind":"METHOD_PARAMETER_IN","code":"OpKernelContext* context","attribution":1.3666739463806152},{"id":3,"kind":"METHOD_PARAMETER_OUT","code":"OpKernelContext* context","attribution":0.103214330971241},{"id":4,"kind":"METHOD_RETURN","code":"RET","attribution":-0.49082517623901367}],"edges":[{"source":1,"target":2,"type":"AST"},{"source":1,"target":0,"type":"AST"},{"source":1,"target":4,"type":"AST"},{"source":1,"target":3,"type":"AST"},{"source":1,"target":4,"type":"CFG"},{"source":1,"target":2,"type":"REACHING_DEF"},{"source":2,"target":3,"type":"REACHING_DEF"},{"source":2,"target":4,"type":"REACHING_DEF"}],"method":"integrated gradients en embedding, base cero, 64 pasos","logit":-0.8105413317680359,"baseline_logit":-0.2356511354446411,"completeness_residual":0.007697701454162598,"checkpoint_sha256":"39472e1f85614aef99adc6bbe398c2052a3ceb9dc8830f29ccc97e2f643e9b7e","graph_sha256":"18a8b504a4169bdaf1c8c737e8161726b5cdcff75775cac9841610d44d08fadc","seed":3,"epoch":3,"note":"Valores firmados de atribución, no localización validada ni explicación causal."};
type Relation = 'AST' | 'CFG' | 'REACHING_DEF';
const places = [{x:75,y:145},{x:180,y:45},{x:270,y:145},{x:75,y:290},{x:270,y:290}];
const names = ['Bloque vacío','Método','Parámetro entrada','Parámetro salida','Retorno'];
const shortKinds = ['BLOCK','METHOD','PARAM_IN','PARAM_OUT','METHOD_RETURN'];
const edgePaths = [
 'M205 67 L250 120', 'M155 67 L95 120',
 'M240 45 H352 V243 Q352 255 315 266', 'M120 45 H7 V243 Q7 255 25 266',
 'M240 55 H342 V237 Q342 252 300 266', 'M207 63 C260 65 280 85 277 120',
 'M244 170 C220 210 135 222 95 265', 'M270 170 L270 265'
];
const colors:Record<Relation,string>={AST:'var(--viz-1)',CFG:'var(--viz-2)',REACHING_DEF:'var(--viz-3)'};

export default function CodeGraph({locale='es'}:{locale?:Locale}){
 const english=locale==='en';
 const displayNames=english?['Empty block','Method','Input parameter','Output parameter','Return']:names;
 const [ast,setAst]=useState(true),[cfg,setCfg]=useState(true),[data,setData]=useState(true),[attr,setAttr]=useState(false);
 const visible:Record<Relation,boolean>={AST:ast,CFG:cfg,REACHING_DEF:data};
 const max=Math.max(...experiment.nodes.map(n=>Math.abs(n.attribution)),1e-30);
 return <Widget hint={english?'Enable relations and signed integrated attribution. The extracted graph contains no body statements.':'Activa relaciones y atribución integrada firmada. El grafo extraído no contiene las sentencias del cuerpo.'} onReset={()=>{setAst(true);setCfg(true);setData(true);setAttr(false)}}
 controls={<><Toggle label="AST" checked={ast} onChange={setAst}/><Toggle label={english?'Control flow':'Flujo de control'} checked={cfg} onChange={setCfg}/><Toggle label={english?'Data dependency':'Dependencia de datos'} checked={data} onChange={setData}/><Toggle label={english?'Signed attribution':'Atribución firmada'} checked={attr} onChange={setAttr}/></>}
 readouts={<><Readout label={english?'Visible relations':'Relaciones visibles'} value={String(experiment.edges.filter(e=>visible[e.type as Relation]).length)}/><Readout label={english?'Completeness residual':'Residuo de completitud'} value={experiment.completeness_residual.toExponential(2)}/></>}>
 <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{english?'Function ':'Función '}{experiment.index}{english?', temporal test. The extractor recovered five structural nodes; the original code body is not represented. The eight original relations are drawn; the model adds their inverses. Attributions concern the logit relative to zero reference embeddings.':', test temporal. El extractor recuperó cinco nodos estructurales; el cuerpo del código original no está representado. Se dibujan las ocho relaciones originales; el modelo añade sus inversas. Las atribuciones se refieren al logit, respecto a embeddings de referencia nulos.'}</p>
 <Legend items={[{label:'AST',color:colors.AST,kind:'line'},{label:'Control',color:colors.CFG,kind:'line'},{label:english?'Data':'Datos',color:colors.REACHING_DEF,kind:'line'},...(attr?[{label:english?'Positive attribution':'Atribución positiva',color:'var(--div-pos)',kind:'dot' as const},{label:english?'Negative attribution':'Atribución negativa',color:'var(--div-neg)',kind:'dot' as const}]:[])]}/>
 <svg viewBox="0 0 360 340" role="img" aria-label={english?'Actual extracted graph with five structural nodes; body not represented':'Grafo real extraído con cinco nodos estructurales; el cuerpo no está representado'} style={{width:'100%',maxWidth:420,display:'block',margin:'auto'}}>
 <defs>{Object.entries(colors).map(([key,color])=><marker key={key} id={`code-arrow-${key}`} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0 0 L7 3.5 L0 7 Z" fill={color}/></marker>)}</defs>
 {experiment.edges.map((e,i)=>visible[e.type as Relation]&&<path key={i} d={edgePaths[i]} fill="none" stroke={colors[e.type as Relation]} strokeWidth="2" strokeDasharray={e.type==='REACHING_DEF'?'4 3':undefined} markerEnd={`url(#code-arrow-${e.type})`}/>)}
 {experiment.nodes.map((n,i)=>{const p=places[i],intensity=Math.round(Math.abs(n.attribution)/max*65);return <g key={n.id}>
  <rect x={p.x-60} y={p.y-24} width="120" height="48" rx="8" fill={attr?`color-mix(in srgb, var(${n.attribution<0?'--div-neg':'--div-pos'}) ${intensity}%, var(--viz-surface))`:'var(--viz-surface)'} stroke="var(--line-strong)" strokeWidth="2"/>
  <text x={p.x} y={p.y-3} textAnchor="middle" fill="var(--ink)" fontSize="10">{displayNames[i]}</text>
  <text x={p.x} y={p.y+13} textAnchor="middle" fill="var(--ink)" fontSize="10">{attr?`${n.attribution>=0?'+':''}${n.attribution.toExponential(2)}`:shortKinds[i]}</text>
 </g>})}
 </svg>
 <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{english?'Integrated gradients, seed ':'Gradientes integrados, semilla '}{experiment.seed}{english?', best epoch ':', mejor época '}{experiment.epoch}. {english?'Colors show sign and relative intensity; they do not prove causality or locate a vulnerability.':'Los colores muestran signo e intensidad relativa; no prueban causalidad ni localizan una vulnerabilidad.'}</p>
 </Widget>;
}
