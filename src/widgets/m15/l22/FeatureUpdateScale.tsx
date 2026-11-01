import { useEffect, useState } from 'react';
import { BarChart, Readout, Segmented, Select, Widget, num } from '@/widgets/kit';
import experiment from './fashion-mutransfer-short.json';

type Param='standard'|'mup';
export default function FeatureUpdateScale(){
 const [param,setParam]=useState<Param>('standard'); const [width,setWidth]=useState('64'); const [rate,setRate]=useState('0.003'); const [step,setStep]=useState('1');
 const [ready,setReady]=useState(false);useEffect(()=>setReady(true),[]);
 const runs=experiment.records.filter(r=>r.parametrization===param&&r.width===Number(width)&&r.rate===Number(rate));
 const vals=[0,1].map(i=>{const v=runs.map(r=>r.history.find(h=>h.step===Number(step))?.feature_change_relative?.[i]).filter((x):x is number=>typeof x==='number'&&Number.isFinite(x));return v.length===experiment.protocol.seeds.length?v.reduce((a,b)=>a+b,0)/v.length:null;});
 const bars=vals.flatMap((v,i)=>v===null?[]:[{label:`Capa ${i+1}`,value:v}]);
 return <Widget layout="bottom" hint="Compara la razón medida tras el primer paso y en checkpoints posteriores." onReset={()=>{setParam('standard');setWidth('64');setRate('0.003');setStep('1');}}
 controls={<><Segmented<Param> label="Parametrización" value={param} onChange={setParam} options={[{value:'standard',label:'Estándar'},{value:'mup',label:'μP'}]}/><Select label="Anchura" value={width} onChange={setWidth} options={experiment.protocol.widths.map(v=>({value:String(v),label:String(v)}))}/><Select label="Tasa Adam" value={rate} onChange={setRate} options={experiment.protocol.rates.map(v=>({value:String(v),label:String(v)}))}/><Select label="Paso" value={step} onChange={setStep} options={[1,20,40,60,80,100].map(v=>({value:String(v),label:String(v)}))}/></>}
 readouts={<>{vals.map((v,i)=><Readout key={i} label={`Capa ${i+1}: cambio relativo`} value={v===null?'No disponible':num(v,4)}/>)}</>}>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Cambio medido de las dos capas ocultas en una sonda fija de 128 ejemplos de validación: RMS(Hₜ − H₀) / RMS(H₀), media de {experiment.protocol.seeds.length} semillas. El paso 1 es una actualización; los demás son cambios acumulados respecto al inicio.</p>
 {ready&&bars.length?<BarChart data={bars} y={{label:'Cambio relativo'}} height={230}/>:ready?<p>No hay valores finitos suficientes.</p>:<div role="status" style={{height:230}}>Preparando la gráfica…</div>}
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>Fashion-MNIST, ejecución corta, anchuras 64 y 256. Una razón con denominador cero es indefinida y no se dibuja. Las activaciones y el optimizador son los mismos de la celda de μTransfer; dos anchuras y una tasa no establecen una ley asintótica.</p>
 </Widget>;
}
