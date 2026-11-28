import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, num, r2 } from '@/widgets/kit';
import data from './measurement.json';

type Mode='q'|'k'|'v';
/** Explora composición entre cabezas y el efecto medido al eliminar la emisora. */
export default function CompositionMatrix({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const runs=data.records.filter(r=>r.depth===2);
  const [index,setIndex]=useState(runs.length-1),[mode,setMode]=useState<Mode>('k'),[early,setEarly]=useState(0),[late,setLate]=useState(0);
  const r=runs[index];
  const avg=(x:number[])=>x.slice(31).reduce((a,b)=>a+b,0)/(x.length-31);
  const effect=avg(r.ablations[0][early])-avg(r.loss_position);
  return <Widget layout="bottom" hint={en ? "Select a pair. Ablating the sender affects all downstream computation, not only the chosen head." : "Selecciona una pareja. La ablación de la emisora afecta a todo el cálculo posterior, no solo a la cabeza elegida."} onReset={()=>{setIndex(runs.length-1);setMode('k');setEarly(0);setLate(0);}}
    controls={<><Slider label="Checkpoint" value={index} min={0} max={runs.length-1} step={1} onChange={setIndex} format={v=>String(runs[v].step)}/><Segmented label={en ? "Composition" : "Composición"} value={mode} onChange={setMode} options={[{value:'q',label:'Q'},{value:'k',label:'K'},{value:'v',label:'V'}]}/></>}
    readouts={<><Readout label={en ? "Pair norm ratio" : "Cociente de normas de la pareja"} value={num(r.composition[early][late][mode],3)}/><Readout label={en ? "Loss change after sender ablation" : "Cambio de pérdida al ablar emisora"} value={num(effect,3)}/></>}>
    <div style={{padding:'1rem',display:'grid',gap:'0.5rem'}}>
      <div>{en ? "Rows: sending head in layer 1. Columns: receiving head in layer 2." : "Filas: cabeza emisora de capa 1. Columnas: cabeza receptora de capa 2."}</div>
      <div style={{display:'grid',gridTemplateColumns:'3.5rem repeat(4,minmax(0,1fr))',gap:'0.2rem',maxWidth:'32rem'}}>
        <span />{[1,2,3,4].map(i=><span key={i} style={{textAlign:'center'}}>{i}</span>)}
        {r.composition.map((row,i)=><div key={i} style={{display:'contents'}}><span style={{alignSelf:'center'}}>{i+1}</span>{row.map((cell,j)=><button key={j} type="button" aria-label={`${en ? 'Sender' : 'Emisora'} ${i+1}, ${en ? 'receiver' : 'receptora'} ${j+1}`} aria-pressed={early===i&&late===j} onClick={()=>{setEarly(i);setLate(j);}} style={{minWidth:0,padding:'0.55rem 0.1rem',border:'1px solid var(--line)',borderRadius:'var(--r-xs)',outline:early===i&&late===j?'2px solid var(--accent)':'none',color:'var(--ink)',background:`color-mix(in srgb, var(--viz-1) ${r2(Math.min(35,cell[mode]*100))}%, var(--surface))`}}>{num(cell[mode],2)}</button>)}</div>)}
      </div>
      <div style={{color:'var(--ink-2)'}}>{en ? "Normalized Frobenius ratios; intensity clipped at 35%. Ablation is evaluated on eight repeated sequences." : "Cocientes de Frobenius normalizados; intensidad recortada al 35 %. La ablación se evalúa sobre ocho secuencias repetidas."}</div>
    </div>
  </Widget>;
}
