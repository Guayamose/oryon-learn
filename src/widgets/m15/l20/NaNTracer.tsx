import { useState } from 'react';
import { Readout, Segmented, Slider, Widget } from '@/widgets/kit';
import experiment from './stability-short.json';

type Mode='exp'|'log';
const traces:Record<Mode,{operation:string;value:string;explanation:string}[]>={
  exp:[{operation:'Entrada float16',value:'12',explanation:'12 es finito en float16.'},{operation:'exp(12)',value:'+Inf',explanation:'La exponencial excede el máximo representable en float16.'},{operation:'Inf / Inf',value:'NaN',explanation:'La división de infinitos es indeterminada.'},{operation:'backward',value:'NaN',explanation:'En la ejecución guardada, detect_anomaly informa de DivBackward0.'}],
  log:[{operation:'Entrada',value:'0',explanation:'El valor de entrada es finito.'},{operation:'log(0)',value:'−Inf',explanation:'El logaritmo en cero diverge a menos infinito.'},{operation:'0 × (−Inf)',value:'NaN',explanation:'El producto de cero e infinito es indeterminado y produce NaN en IEEE 754.'},{operation:'backward',value:'Depende del grafo',explanation:'detect_anomaly no garantiza detectar todo Inf ni localizar siempre el primer valor no finito.'}],
};
export default function NaNTracer(){
  const [mode,setMode]=useState<Mode>('exp');
  const [step,setStep]=useState(0);
  const current=traces[mode][step];
  return <Widget layout="bottom" hint="Avanza por las operaciones y separa el primer fallo de forward de lo que detecta backward." onReset={()=>{setMode('exp');setStep(0);}}
    controls={<><Segmented<Mode> label="Cadena" value={mode} onChange={v=>{setMode(v);setStep(0);}} options={[{value:'exp',label:'Exponencial'},{value:'log',label:'Logaritmo'}]}/><Slider label="Operación" min={0} max={3} step={1} value={step} onChange={setStep} format={v=>`${v+1} de 4`}/></>}
    readouts={<><Readout label="Operación" value={current.operation}/><Readout label="Valor" value={current.value} emphasis/></>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Una cadena explícita de forward puede producir un no finito antes de que el backward se ejecute. En la demo local medida, el primer no finito aparece en {experiment.nonfinite_demo.first_nonfinite}.</p>
    <div style={{display:'flex',flexWrap:'wrap',gap:'0.6rem',margin:'1rem 0'}}>{traces[mode].map((item,i)=><div key={item.operation} style={{padding:'0.65rem',border:'1px solid var(--line-strong)',borderRadius:8,background:i===step?'var(--surface-3)':'var(--surface)',minWidth:120,flex:'1 1 120px',color:'var(--ink)'}}><div style={{fontSize:'var(--text-xs)'}}>{i+1}. {item.operation}</div><strong>{i<=step?item.value:'?'}</strong></div>)}</div>
    <p style={{color:'var(--ink)',fontSize:'var(--text-sm)'}}>{current.explanation}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>En la ejecución de PyTorch, el error de backward fue: {experiment.nonfinite_demo.detect_anomaly_backward} Es una observación de ese grafo; registrar finitud durante el forward identifica el primer tensor no finito observado. Una entropía cruzada estable evita el desbordamiento de exp explícita, pero no garantiza que cualquier entrenamiento sea estable.</p>
  </Widget>;
}
