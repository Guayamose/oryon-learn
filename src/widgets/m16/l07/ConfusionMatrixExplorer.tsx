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

export default function ConfusionMatrixExplorer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [runIndex,setRunIndex]=useState('0'),[k,setK]=useState(1),[cell,setCell]=useState<[number,number]>(()=>initialCell(0));
  const run=experiment.runs[Number(runIndex)], matrix=run.test.confusion, [row,col]=cell;
  const ranked=useMemo(()=>run.test.logits.map(logits=>logits.map((value,index)=>({value,index})).sort((a,b)=>b.value-a.value||a.index-b.index).map(v=>v.index)),[run]);
  const top=ranked.reduce((sum,order,i)=>sum+(order.slice(0,k).includes(experiment.examples[i].target)?1:0),0)/ranked.length;
  const examples=experiment.examples.map((example,index)=>({example,index})).filter(({example,index})=>example.target===row&&ranked[index][0]===col);
  const max=Math.max(1,...matrix.flat());
  return <Widget locale={locale} layout="bottom" hint={tr("Pulsa una celda y compara top-1 con otros valores de k.", "Select a cell and compare top-1 with other values of k.")} onReset={()=>{setRunIndex('0');setK(1);setCell(initialCell(0));}}
    controls={<><Select label={tr("Ejecución", "Run")} value={runIndex} onChange={value=>{setRunIndex(value);setCell(initialCell(Number(value)));}} options={experiment.runs.map((r,i)=>({value:String(i),label:`${r.schedule} · ${r.seed}`}))}/><Slider label="k" value={k} min={1} max={10} step={1} onChange={setK}/></>}
    readouts={<><Readout label={(locale === 'en' ? `Top-${k}` : `Exactitud top-${k}`)} value={pct(top)} emphasis/><Readout label={tr("Imágenes en la celda", "Images in cell")} value={String(examples.length)}/><Readout label={tr("Checkpoint elegido en validación", "Checkpoint selected on validation")} value={String(run.best_step)}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{tr("Filas: clase real; columnas: predicción top-1. El control k cambia la métrica, no la matriz. Se muestran imágenes de la sonda de test de la ejecución corta; explorarla repetidamente impide tratarla como una evaluación ciega nueva.", "Rows: actual class; columns: top-1 prediction. The k control changes the metric, not the matrix. Images come from the short run's test probe; repeated exploration means it is no longer a fresh blind evaluation.")}</p>
    <div style={{overflowX:'auto'}}><div role="table" aria-label={tr("Matriz de confusión: filas reales, columnas predichas", "Confusion matrix: actual rows, predicted columns")} style={{display:'grid',gridTemplateColumns:'minmax(58px,1.8fr) repeat(10,minmax(22px,1fr))',gap:2,minWidth:298,maxWidth:700,textAlign:'center',fontSize:'var(--text-xs)'}}>
      <span>{tr("real / pred.", "actual / pred.")}</span>{experiment.classes.map((name,i)=><span key={name} title={name}>{i}</span>)}
      {matrix.flatMap((values,i)=>[<span key={`r${i}`} style={{textAlign:'right',paddingRight:4,whiteSpace:'nowrap'}} title={experiment.classes[i]}>{experiment.classes[i]==='automobile'?'auto':experiment.classes[i]}</span>,...values.map((value,j)=><button key={`${i}-${j}`} type="button" onClick={()=>setCell([i,j])} aria-label={(locale === 'en' ? `${experiment.classes[i]} predicted as ${experiment.classes[j]}: ${value}` : `${experiment.classes[i]} predicha como ${experiment.classes[j]}: ${value}`)} aria-pressed={row===i&&col===j} style={{position:'relative',padding:'3px 0',minWidth:0,color:'var(--ink)',background:'var(--surface)',border:row===i&&col===j?'2px solid var(--viz-2)':'1px solid var(--line)',cursor:'pointer'}}><span aria-hidden="true" style={{position:'absolute',inset:0,background:'var(--viz-1)',opacity:0.45*value/max}}/><span style={{position:'relative'}}>{value}</span></button>)])}
    </div></div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("Columnas: ", "Columns: ")}{experiment.classes.map((name,i)=>`${i} ${name}`).join(' · ')}{tr(". Empates de logits: índice menor primero.", ". Logit ties: smaller index first.")}</p>
    <p style={{fontSize:'var(--text-sm)'}}>{tr("Real: ", "Actual: ")}<strong>{experiment.classes[row]}</strong>{tr("; predicha: ", "; predicted: ")}<strong>{experiment.classes[col]}</strong>. {examples.length?tr("Ejemplos de esta celda:", "Examples in this cell:"):tr("No hay ejemplos de esta celda en la sonda.", "No examples in this cell in the probe.")}</p>
    <div style={{display:'flex',flexWrap:'wrap',gap:6}}>{examples.slice(0,12).map(({example,index})=><div key={index} style={{width:64,fontSize:'var(--text-xs)'}}><img alt={(locale === 'en' ? `Image ${example.source_index}, actual ${experiment.classes[row]}, predicted ${experiment.classes[col]}` : `Imagen ${example.source_index}, real ${experiment.classes[row]}, predicha ${experiment.classes[col]}`)} src={`data:image/png;base64,${example.image_base64}`} style={{display:'block',width:64,height:64,imageRendering:'pixelated',border:'1px solid var(--line)'}}/><span>#{example.source_index}</span></div>)}</div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("Se muestran hasta doce imágenes; el contador incluye todas. Datos y logits proceden del laboratorio CIFAR con tres semillas y un presupuesto corto, no de ejemplos elegidos a mano.", "Up to twelve images are shown; the count includes all of them. Data and logits come from the CIFAR lab with three seeds and a short budget, not hand-picked examples.")}</p>
  </Widget>;
}
