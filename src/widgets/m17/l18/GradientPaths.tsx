import { useState } from 'react';
import { Widget, Slider, Readout, num, useWidth } from '@/widgets/kit';
import data from './path-data.json';

export default function GradientPaths() {
  const [source,setSource]=useState(1), [output,setOutput]=useState(1);
  const [ref,width]=useWidth<HTMLDivElement>();
  const x=(i:number)=>Math.round(55+(width-90)*(i-.5)/5);
  const fixedLength=1+(5-source)+output+1, attentionLength=4;
  const fixed=data.fixed[output-1][source-1], attention=data.attention[output-1][source-1];
  const fixedPath=[`x${source}`,...Array.from({length:6-source},(_,i)=>`h${source+i}`),...Array.from({length:output},(_,i)=>`s${i+1}`),`logits${output}`];
  const attentionPath=[`x${source}`,`h${source}`,`c${output}`,`s${output}`,`logits${output}`];
  const drawPath=(label:string,nodes:string[])=><div><strong>{label}</strong><div style={{display:'flex',flexWrap:'wrap',alignItems:'center',gap:'.25rem',margin:'.45rem 0 1rem'}}>{nodes.map((node,i)=><span key={i} style={{display:'inline-flex',alignItems:'center',gap:'.25rem'}}>{i>0&&<span aria-hidden="true">→</span>}<span style={{padding:'.22rem .4rem',border:'1px solid var(--ink-3)',borderRadius:'.3rem',color:'var(--ink)'}}>{node}</span></span>)}</div></div>;
  return <Widget layout="bottom" hint="Los números de aristas dependen del grafo dibujado. Las normas son una medición en modelos sin entrenar, no una ley general."
    onReset={()=>{setSource(1);setOutput(1);}}
    controls={<><Slider label="Posición de fuente" value={source} min={1} max={5} step={1} onChange={setSource}/><Slider label="Paso de salida" value={output} min={1} max={5} step={1} onChange={setOutput}/></>}
    readouts={<><Readout label="Aristas, contexto fijo" value={String(fixedLength)}/><Readout label="Aristas, atención" value={String(attentionLength)}/><Readout label="Norma fija" value={num(fixed,5)}/><Readout label="Norma con atención" value={num(attention,5)}/></>}>
    <div style={{padding:'1rem',minWidth:0}}><p>Una muestra sintética de cinco símbolos y dos modelos inicializados con semillas 1718 y 1818. Cada norma corresponde al gradiente de la pérdida de un paso de salida respecto al vector de entrada de la posición elegida.</p>
      <div ref={ref}><svg viewBox={`0 0 ${width} 130`} role="img" aria-label={`Fuente ${source}, salida ${output}: caminos con contexto fijo y atención`} style={{width:'100%',height:'auto'}}>
        <text x="0" y="28" fontSize="12" fill="var(--ink)">Fuente</text><text x="0" y="101" fontSize="12" fill="var(--ink)">Salida</text>
        {[1,2,3,4,5].map(i=><g key={i}><circle cx={x(i)} cy="24" r="14" fill={i===source?'var(--viz-1)':'var(--surface-3)'} stroke="var(--ink-2)"/><text x={x(i)} y="29" textAnchor="middle" fill="var(--ink)">{i}</text><circle cx={x(i)} cy="97" r="14" fill={i===output?'var(--viz-2)':'var(--surface-3)'} stroke="var(--ink-2)"/><text x={x(i)} y="102" textAnchor="middle" fill="var(--ink)">{i}</text></g>)}
        <line x1={x(source)} y1="39" x2={x(output)} y2="82" stroke="var(--viz-3)" strokeWidth="3"/>
      </svg></div>
      {drawPath('Camino fijo',fixedPath)}{drawPath('Camino directo con atención',attentionPath)}
      <p>La comparación cuenta desde la entrada hasta los logits e incluye la arista directa de valor hacia el contexto. Pesos, arquitectura y semilla también influyen en la norma; un camino corto no garantiza un gradiente grande.</p>
    </div>
  </Widget>;
}
