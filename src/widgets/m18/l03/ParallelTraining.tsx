import {useEffect} from 'react';
import type { Locale } from '@/lib/i18n';
import {Widget,Player,useStepper,Readout,BarChart} from '@/widgets/kit';
const probabilities=[.2,.6,.4,.8,.5,.25]; const losses=probabilities.map(p=>-Math.log(p));
/** Compara dos órdenes de evaluación de la misma tabla de probabilidades fijada. */
export default function ParallelTraining({ locale = 'es' }: { locale?: Locale }) {
 const en = locale === 'en';
 const stepper=useStepper(7,{interval:450});useEffect(()=>{stepper.setStep(1)},[]);const t=stepper.step;
 return <Widget
   hint={en ? 'Play the sequence. Keeping the probability table fixed isolates the effect of computation order. Different trained models can produce different probabilities.' : 'Reproduce. La tabla de probabilidades está fijada para aislar el orden de cálculo, no para igualar dos modelos distintos.'}
   onReset={()=>{stepper.reset();stepper.setStep(1);}}
   controls={<Player stepper={stepper} label={s => (en ? 'step ' : 'paso ') + s} />}
   readouts={<>
     <Readout label={en ? 'Available recurrent losses' : 'Pérdidas recurrentes disponibles'} value={`${Math.min(t,6)} / 6`} />
     <Readout label={en ? 'Available parallel losses' : 'Pérdidas paralelas disponibles'} value={`${t>0?6:0} / 6`} />
   </>}>
 <div style={{padding:'0 .5rem',color:'var(--ink-2)',fontSize:'.8rem'}}>{en ? 'Recurrent order' : 'Orden recurrente'}</div>
 <BarChart data={losses.map((v,i)=>({label:`t${i+1}`,value:i<t?v:0}))}/>
 <div style={{padding:'0 .5rem',color:'var(--ink-2)',fontSize:'.8rem'}}>{en ? 'Parallel order' : 'Orden paralelo'}</div>
 <BarChart data={losses.map((v,i)=>({label:`t${i+1}`,value:t>0?v:0}))}/>
 </Widget>;
}
