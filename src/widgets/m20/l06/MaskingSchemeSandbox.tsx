import { useMemo, useState } from 'react';
import { Button, Segmented, Select, Slider, Widget, rng } from '@/widgets/kit';
import { attention, maskedLanguage, spanCorrupt } from './lib';

type Scheme='causal'|'mlm'|'span'|'prefix'|'fim';
type View='entrada'|'decoder'|'cruzada';
const TOKENS=['La','red','lee','el','texto','y','aprende','a','predecir','la','palabra','.'];
const options:{value:Scheme;label:string}[]=[{value:'causal',label:'Causal'},{value:'mlm',label:'MLM'},{value:'span',label:'Spans T5'},{value:'prefix',label:'Prefix LM'},{value:'fim',label:'FIM PSM'}];
const cell={padding:'.22rem',border:'1px solid var(--line)',textAlign:'center' as const,minWidth:'1.4rem',fontSize:'var(--text-xs)'};
function chips(values:(string|null)[],name:string){return <div aria-label={name} style={{display:'flex',flexWrap:'wrap',gap:'.3rem'}}>{values.map((x,i)=><span key={i} style={{padding:'.2rem .35rem',border:`1px solid ${x===null?'var(--line)':'var(--viz-1)'}`,background:x===null?'var(--surface-2)':'var(--surface)',borderRadius:'.3rem',overflowWrap:'anywhere',fontSize:'var(--text-sm)'}}>{x??'·'}</span>)}</div>;}
export default function MaskingSchemeSandbox(){
 const [scheme,setScheme]=useState<Scheme>('mlm'),[rate,setRate]=useState(15),[mean,setMean]=useState(3),[seed,setSeed]=useState(606),[view,setView]=useState<View>('entrada');
 const mlm=useMemo(()=>maskedLanguage(TOKENS,rate/100,rng(seed)),[rate,seed]);
 const spans=useMemo(()=>spanCorrupt(TOKENS,rate/100,mean,rng(seed)),[rate,mean,seed]);
 const prefix=Math.max(1,Math.min(TOKENS.length-1,Math.round(TOKENS.length*(1-rate/100))));
 const p=4,q=8,fim=['<PRE>',...TOKENS.slice(0,p),'<SUF>',...TOKENS.slice(q),'<MID>',...TOKENS.slice(p,q),'<EOT>'];
 const input=scheme==='mlm'?mlm.input:scheme==='span'?spans.input:scheme==='fim'?fim:TOKENS;
 const target:(string|null)[]=scheme==='mlm'?mlm.labels:scheme==='span'?spans.target:scheme==='prefix'?TOKENS.slice(prefix):input.slice(1);
 const supervised=target.filter(x=>x!==null).length;
 const branch=scheme==='mlm'?mlm.branches.reduce((a,x)=>{if(x!=='none')a[x]++;return a;},{mask:0,random:0,unchanged:0}):null;
 const rows=scheme==='span'&&view!=='entrada'?target.length:input.length,cols=scheme==='span'&&view==='cruzada'?input.length:rows;
 const allows=(i:number,j:number)=>scheme==='span'?(view==='entrada'||view==='cruzada'||j<=i):attention(scheme==='mlm'?'full':scheme==='prefix'?'prefix':'causal',i,j,prefix);
 const matrixName=scheme==='span'?(view==='entrada'?'Encoder bidireccional':view==='decoder'?'Decoder causal':'Decoder a encoder, atención cruzada'):scheme==='mlm'?'Encoder bidireccional':scheme==='prefix'?'Prefijo bidireccional y continuación causal':'Atención causal';
 const change=(s:Scheme)=>{setScheme(s);setView('entrada');};
 return <Widget layout="bottom" hint="Elige objetivo y compara señal supervisada y direcciones de atención sobre una secuencia explícita." onReset={()=>{setScheme('mlm');setRate(15);setMean(3);setSeed(606);setView('entrada');}} controls={<>
  <Select label="Objetivo" value={scheme} onChange={change} options={options}/>
  <Slider label="Tasa elegida" value={rate} min={5} max={50} step={5} onChange={setRate} format={x=>`${x} %`} disabled={scheme==='causal'||scheme==='fim'}/>
  <Slider label="Longitud media de span solicitada" value={mean} min={1} max={6} step={1} onChange={setMean} format={x=>String(x)} disabled={scheme!=='span'}/>
  <Button onClick={()=>setSeed(seed+1)}>Otra muestra</Button>
 </>} readouts={<><div><span style={{color:'var(--ink-2)'}}>Objetivos supervisados</span><br/><strong>{supervised}</strong></div><div><span style={{color:'var(--ink-2)'}}>Entradas representadas</span><br/><strong>{input.length}</strong></div><div><span style={{color:'var(--ink-2)'}}>Semilla</span><br/><strong>{seed}</strong></div></>}>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>La frase usa {TOKENS.length} unidades didácticas, no un tokenizador real. Las celdas con · en MLM no contribuyen a la pérdida.</p>
  <strong>Entrada</strong>{chips(input,'Entrada del objetivo')}
  <p style={{margin:'.7rem 0 .25rem'}}><strong>{scheme==='mlm'?'Etiquetas por posición':'Objetivos supervisados'}</strong></p>{chips(target,'Objetivos')}
  {branch&&<p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>En esta muestra: {branch.mask} MASK, {branch.random} sustituciones aleatorias y {branch.unchanged} sin cambiar. Entre posiciones elegidas, las probabilidades son 80 %, 10 % y 10 %, no cuotas exactas por frase. La sustitución uniforme usa las unidades de esta frase y puede coincidir con la original.</p>}
  {scheme==='span'&&<p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>Se eligieron {spans.mask.filter(Boolean).length} unidades en {spans.spans} {spans.spans===1?'span':'spans'}. Siguiendo el ejemplo del artículo, el objetivo incluye un centinela por span y un centinela final; no incluye EOS. En esta frase corta el redondeo y las restricciones alteran la longitud media observada.</p>}
  {scheme==='prefix'&&<p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>Las primeras {prefix} unidades forman un prefijo bidireccional; la pérdida se aplica a la continuación. La tasa controla el tamaño aproximado de esa continuación.</p>}
  {scheme==='fim'&&<p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>Se usa PSM sobre cortes fijos de cuatro unidades. Como ilustración de preentrenamiento causal se supervisa toda la secuencia desplazada, incluidos los centinelas; al completar en inferencia se pide solo el medio. No se cuenta un primer objetivo sin BOS.</p>}
  {scheme==='causal'&&<p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>Sin BOS adicional, cada entrada salvo la última predice el siguiente token: {TOKENS.length-1} objetivos.</p>}
  {scheme==='span'&&<Segmented label="Matriz de T5" value={view} onChange={setView} options={[{value:'entrada',label:'Encoder'},{value:'decoder',label:'Decoder'},{value:'cruzada',label:'Cruzada'}]}/>}
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{matrixName}. Fila: consulta; columna: clave. En móvil desliza la tabla horizontalmente. ✓ indica acceso permitido.</p>
  <div tabIndex={0} aria-label="Matriz de atención, desplazable horizontalmente" style={{overflowX:'auto',marginBottom:'.5rem'}}><table style={{borderCollapse:'collapse',width:'max-content',minWidth:'100%'}}><thead><tr><th style={cell} scope="col">i / j</th>{Array.from({length:cols},(_,j)=><th key={j} scope="col" style={cell}>{j}</th>)}</tr></thead><tbody>{Array.from({length:rows},(_,i)=><tr key={i}><th style={cell} scope="row">{i}</th>{Array.from({length:cols},(_,j)=><td key={j} aria-label={`Consulta ${i}, clave ${j}, ${allows(i,j)?'permitida':'bloqueada'}`} style={{...cell,background:allows(i,j)?'color-mix(in srgb, var(--viz-1) 20%, var(--surface))':'var(--surface-2)'}}>{allows(i,j)?'✓':'×'}</td>)}</tr>)}</tbody></table></div>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>Para T5, el decoder recibe el objetivo desplazado con un token inicial: sus consultas son causales y pueden atender a todas las posiciones del encoder. Los centinelas representan IDs separados; el recuento es por estas unidades del ejemplo y excluye relleno y un EOS de T5.</p>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>Fuentes: <a href="https://arxiv.org/abs/1810.04805">BERT</a>, <a href="https://arxiv.org/abs/1910.10683">T5</a> y <a href="https://arxiv.org/abs/2207.14255">FIM</a>. Una máscara bidireccional no implica que un MLM produzca una generación autoregresiva coherente.</p>
 </Widget>;
}
