import {useState} from 'react';
import {Widget,Slider,Segmented,Readout} from '@/widgets/kit';
import data from './trajectoryData.json';

type Mode='normal'|'error'|'empty';
export default function Trajectory(){
  const [mode,setMode]=useState<Mode>('normal'),[step,setStep]=useState(0);
  const trial=data[mode],event=trial.events[Math.min(step,trial.events.length-1)];
  const box={padding:'.7rem',background:'var(--surface-2)',borderRadius:6,whiteSpace:'pre-wrap' as const,overflowWrap:'anywhere' as const,maxHeight:160,overflowY:'auto' as const};
  return <Widget layout="bottom" hint="Tres ejecuciones reales del mismo modelo local y tarea ficticia. La primera observación se cambia por un error o una respuesta vacía; cada rama se generó de nuevo. Los tokens de entrada incluyen demostraciones del adaptador." onReset={()=>{setMode('normal');setStep(0);}}
    controls={<><Segmented label="Primera observación" value={mode} onChange={v=>{setMode(v as Mode);setStep(0);}} options={[{value:'normal',label:'Normal'},{value:'error',label:'Error'},{value:'empty',label:'Vacía'}]}/><Slider label="Paso" min={0} max={trial.events.length-1} step={1} value={Math.min(step,trial.events.length-1)} onChange={setStep} format={v=>String(v+1)}/></>}
    readouts={<><Readout label="Tokens de entrada de la llamada" value={String(event.input_tokens)}/><Readout label="Tokens de salida" value={String(event.output_tokens)}/><Readout label="Parada de esta ejecución" value={trial.stop}/></>}>
    <div style={{padding:'1rem',color:'var(--ink)'}}><p>Pregunta: ¿en qué país trabaja Mira?</p><p>Respuesta del modelo:</p><div tabIndex={0} role="region" aria-label="Respuesta del modelo" style={box}>{event.raw}</div><p>Observación o resultado:</p><div tabIndex={0} role="region" aria-label="Observación de herramienta" style={box}>{'observation' in event?(event.observation||'(vacía)'):('final' in event?`Respuesta final: ${event.final}`:'sin observación')}</div></div>
  </Widget>;
}
