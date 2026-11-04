import { useState } from 'react';
import { Select, Slider, Widget, num, pct } from '@/widgets/kit';
import report from './next-token-data.json';

type Case = {task:string;examples:number;prompt:string;prompt_token_ids:number[];prompt_tokens:number;entropy_bits:number;top_probability_sum:number;top:{id:number;token:string;prob:number}[]};
const cases=report.cases as Case[];
const labels:Record<string,string>={hecho:'Hecho',suma:'Suma',codigo:'Código',traduccion:'Traducción'};
const showToken=(token:string)=>token.replace(/ /g,'␠').replace(/\n/g,'↵').replace(/\t/g,'⇥') || '∅';
export default function NextTokenDistributionExplorer(){
 const [chosen,setChosen]=useState('0'),[k,setK]=useState(5);
 const c=cases[Number(chosen)], rows=c.top.slice(0,k), mass=rows.reduce((sum,item)=>sum+item.prob,0);
 return <Widget layout="bottom" hint="Cambia de prefijo y compara la distribución real del siguiente token, sin generar una respuesta completa." onReset={()=>{setChosen('0');setK(5);}} controls={<>
  <Select label="Prefijo" value={chosen} onChange={setChosen} options={cases.map((item,i)=>({value:String(i),label:`${labels[item.task] ?? item.task}${item.examples ? ` · ${item.examples} ejemplo${item.examples===1?'':'s'}` : ' · sin ejemplos'}`}))}/>
  <Slider label="Tokens mostrados" min={1} max={c.top.length} step={1} value={Math.min(k,c.top.length)} onChange={setK} format={v=>String(v)}/>
 </>} readouts={<><div><span style={{color:'var(--ink-2)'}}>Entropía de todo el vocabulario</span><br/><strong>{num(c.entropy_bits,3)} bits</strong></div><div><span style={{color:'var(--ink-2)'}}>Masa de los tokens visibles</span><br/><strong>{pct(mass,2)}</strong></div><div><span style={{color:'var(--ink-2)'}}>Tokens del prefijo</span><br/><strong>{c.prompt_token_ids.length}</strong></div></>}>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>El prefijo se envía literalmente al modelo base, sin plantilla de chat:</p>
  <pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',padding:'.75rem',border:'1px solid var(--line)',borderRadius:'.5rem',color:'var(--ink)',background:'var(--surface-2)',fontSize:'var(--text-sm)'}}>{c.prompt}</pre>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>Las barras son probabilidades absolutas, sin renormalizar el top-k. ␠ representa un espacio, ↵ un salto de línea y ⇥ un tabulador; se muestra también el ID para distinguir tokens.</p>
  <div style={{display:'grid',gap:'.5rem'}}>{rows.map(item=><div key={item.id} style={{display:'grid',gridTemplateColumns:'minmax(5.5rem, 1fr) minmax(5rem, 3fr) auto',gap:'.5rem',alignItems:'center',fontSize:'var(--text-sm)'}}><code style={{overflowWrap:'anywhere'}}>{showToken(item.token)} <small>#{item.id}</small></code><div style={{height:'.75rem',background:'var(--surface-3)',borderRadius:'.3rem'}}><div style={{width:`${100*item.prob}%`,height:'100%',background:'var(--viz-1)',borderRadius:'.3rem'}}/></div><span>{pct(item.prob,2)}</span></div>)}</div>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',marginTop:'.8rem'}}>La entropía usa todas las probabilidades del vocabulario, no solo las barras; al modificar k no cambia. Una caída o subida entre prefijos concretos no demuestra una tendencia universal, ni asegura que el formato o la respuesta sean correctos.</p>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>Resultados calculados con el modelo base <a href="https://huggingface.co/HuggingFaceTB/SmolLM2-135M">SmolLM2-135M</a>{report.model_revision ? `, revisión ${report.model_revision}` : ''}. Pesos, tokenizador y cálculo reproducible se detallan en el laboratorio local. Los prefijos corresponden a tareas de hecho, suma, código y traducción con distintos ejemplos.</p>
 </Widget>;
}
