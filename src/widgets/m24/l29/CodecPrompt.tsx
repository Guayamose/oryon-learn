import { useState } from 'react';
import { Widget, Slider, Readout, Legend } from '@/widgets/kit';

/** Esquema de generación por niveles: prompt, primer código y refinamiento. */
export default function CodecPrompt(){
 const [step,setStep]=useState(1);
 const label=['Prompt','Primer nivel','Otros niveles','Decodificar'][step];
 return <Widget hint="Avanza por las etapas. La rejilla representa el orden del procedimiento, no códigos ni audio generados por un modelo."
  onReset={()=>setStep(1)} controls={<Slider label="Etapa" value={step} min={0} max={3} step={1} onChange={setStep} />}
  readouts={<><Readout label="Etapa" value={label} /><Readout label="Prompt" value="3 segundos" /></>}>
  <div style={{padding:'1rem',overflowX:'auto',minWidth:0}}>
   <Legend items={[{label:'Prompt acústico',color:'var(--viz-1)',kind:'dot'},
     {label:'Primer nivel',color:'var(--viz-2)',kind:'dot'},{label:'Resto de niveles',color:'var(--viz-5)',kind:'dot'}]} />
   <div style={{display:'grid',gridTemplateColumns:'5.5rem repeat(8, minmax(2rem, 1fr))',gap:'0.2rem',minWidth:'22rem',marginTop:'1rem'}}>
    <span />{Array.from({length:8},(_,i)=><span key={i} style={{textAlign:'center',fontSize:'.75rem',color:'var(--ink-2)'}}>{i<3?'P':'N'}</span>)}
    {Array.from({length:8},(_,q)=><div key={q} style={{display:'contents'}}><span style={{fontSize:'.78rem',color:'var(--ink-2)'}}>Nivel {q+1}</span>{Array.from({length:8},(_,t)=>{
      const visible=t<3||(q===0&&step>=1)||(q>0&&step>=2);
      const color=t<3?'var(--viz-1)':q===0?'var(--viz-2)':'var(--viz-5)';
      return <span key={t} aria-label={visible?'token disponible':'sin generar'} style={{height:'1.3rem',border:'1px solid var(--line)',borderRadius:'var(--r-xs)',background:visible?color:'var(--surface-2)'}} />;
    })}</div>)}
   </div>
   <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>P: prompt; N: nuevo. Desliza horizontalmente para ver todos los códigos. Texto nuevo + prompt condicionan los niveles. {step===3?'El decodificador transforma los códigos en onda.':'La forma de onda se genera tras completar los códigos.'}</p>
  </div>
 </Widget>;
}
