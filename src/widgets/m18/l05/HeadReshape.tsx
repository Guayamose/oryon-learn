import {useState} from 'react';
import type { Locale } from '@/lib/i18n';
import {Widget,Slider,Toggle,Player,useStepper,Readout} from '@/widgets/kit';
/** El índice plano de cada característica evidencia el error de reshape sin transponer. */
export default function HeadReshape({ locale = 'es' }: { locale?: Locale }) {
 const en = locale === 'en';
 const [b,setB]=useState(0),[t,setT]=useState(0),[h,setH]=useState(0),[wrong,setWrong]=useState(false);
 const stepper=useStepper(5,{interval:800});
 const good=(b*3*2+t*2+h)*2,bad=(b*2*3+h*3+t)*2;
 const start=wrong?bad:good;
 const stages = en
   ? ['Projection: (B,T,3d)', 'Split Q, K and V: (B,T,d)', 'Reshape: (B,T,H,dₖ)', 'Transpose: (B,H,T,dₖ)', 'Attention and merge: (B,T,d)']
   : ['Proyección: (B,T,3d)', 'Separar Q, K y V: (B,T,d)', 'Reshape: (B,T,H,dₖ)', 'Transponer: (B,H,T,dₖ)', 'Atención y fusión: (B,T,d)'];
 return <Widget
   hint={en ? 'Step through the shapes and select a coordinate. Enable direct reshaping and compare the recovered features.' : 'Avanza por las formas y selecciona una coordenada. Activa el error y compara las características recuperadas.'}
   onReset={()=>{setB(0);setT(0);setH(0);setWrong(false);stepper.reset()}}
   controls={<>
     <Player stepper={stepper} label={s => en ? `step ${s+1} of 5` : `paso ${s+1} de 5`} />
     <Slider label={en ? 'Example b' : 'Ejemplo b'} value={b} min={0} max={1} step={1} onChange={setB} />
     <Slider label="Token t" value={t} min={0} max={2} step={1} onChange={setT} />
     <Slider label={en ? 'Head h' : 'Cabeza h'} value={h} min={0} max={1} step={1} onChange={setH} />
     <Toggle label={en ? 'Error: direct reshape' : 'Error: reshape directo'} checked={wrong} onChange={setWrong} />
   </>}
   readouts={<>
     <Readout label={en ? 'Original indices' : 'Índices originales'} value={`${start}, ${start+1}`} emphasis />
     <Readout label={en ? 'Correct indices' : 'Índices correctos'} value={`${good}, ${good+1}`} />
   </>}>
 <div style={{display:'grid',gap:'.5rem',padding:'1rem'}}>{stages.map((s,i)=><div key={s} style={{padding:'.65rem',border:'1px solid var(--line)',borderRadius:'.4rem',background:i===stepper.step?'var(--brand-soft)':'var(--surface)',color:'var(--ink)'}}>{i+1}. {s}</div>)}</div>
 </Widget>;
}
