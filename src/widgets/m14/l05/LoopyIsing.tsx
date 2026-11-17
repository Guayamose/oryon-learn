import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,LineChart,Player,useStepper} from '@/widgets/kit';
import {isingRun} from './lib';
export default function LoopyIsing(){
 const [J,setJ]=useState(.8),[damping,setDamping]=useState(.3),stepper=useStepper(41,{interval:180,startAtEnd:true});
 const run=useMemo(()=>isingRun(J,damping),[J,damping]);const b=run.history[stepper.step],err=b.reduce((s,v,i)=>s+Math.abs(v-run.exact[i]),0)/9;
 return <Widget layout="bottom" hint="Cambia acoplamiento y amortiguación; reproduce las iteraciones y compara con la enumeración exacta." onReset={()=>{setJ(.8);setDamping(.3);stepper.setStep(40);stepper.setPlaying(false);}} controls={<><Slider label="Acoplamiento J" value={J} min={-1.5} max={1.5} step={.1} onChange={setJ}/><Slider label="Peso del mensaje anterior" value={damping} min={0} max={.9} step={.1} onChange={setDamping}/><Player stepper={stepper} label={s=>`iteración ${s}`}/></>} readouts={<><Readout label="Error absoluto medio" value={err.toFixed(4)}/><Readout label="Cambio máximo de mensaje" value={run.changes[stepper.step].toFixed(6)}/></>}>
 <LineChart height={240} x={{label:'nodo',domain:[0,8]}} y={{label:'P(espín +1)',domain:[0,1]}} series={[{name:'BP con ciclos',points:b.map((v,i)=>[i,v] as [number,number]),color:'var(--viz-1)'},{name:'Exacta, 512 estados',points:run.exact.map((v,i)=>[i,v] as [number,number]),color:'var(--viz-2)',dashed:true}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>Rejilla 3×3 con campos fijos [0.12, −0.08, 0.03, −0.05, 0.14, −0.10, 0.04, −0.02, 0.08]. Actualización síncrona; la amortiguación mezcla el mensaje anterior y el nuevo. Convergencia de mensajes no implica exactitud de las creencias.</p>
 </Widget>;
}
