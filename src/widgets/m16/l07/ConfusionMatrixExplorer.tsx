import { useMemo, useState } from 'react';
import { Readout, Select, Slider, Widget, pct } from '@/widgets/kit';
import experiment from './cifar-short.json';

function initialCell(index: number): [number,number] {
  const matrix=experiment.runs[index].test.confusion;
  let selected: [number,number]=[0,0], largest=-1;
  matrix.forEach((values,i)=>values.forEach((value,j)=>{
    if(i!==j&&value>largest){largest=value;selected=[i,j];}
  }));
  return selected;
}

export default function ConfusionMatrixExplorer() {
  const [runIndex,setRunIndex]=useState('0'),[k,setK]=useState(1),[cell,setCell]=useState<[number,number]>(()=>initialCell(0));
  const run=experiment.runs[Number(runIndex)], matrix=run.test.confusion, [row,col]=cell;
  const ranked=useMemo(()=>run.test.logits.map(logits=>logits.map((value,index)=>({value,index})).sort((a,b)=>b.value-a.value||a.index-b.index).map(v=>v.index)),[run]);
  const top=ranked.reduce((sum,order,i)=>sum+(order.slice(0,k).includes(experiment.examples[i].target)?1:0),0)/ranked.length;
  const examples=experiment.examples.map((example,index)=>({example,index})).filter(({example,index})=>example.target===row&&ranked[index][0]===col);
  const max=Math.max(1,...matrix.flat());
  return <Widget layout="bottom" hint="Pulsa una celda y compara top-1 con otros valores de k." onReset={()=>{setRunIndex('0');setK(1);setCell(initialCell(0));}}
    controls={<><Select label="Ejecución" value={runIndex} onChange={value=>{setRunIndex(value);setCell(initialCell(Number(value)));}} options={experiment.runs.map((r,i)=>({value:String(i),label:`${r.schedule} · ${r.seed}`}))}/><Slider label="k" value={k} min={1} max={10} step={1} onChange={setK}/></>}
    readouts={<><Readout label={`Exactitud top-${k}`} value={pct(top)} emphasis/><Readout label="Imágenes en la celda" value={String(examples.length)}/><Readout label="Checkpoint elegido en validación" value={String(run.best_step)}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Filas: clase real; columnas: predicción top-1. El control k cambia la métrica, no la matriz. Se muestran imágenes de la sonda de test de la ejecución corta; explorarla repetidamente impide tratarla como una evaluación ciega nueva.</p>
    <div style={{overflowX:'auto'}}><div role="table" aria-label="Matriz de confusión: filas reales, columnas predichas" style={{display:'grid',gridTemplateColumns:'minmax(58px,1.8fr) repeat(10,minmax(22px,1fr))',gap:2,minWidth:298,maxWidth:700,textAlign:'center',fontSize:'var(--text-xs)'}}>
      <span>real / pred.</span>{experiment.classes.map((name,i)=><span key={name} title={name}>{i}</span>)}
      {matrix.flatMap((values,i)=>[<span key={`r${i}`} style={{textAlign:'right',paddingRight:4,whiteSpace:'nowrap'}} title={experiment.classes[i]}>{experiment.classes[i]==='automobile'?'auto':experiment.classes[i]}</span>,...values.map((value,j)=><button key={`${i}-${j}`} type="button" onClick={()=>setCell([i,j])} aria-label={`${experiment.classes[i]} predicha como ${experiment.classes[j]}: ${value}`} aria-pressed={row===i&&col===j} style={{position:'relative',padding:'3px 0',minWidth:0,color:'var(--ink)',background:'var(--surface)',border:row===i&&col===j?'2px solid var(--viz-2)':'1px solid var(--line)',cursor:'pointer'}}><span aria-hidden="true" style={{position:'absolute',inset:0,background:'var(--viz-1)',opacity:0.45*value/max}}/><span style={{position:'relative'}}>{value}</span></button>)])}
    </div></div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Columnas: {experiment.classes.map((name,i)=>`${i} ${name}`).join(' · ')}. Empates de logits: índice menor primero.</p>
    <p style={{fontSize:'var(--text-sm)'}}>Real: <strong>{experiment.classes[row]}</strong>; predicha: <strong>{experiment.classes[col]}</strong>. {examples.length?'Ejemplos de esta celda:':'No hay ejemplos de esta celda en la sonda.'}</p>
    <div style={{display:'flex',flexWrap:'wrap',gap:6}}>{examples.slice(0,12).map(({example,index})=><div key={index} style={{width:64,fontSize:'var(--text-xs)'}}><img alt={`Imagen ${example.source_index}, real ${experiment.classes[row]}, predicha ${experiment.classes[col]}`} src={`data:image/png;base64,${example.image_base64}`} style={{display:'block',width:64,height:64,imageRendering:'pixelated',border:'1px solid var(--line)'}}/><span>#{example.source_index}</span></div>)}</div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Se muestran hasta doce imágenes; el contador incluye todas. Datos y logits proceden del laboratorio CIFAR con tres semillas y un presupuesto corto, no de ejemplos elegidos a mano.</p>
  </Widget>;
}
