import { useState } from 'react';
import { Readout, Segmented, Select, Widget, num } from '@/widgets/kit';
import experiment from './fashion-spectral-short.json';

type Method='adamw'|'mup'|'muon'|'sgd';
type Metric='weight'|'update';
const names={input:'Entrada',hidden:'Oculta',output:'Salida'} as const;
const layerNames=['input','hidden','output'] as const;
export default function SpectralNormOfUpdates(){
 const [method,setMethod]=useState<Method>('adamw'); const [width,setWidth]=useState('64'); const [step,setStep]=useState('1');
 const [metric,setMetric]=useState<Metric>('update');
 const run=experiment.records.find(r=>r.method===method&&r.width===Number(width));
 const reading=run?.readings.find(r=>r.step===Number(step));
 const rows=layerNames.map(layer=>{const item=reading?.layers[layer]; const actual=item?.[metric].norm??null; const target=item?(metric==='update'?experiment.protocol.nominal_rate:1)*item.shape_reference:null;return {layer,actual,target,residual:item?.[metric].relative_residual??null};});
 const max=Math.max(...rows.flatMap(r=>[r.actual??0,r.target??0]),1e-15);
 return <Widget layout="bottom" hint="Compara el peso o la actualización medidos con la escala por forma, capa a capa." onReset={()=>{setMethod('adamw');setWidth('64');setStep('1');setMetric('update');}}
 controls={<><Segmented<Method> label="Método" value={method} onChange={setMethod} options={[{value:'adamw',label:'AdamW estándar'},{value:'mup',label:'μP AdamW'},{value:'muon',label:'Muon híbrido'},{value:'sgd',label:'SGD'}]}/><Segmented<Metric> label="Magnitud" value={metric} onChange={setMetric} options={[{value:'weight',label:'Peso'},{value:'update',label:'Actualización'}]}/><Select label="Anchura" value={width} onChange={setWidth} options={experiment.protocol.widths.map(v=>({value:String(v),label:String(v)}))}/><Select label="Paso" value={step} onChange={setStep} options={experiment.protocol.snapshots.map(v=>({value:String(v),label:String(v)}))}/></>}
 readouts={<><Readout label="Tasa nominal η" value={String(experiment.protocol.nominal_rate)}/><Readout label="Estado" value={run?.status==='complete'?'Completa':run?.status??'No disponible'}/></>}>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Norma espectral {metric==='update'?'de la actualización efectiva':'del peso efectivo'} de cada matriz, estimada por iteración de potencia. La barra azul es la medida; la naranja representa {metric==='update'?'η√(fan_out/fan_in)':'√(fan_out/fan_in)'}, una escala de comparación y no una igualdad exigida.</p>
 <div style={{display:'grid',gap:'1rem',margin:'1rem 0'}}>{rows.map(r=><div key={r.layer}>
  <div style={{fontSize:'var(--text-sm)',fontWeight:600}}>{names[r.layer]}</div>
  {r.actual===null||r.target===null?<div>No disponible</div>:<><div style={{display:'flex',alignItems:'center',gap:8}}><div aria-hidden="true" style={{width:'70%'}}><div style={{width:`${100*r.actual/max}%`,height:12,background:'var(--viz-1)'}}/></div><span style={{fontSize:'var(--text-xs)'}}>Medida: {num(r.actual,5)}</span></div><div style={{display:'flex',alignItems:'center',gap:8}}><div aria-hidden="true" style={{width:'70%'}}><div style={{width:`${100*r.target/max}%`,height:12,background:'var(--viz-2)'}}/></div><span style={{fontSize:'var(--text-xs)'}}>Referencia: {num(r.target,5)}</span></div><div style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Medida / referencia: {num(r.actual/r.target,2)}; residuo relativo de potencia: {r.residual===null?'no disponible':r.residual.toExponential(2)}</div></>}
 </div>)}</div>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>Fashion-MNIST, ejecución corta de {experiment.protocol.steps} pasos, una semilla y anchuras {experiment.protocol.widths.join(' y ')}. La norma incluye el multiplicador en la matriz de salida efectiva. Muon actúa en la matriz oculta y AdamW en el resto; por tanto, no es Muon puro. Un residuo pequeño no certifica que la iteración haya encontrado el valor singular mayor. Weight decay es cero en esta comparación.</p>
 </Widget>;
}
