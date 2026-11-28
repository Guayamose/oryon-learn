import {useState} from 'react';
import {Widget,Slider,Segmented,Readout} from '@/widgets/kit';
import data from './trajectoryData.json';

type Mode='normal'|'error'|'empty';
export default function Trajectory({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mode,setMode]=useState<Mode>('normal'),[step,setStep]=useState(0);
  const trial=data[mode],event=trial.events[Math.min(step,trial.events.length-1)];
  const box={padding:'.7rem',background:'var(--surface-2)',borderRadius:6,whiteSpace:'pre-wrap' as const,overflowWrap:'anywhere' as const,maxHeight:160,overflowY:'auto' as const};
  return <Widget locale={locale} layout="bottom" hint={en ? "Three real runs of the same local model and fictional task. The first observation is replaced by an error or empty response; each branch was regenerated. Input tokens include adapter demonstrations." : "Tres ejecuciones reales del mismo modelo local y tarea ficticia. La primera observación se cambia por un error o una respuesta vacía; cada rama se generó de nuevo. Los tokens de entrada incluyen demostraciones del adaptador."} onReset={()=>{setMode('normal');setStep(0);}}
    controls={<><Segmented label={en ? "First observation" : "Primera observación"} value={mode} onChange={v=>{setMode(v as Mode);setStep(0);}} options={[{value:'normal',label:'Normal'},{value:'error',label:'Error'},{value:'empty',label:(en ? 'Empty' : 'Vacía')}]}/><Slider label={en ? "Step" : "Paso"} min={0} max={trial.events.length-1} step={1} value={Math.min(step,trial.events.length-1)} onChange={setStep} format={v=>String(v+1)}/></>}
    readouts={<><Readout label={en ? "Call input tokens" : "Tokens de entrada de la llamada"} value={String(event.input_tokens)}/><Readout label={en ? "Output tokens" : "Tokens de salida"} value={String(event.output_tokens)}/><Readout label={en ? "Run stop reason" : "Parada de esta ejecución"} value={trial.stop}/></>}>
    <div style={{padding:'1rem',color:'var(--ink)'}}><p>{en ? "Question: In which country does Mira work?" : "Pregunta: ¿en qué país trabaja Mira?"}</p><p>{en ? "Model response:" : "Respuesta del modelo:"}</p><div tabIndex={0} role="region" aria-label={en ? "Model response" : "Respuesta del modelo"} style={box}>{event.raw}</div><p>{en ? "Observation or result:" : "Observación o resultado:"}</p><div tabIndex={0} role="region" aria-label={en ? "Tool observation" : "Observación de herramienta"} style={box}>{'observation' in event?(event.observation||(en ? '(empty)' : '(vacía)')):('final' in event?`${en ? "Final answer" : "Respuesta final"}: ${event.final}`:(en ? 'no observation' : 'sin observación'))}</div></div>
  </Widget>;
}
