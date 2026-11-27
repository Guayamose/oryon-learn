import { useState } from 'react';
import { Widget, Slider, Select, Readout, num } from '@/widgets/kit';
import data from './steering-results.json';

export type SteeringResult = {
  layer: number; source: string; alpha: number; feature: number | null;
  mean_positive: number; heldout_loss: number; ioi_logit_difference: number;
  texts: string[]; scores: number[]; natural_perplexity: (number | null)[];
};
export type SteeringData = { results: SteeringResult[] };
const label: Record<string,string> = {
  mean_difference: 'Diferencia de medias', sae_decoder: 'Añadir dirección del SAE',
  sae_ablation: 'Sustraer contribución del SAE',
};

/** Datos generados y evaluados fuera del navegador; no genera texto en vivo. */
export default function SteeringExplorer() {
  const [source,setSource]=useState('mean_difference');
  const [layer,setLayer]=useState('4');
  const [position,setPosition]=useState(2);
  const [sample,setSample]=useState('0');
  const layers=[...new Set(data.results.filter(r=>r.source===source).map(r=>r.layer))].sort((a,b)=>a-b);
  const actualLayer=layers.includes(Number(layer))?Number(layer):layers[0];
  const series=data.results.filter(r=>r.source===source&&r.layer===actualLayer).sort((a,b)=>a.alpha-b.alpha);
  const index=Math.min(position,series.length-1), record=series[index];
  const sampleIndex=Math.min(Number(sample),record.texts.length-1);
  const samplePpl=record.natural_perplexity[sampleIndex];
  const baseline=data.results.find(r=>r.layer===actualLayer&&r.source==='mean_difference'&&r.alpha===0);
  return <Widget layout="bottom" hint="Cambia capa, intervención y magnitud; las continuaciones fueron generadas de antemano." onReset={()=>{setSource('mean_difference');setLayer('4');setPosition(2);setSample('0');}}
    controls={<>
      <Select label="Intervención" value={source} onChange={value=>{setSource(value);setPosition(0);setSample('0');}}
        options={Object.keys(label).filter(key=>data.results.some(r=>r.source===key)).map(value=>({value,label:label[value]}))} />
      <Select label="Capa" value={String(actualLayer)} onChange={value=>{setLayer(value);setPosition(0);setSample('0');}}
        options={layers.map(value=>({value:String(value),label:String(value)}))} />
      {series.length>1
        ? <Slider label="Magnitud α" value={index} min={0} max={series.length-1} step={1} onChange={setPosition} format={i=>num(series[i].alpha,2)} />
        : <p style={{color:'var(--ink-2)',fontSize:'0.85rem'}}>La ablación tiene una única magnitud medida.</p>}
      <Select label="Continuación" value={String(sampleIndex)} onChange={setSample}
        options={record.texts.map((_,i)=>({value:String(i),label:String(i+1)}))} />
    </>}
    readouts={<>
      <Readout label="Magnitud α" value={num(record.alpha,2)} />
      <Readout label="Puntuación media del juez" value={num(record.mean_positive,3)} emphasis />
      <Readout label="Pérdida en tokens fijos" value={num(record.heldout_loss,3)} />
      <Readout label="Cambio de pérdida respecto a α=0" value={baseline?num(record.heldout_loss-baseline.heldout_loss,3):'—'} />
      <Readout label="Margen IOI" value={num(record.ioi_logit_difference,3)} />
    </>}>
    <p style={{fontSize:'0.85rem',color:'var(--ink-2)'}}>Ejemplo pregrabado {sampleIndex+1}: puntuación del clasificador {num(record.scores[sampleIndex],3)}; perplejidad de esta continuación bajo el modelo original {samplePpl===null?'—':num(samplePpl,2)}.</p>
    <blockquote style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',borderLeft:'3px solid var(--viz-1)',padding:'0.5rem 0.8rem',margin:'0.5rem 0',color:'var(--ink)'}}>{record.texts[sampleIndex]}</blockquote>
    <p style={{fontSize:'0.8rem',color:'var(--ink-2)'}}>La puntuación automática no es un juicio humano. La pérdida usa los mismos tokens retenidos en todas las configuraciones; la perplejidad de cada ejemplo evalúa una continuación distinta.</p>
  </Widget>;
}
