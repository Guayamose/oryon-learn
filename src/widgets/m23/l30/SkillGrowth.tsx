import {useState} from 'react';
import {Widget, Slider, Toggle, Readout} from '@/widgets/kit';

/** Simulación determinista de una biblioteca con habilidades correctas y defectuosas. */
export default function SkillGrowth(){
 const [steps,setSteps]=useState(5),[verify,setVerify]=useState(true),[retrieve,setRetrieve]=useState(true);
 let library:boolean[]=[],success=0;
 const events:string[]=[];
 for(let i=0;i<steps;i++){
  const available=i===0||(retrieve && library.length===i);
  const priorValid=library.every(Boolean);
  const candidateValid=i%3!==1;
  const correct=priorValid&&candidateValid;
  const done=available&&correct;
  if(done) success++;
  if(available && (!verify||correct)) library.push(correct);
  events.push(`Tarea ${i+1}: ${!available?'falta una habilidad previa':!priorValid?'hereda una habilidad defectuosa':correct?'candidata correcta':'candidata defectuosa'}; ${done?'resuelta':'sin resolver'}.`);
 }
 const broken=library.filter(x=>!x).length;
 return <Widget layout="bottom" hint="Cambia el currículo y activa o desactiva verificación y recuperación. El comportamiento sigue la regla determinista descrita."
  onReset={()=>{setSteps(5);setVerify(true);setRetrieve(true);}}
  controls={<><Slider label="Tareas del currículo" min={1} max={6} step={1} value={steps} onChange={setSteps}/>
   <Toggle label="Verificar candidatas" checked={verify} onChange={setVerify}/><Toggle label="Recuperar habilidades" checked={retrieve} onChange={setRetrieve}/></>}
  readouts={<><Readout label="Tareas resueltas" value={`${success} / ${steps}`}/><Readout label="Habilidades defectuosas guardadas" value={String(broken)}/></>}>
  <div style={{padding:'1rem',color:'var(--ink)'}}><p>La tarea 1 no tiene prerrequisitos; cada tarea posterior requiere todas las habilidades anteriores. Las candidatas 2 y 5 son defectuosas por construcción; una habilidad construida sobre otra defectuosa también falla.</p>
   <ol>{events.map((event,i)=><li key={i}>{event}</li>)}</ol><p>La simulación no mide la calidad de un modelo ni demuestra que verificar siempre sea suficiente.</p></div>
 </Widget>;
}
