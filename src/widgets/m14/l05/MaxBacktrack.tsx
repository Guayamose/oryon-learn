import {useMemo,useState} from 'react';
import {Widget,Select,Button,Readout,Player,useStepper} from '@/widgets/kit';
import {viterbi} from './lib';
const initial=[-1,-1,1,-1,1,1,1,-1];
export default function MaxBacktrack(){
 const [obs,setObs]=useState(initial),[node,setNode]=useState('2'),stepper=useStepper(17,{interval:350,startAtEnd:true});
 const run=useMemo(()=>viterbi(obs),[obs]);const visible=Math.max(0,stepper.step-8),forward=Math.min(8,stepper.step);
 const flip=()=>{setObs(old=>old.map((x,i)=>i===Number(node)?-x:x));stepper.setStep(0);stepper.setPlaying(false);};
 const box=(x:string,on:boolean)=>({padding:'.45rem',textAlign:'center' as const,border:'1px solid var(--line)',borderRadius:6,background:on?'var(--surface-3)':'transparent',fontVariantNumeric:'tabular-nums' as const});
 return <Widget layout="bottom" hint="Modifica una observación y reproduce la pasada de máximos y el retroceso desde el extremo derecho." onReset={()=>{setObs(initial);setNode('2');stepper.setStep(16);stepper.setPlaying(false);}} controls={<><Select label="Observación" value={node} onChange={setNode} options={obs.map((_,i)=>({value:String(i),label:`posición ${i+1}`}))}/><Button onClick={flip}>Invertir observación</Button><Player stepper={stepper} label={s=>s<=8?`Avance ${s}/8`:`Retroceso ${s-8}/8`}/></>} readouts={<><Readout label="Fase" value={stepper.step<=8?'máximos':'retroceso'}/><Readout label="Estado MPE completo" value={visible===8?run.path.map(x=>x===1?'+':'−').join(' '):'pendiente'}/></>}>
 <p>Observaciones ruidosas</p><div style={{display:'grid',gridTemplateColumns:'repeat(8,1fr)',gap:4}}>{obs.map((v,i)=><div key={i} style={box(v>0?'+':'−',i<forward)}>{v>0?'+':'−'}</div>)}</div>
 <p>Estados reconstruidos por retroceso</p><div style={{display:'grid',gridTemplateColumns:'repeat(8,1fr)',gap:4}}>{run.path.map((v,i)=><div key={i} style={box('',i>=8-visible)}>{i>=8-visible?(v>0?'+':'−'):'·'}</div>)}</div>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>Ocho espines, potencial de transición exp(0.8 xᵢxᵢ₊₁) y canal de inversión 0.15. El algoritmo guarda un predecesor por estado y usa un desempate fijo; escoger modos marginales por separado no equivale al retroceso.</p>
 </Widget>;
}
