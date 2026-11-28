import { useEffect, useState } from 'react';
import { Widget, Slider, Segmented, Readout, LineChart, num, r2 } from '@/widgets/kit';
import type { Series } from '@/widgets/kit';
import data from './measurement.json';

type Control = {step:number; icl:number; prefix:number[]; first_loss:number; second_loss:number; validation_loss?:number};
type Measured = (typeof data.records)[number] & {validation_loss?:number};
const control: Control[] = (data as {control?:Control[]}).control ?? [];

/** Curvas y patrones medidos durante el entrenamiento de dos capas. */
export default function TrainingEvolution({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [index,setIndex]=useState(0), [head,setHead]=useState('0'), [mounted,setMounted]=useState(false);
  useEffect(()=>setMounted(true),[]);
  const runs=data.records.filter(r=>r.depth===2) as Measured[], current=runs[index], h=Number(head), maxStep=runs[runs.length-1].step;
  const uniform=Array.from({length:31},(_,i)=>1/(33+i)).reduce((a,b)=>a+b,0)/31;
  const prefix:Series[]=[{name:en ? 'Two layers, selected head' : 'Dos capas, cabeza seleccionada',color:'var(--viz-1)',points:runs.map(r=>[r.step,r.prefix[1][h]])},{name:en ? 'Uniform causal attention' : 'Atención uniforme causal',color:'var(--ink-2)',dashed:true,points:[[0,uniform],[maxStep,uniform]]}];
  const losses:Series[]=[{name:en ? 'Two layers, first half' : 'Dos capas, primera mitad',color:'var(--viz-2)',points:runs.map(r=>[r.step,r.first_loss])},{name:en ? 'Two layers, second half' : 'Dos capas, segunda mitad',color:'var(--viz-3)',points:runs.map(r=>[r.step,r.second_loss])}];
  const icl:Series[]=[{name:en ? 'Two layers' : 'Dos capas',color:'var(--viz-5)',points:runs.map(r=>[r.step,r.icl])}];
  const natural:Series[]=[];
  if(runs.every(r=>typeof r.validation_loss==='number')) natural.push({name:en ? 'Two layers' : 'Dos capas',color:'var(--viz-1)',points:runs.map(r=>[r.step,r.validation_loss as number])});
  if(control.length) {
    prefix.push({name:en ? 'One layer, same head' : 'Una capa, misma cabeza',color:'var(--viz-2)',points:control.map(r=>[r.step,r.prefix[h]])});
    losses.push({name:en ? 'One layer, first half' : 'Una capa, primera mitad',color:'var(--viz-5)',dashed:true,points:control.map(r=>[r.step,r.first_loss])},{name:en ? 'One layer, second half' : 'Una capa, segunda mitad',color:'var(--viz-7)',dashed:true,points:control.map(r=>[r.step,r.second_loss])});
    icl.push({name:en ? 'One layer' : 'Una capa',color:'var(--viz-2)',dashed:true,points:control.map(r=>[r.step,r.icl])});
    if(control.every(r=>typeof r.validation_loss==='number')) natural.push({name:en ? 'One layer' : 'Una capa',color:'var(--viz-2)',dashed:true,points:control.map(r=>[r.step,r.validation_loss as number])});
  }
  const pattern=current.patterns[1][h];
  return <Widget layout="bottom" hint={en ? 'Explore measured checkpoints and change the head. There are no measurements between saved steps.' : 'Recorre checkpoints reales y cambia de cabeza. No hay mediciones entre los pasos guardados.'} onReset={()=>{setIndex(0);setHead('0');}}
    controls={<><Slider label="Checkpoint" value={index} min={0} max={runs.length-1} step={1} onChange={setIndex} format={v=>String(runs[v].step)}/><Segmented label={en ? 'Second-layer head' : 'Cabeza de la segunda capa'} value={head} onChange={setHead} options={current.prefix[1].map((_,i)=>({value:String(i),label:String(i+1)}))}/></>}
    readouts={<><Readout label={en ? 'Prefix score' : 'Puntuación de prefijo'} value={num(current.prefix[1][h],3)}/><Readout label={en ? 'In-context learning' : 'Aprendizaje en contexto'} value={num(current.icl,3)}/></>}>
    <div style={{padding:'0.75rem',display:'grid',gap:'0.7rem'}}>
      <div>{en ? 'Attention from queries 33 to 63 over keys 1 to 32. Blue opacity is min(1, 8 × attention); values above 0.125 saturate.' : 'Atención de consultas 33 a 63 sobre claves 1 a 32. El azul usa opacidad min(1, 8 × atención); valores mayores de 0.125 se saturan.'}</div>
      {!control.length && <div>{en ? 'This report has no one-layer control.' : 'No hay un control de una capa en este informe.'}</div>}
      <svg viewBox="0 0 320 310" role="img" aria-label={en ? 'Attention map from second copy to first' : 'Mapa de atención de segunda copia a primera copia'} style={{width:'100%',maxWidth:'22rem',margin:'0 auto',background:'var(--viz-surface)'}}>
        {Array.from({length:31},(_,i)=>Array.from({length:32},(_,j)=><rect key={`${i}-${j}`} x={r2(j*10)} y={r2(i*10)} width={10} height={10} fill="var(--viz-1)" opacity={r2(Math.min(1,8*pattern[i][j]))}/>))}
      </svg>
      {mounted?<><div>{en ? 'Prefix matching' : 'Coincidencia de prefijo'}</div><LineChart series={prefix} x={{label:en ? 'step' : 'paso',domain:[0,maxStep]}} marker={current.step} height={220}/><LineChart series={losses} x={{label:en ? 'step' : 'paso',domain:[0,maxStep]}} y={{label:en ? 'loss' : 'pérdida'}} marker={current.step} height={220}/><LineChart series={icl} x={{label:en ? 'step' : 'paso',domain:[0,maxStep]}} y={{label:'ICL (nats)'}} marker={current.step} height={220}/>{natural.length?<LineChart series={natural} x={{label:en ? 'step' : 'paso',domain:[0,maxStep]}} y={{label:en ? 'validation' : 'validación'}} marker={current.step} height={220}/>:<p>{en ? 'This report has no natural-text validation loss.' : 'No hay pérdida de validación natural en este informe.'}</p>}</>:<div style={{height:880}}/>}
    </div>
  </Widget>;
}
