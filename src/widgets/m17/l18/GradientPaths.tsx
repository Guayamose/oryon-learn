import { useState } from 'react';
import { Widget, Slider, Readout, num, useWidth } from '@/widgets/kit';
import data from './path-data.json';

export default function GradientPaths({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [source,setSource]=useState(1), [output,setOutput]=useState(1);
  const [ref,width]=useWidth<HTMLDivElement>();
  const x=(i:number)=>Math.round(55+(width-90)*(i-.5)/5);
  const fixedLength=1+(5-source)+output+1, attentionLength=4;
  const fixed=data.fixed[output-1][source-1], attention=data.attention[output-1][source-1];
  const fixedPath=[`x${source}`,...Array.from({length:6-source},(_,i)=>`h${source+i}`),...Array.from({length:output},(_,i)=>`s${i+1}`),`logits${output}`];
  const attentionPath=[`x${source}`,`h${source}`,`c${output}`,`s${output}`,`logits${output}`];
  const drawPath=(label:string,nodes:string[])=><div><strong>{label}</strong><div style={{display:'flex',flexWrap:'wrap',alignItems:'center',gap:'.25rem',margin:'.45rem 0 1rem'}}>{nodes.map((node,i)=><span key={i} style={{display:'inline-flex',alignItems:'center',gap:'.25rem'}}>{i>0&&<span aria-hidden="true">→</span>}<span style={{padding:'.22rem .4rem',border:'1px solid var(--ink-3)',borderRadius:'.3rem',color:'var(--ink)'}}>{node}</span></span>)}</div></div>;
  return <Widget locale={locale} layout="bottom" hint={tr("Los números de aristas dependen del grafo dibujado. Las normas son una medición en modelos sin entrenar, no una ley general.", "Edge counts depend on the illustrated graph. Norms are measured in untrained models, not a general law.")}
    onReset={()=>{setSource(1);setOutput(1);}}
    controls={<><Slider label={tr("Posición de fuente", "Source position")} value={source} min={1} max={5} step={1} onChange={setSource}/><Slider label={tr("Paso de salida", "Output step")} value={output} min={1} max={5} step={1} onChange={setOutput}/></>}
    readouts={<><Readout label={tr("Aristas, contexto fijo", "Edges, fixed context")} value={String(fixedLength)}/><Readout label={tr("Aristas, atención", "Edges, attention")} value={String(attentionLength)}/><Readout label={tr("Norma fija", "Fixed-context norm")} value={num(fixed,5)}/><Readout label={tr("Norma con atención", "Attention norm")} value={num(attention,5)}/></>}>
    <div style={{padding:'1rem',minWidth:0}}><p>{tr("Una muestra sintética de cinco símbolos y dos modelos inicializados con semillas 1718 y 1818. Cada norma corresponde al gradiente de la pérdida de un paso de salida respecto al vector de entrada de la posición elegida.", "A synthetic sample of five symbols and two models initialized with seeds 1718 and 1818. Each norm is the gradient of one output-step loss with respect to the selected position’s input vector.")}</p>
      <div ref={ref}><svg viewBox={`0 0 ${width} 130`} role="img" aria-label={(locale === 'en' ? `Source ${source}, output ${output}: paths with fixed context and attention` : `Fuente ${source}, salida ${output}: caminos con contexto fijo y atención`)} style={{width:'100%',height:'auto'}}>
        <text x="0" y="28" fontSize="12" fill="var(--ink)">{tr("Fuente", "Source")}</text><text x="0" y="101" fontSize="12" fill="var(--ink)">{tr("Salida", "Output")}</text>
        {[1,2,3,4,5].map(i=><g key={i}><circle cx={x(i)} cy="24" r="14" fill={i===source?'var(--viz-1)':'var(--surface-3)'} stroke="var(--ink-2)"/><text x={x(i)} y="29" textAnchor="middle" fill="var(--ink)">{i}</text><circle cx={x(i)} cy="97" r="14" fill={i===output?'var(--viz-2)':'var(--surface-3)'} stroke="var(--ink-2)"/><text x={x(i)} y="102" textAnchor="middle" fill="var(--ink)">{i}</text></g>)}
        <line x1={x(source)} y1="39" x2={x(output)} y2="82" stroke="var(--viz-3)" strokeWidth="3"/>
      </svg></div>
      {drawPath(tr("Camino fijo", "Fixed path"),fixedPath)}{drawPath(tr("Camino directo con atención", "Direct attention path"),attentionPath)}
      <p>{tr("La comparación cuenta desde la entrada hasta los logits e incluye la arista directa de valor hacia el contexto. Pesos, arquitectura y semilla también influyen en la norma; un camino corto no garantiza un gradiente grande.", "The comparison counts from input to logits and includes the direct value edge to context. Weights, architecture and seed also affect the norm; a short path does not guarantee a large gradient.")}</p>
    </div>
  </Widget>;
}
