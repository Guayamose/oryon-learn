import type { Locale } from '@/lib/i18n';
import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,LineChart,Player,useStepper} from '@/widgets/kit';
import {useWidgetLocale} from '@/widgets/kit/locale';
import {isingRun} from './lib';
export default function LoopyIsing({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [J,setJ]=useState(.8),[damping,setDamping]=useState(.3),stepper=useStepper(41,{interval:180,startAtEnd:true});
 const run=useMemo(()=>isingRun(J,damping),[J,damping]);const b=run.history[stepper.step],err=b.reduce((s,v,i)=>s+Math.abs(v-run.exact[i]),0)/9;
 return <Widget locale={localeOverride} layout="bottom" hint={en?'Change coupling and damping; replay iterations and compare with exact enumeration.':'Cambia acoplamiento y amortiguación; reproduce las iteraciones y compara con la enumeración exacta.'} onReset={()=>{setJ(.8);setDamping(.3);stepper.setStep(40);stepper.setPlaying(false);}} controls={<><Slider label={en?'Coupling J':'Acoplamiento J'} value={J} min={-1.5} max={1.5} step={.1} onChange={setJ}/><Slider label={en?'Previous message weight':'Peso del mensaje anterior'} value={damping} min={0} max={.9} step={.1} onChange={setDamping}/><Player locale={localeOverride} stepper={stepper} label={s=>`${en?'iteration':'iteración'} ${s}`}/></>} readouts={<><Readout label={en?'Mean absolute error':'Error absoluto medio'} value={err.toFixed(4)}/><Readout label={en?'Maximum message change':'Cambio máximo de mensaje'} value={run.changes[stepper.step].toFixed(6)}/></>}>
 <LineChart height={240} x={{label:en?'node':'nodo',domain:[0,8]}} y={{label:en?'P(spin +1)':'P(espín +1)',domain:[0,1]}} series={[{name:en?'Loopy BP':'BP con ciclos',points:b.map((v,i)=>[i,v] as [number,number]),color:'var(--viz-1)'},{name:en?'Exact, 512 states':'Exacta, 512 estados',points:run.exact.map((v,i)=>[i,v] as [number,number]),color:'var(--viz-2)',dashed:true}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>{en?'3×3 grid with fixed fields [0.12, −0.08, 0.03, −0.05, 0.14, −0.10, 0.04, −0.02, 0.08]. Synchronous updates; damping mixes old and new messages. Message convergence does not imply belief accuracy.':'Rejilla 3×3 con campos fijos [0.12, −0.08, 0.03, −0.05, 0.14, −0.10, 0.04, −0.02, 0.08]. Actualización síncrona; la amortiguación mezcla el mensaje anterior y el nuevo. Convergencia de mensajes no implica exactitud de las creencias.'}</p>
 </Widget>;
}
