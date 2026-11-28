import type { Locale } from '@/lib/i18n';
import {useEffect,useState} from 'react';
import {Widget,Slider,Player,useStepper,Readout,Plot,Arrow,Legend,fmt,r2} from '@/widgets/kit';
/** Una pareja seno-coseno se desplaza mediante la misma rotación para cualquier posición. */
export default function ShiftRotation({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [t,setT]=useState(3),[pair,setPair]=useState(0);const stepper=useStepper(17,{interval:400});useEffect(()=>{stepper.setStep(1)},[]);const k=stepper.step,d=8,omega=10000**(-2*pair/d),a=t*omega,b=(t+k)*omega;
 return <Widget hint={en ? "Play the shift and change t or the frequency pair." : "Reproduce el desplazamiento y cambia t o el par de frecuencias."} onReset={()=>{setT(3);setPair(0);stepper.reset();stepper.setStep(1)}} controls={<><Slider label={en ? "Position t" : "Posición t"} value={t} min={0} max={32} step={1} onChange={setT}/><Slider label={en ? "Frequency pair" : "Par de frecuencia"} value={pair} min={0} max={3} step={1} onChange={setPair}/><Player stepper={stepper} label={n=>(en ? 'shift ' : 'desplazamiento ') + n}/></>} readouts={<><Readout label={en ? "Angular frequency" : "Frecuencia angular"} value={fmt(omega,4)}/><Readout label={en ? "Rotation angle" : "Ángulo de giro"} value={fmt(k*omega,3)}/></>}>
 <Legend items={[{label:'PE(t)',color:'var(--viz-1)',kind:'line'},{label:'PE(t+k)',color:'var(--viz-5)',kind:'line'}]}/><Plot x={[-1.2,1.2]} y={[-1.2,1.2]} ariaLabel={en ? "Rotation of a sine-cosine pair" : "Rotación de una pareja seno coseno"}><Arrow to={[r2(Math.sin(a)),r2(Math.cos(a))]} color="var(--viz-1)"/><Arrow to={[r2(Math.sin(b)),r2(Math.cos(b))]} color="var(--viz-5)"/></Plot>
 </Widget>;
}
