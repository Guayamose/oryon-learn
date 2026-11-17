import {useMemo,useState} from 'react';
import {Widget,Slider,Button,Readout,Player,useStepper} from '@/widgets/kit';
import {channelExperiment} from './lib';
export default function LDPCDecoder(){
 const [p,setP]=useState(.06),[seed,setSeed]=useState(4),stepper=useStepper(13,{interval:500,startAtEnd:true});
 const run=useMemo(()=>channelExperiment(p,seed),[p,seed]),first=run.first,at=Math.min(stepper.step,first.history.length-1),bits=first.history[at];
 const row=(label:string,values:number[])=> <div><p style={{margin:'.5rem 0',fontSize:'.85rem'}}>{label}</p><div style={{display:'grid',gridTemplateColumns:'repeat(12,1fr)',gap:3}}>{values.map((v,i)=><span key={i} style={{textAlign:'center',fontSize:12,borderRadius:4,padding:'.2rem 0',background:v!==first.truth[i]?'var(--viz-2)':'var(--surface-3)',color:v!==first.truth[i]?'white':'var(--ink)'}}>{v}</span>)}</div></div>;
 return <Widget layout="bottom" hint="Reproduce la decodificación del primer bloque y cambia el ruido. Rojo marca errores respecto a la palabra transmitida, conocida solo en la simulación." onReset={()=>{setP(.06);setSeed(4);stepper.setStep(12);stepper.setPlaying(false);}} controls={<><Slider label="Probabilidad de inversión" value={p} min={.01} max={.2} step={.01} onChange={setP}/><Button onClick={()=>{setSeed(seed+1);stepper.setStep(12);}}>Nuevo experimento</Button><Player stepper={stepper} label={s=>`iteración mostrada ${Math.min(s,first.history.length-1)}`}/></>} readouts={<><Readout label="Síndrome no nulo, controles" value={String(first.syndrome[at])}/><Readout label="BER recibida, 48 bloques" value={run.raw.toFixed(3)}/><Readout label="BER tras BP, 48 bloques" value={run.ber.toFixed(3)}/><Readout label="Bloques con error, 48" value={run.bler.toFixed(3)}/></>}>
 {row('Recibido',first.received)}{row('Estimación de BP',bits)}
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>Código sistemático de 36 bits y 12 controles, generado con semilla 7 y columnas de información distintas; 48 mensajes y ruido simulados con otra semilla fija. BP se detiene con síndrome cero o tras 12 iteraciones. Un síndrome cero no garantiza que el bloque coincida con el transmitido. Las tasas son estimaciones pequeñas, no un umbral asintótico.</p>
 </Widget>;
}
