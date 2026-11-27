import {useState} from 'react';
import {Widget,Slider,Segmented,Readout,Player,useStepper} from '@/widgets/kit';

export default function BackwardFlow(){
  const [q,setQ]=useState(8),[k,setK]=useState(8),[d,setD]=useState(64),[mode,setMode]=useState<'atomic'|'separado'>('separado');
  const stepper=useStepper(4,{interval:650});
  const partial=q*k*128*d,output=q*128*d;
  return <Widget layout="bottom" hint="Reproduce el flujo y cuenta elementos lógicos escritos de dQ bajo los supuestos indicados." onReset={()=>{setQ(8);setK(8);setD(64);setMode('separado');stepper.reset();}}
    controls={<><Slider label="Bloques de Q" min={1} max={16} step={1} value={q} onChange={setQ}/><Slider label="Bloques de K" min={1} max={16} step={1} value={k} onChange={setK}/><Slider label="Dimensión d" min={16} max={128} step={16} value={d} onChange={setD}/><Segmented label="Estrategia" value={mode} onChange={v=>{setMode(v);stepper.reset();}} options={[{value:'atomic',label:'Acumulación atómica'},{value:'separado',label:'Kernel separado'}]}/><Player stepper={stepper} label={s=>`Etapa ${s+1} de 4`}/></>}
    readouts={<><Readout label="Escrituras lógicas dQ" value={(mode==='atomic'?partial:output).toLocaleString('es-ES')} emphasis/><Readout label="Contribuciones por elemento" value={String(k)}/><Readout label="Orden de suma" value={mode==='atomic'?'No garantizado':'Local al programa'}/></>}>
    <div style={{display:'flex',gap:'0.6rem',flexWrap:'wrap'}}>{['Q, K, V y LSE','Recalcular P y dS',mode==='atomic'?'Sumar dQ con atomics':'Kernel por bloque Q: sumar dQ','Escribir dK y dV'].map((v,i)=><div key={v} style={{border:'1px solid var(--line)',borderRadius:'var(--r-sm)',padding:'0.7rem',background:i===stepper.step?'var(--accent-soft)':'var(--surface)'}}>{v}</div>)}</div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Modelo denso con bloques Q de 128 filas, sin bordes ni máscara: cada par produce una contribución dQ. Un buffer de parciales alternativo consume q × k × 128 × d elementos antes de reducir. El tráfico físico depende de tipos, caché y compilación.</p>
  </Widget>;
}
