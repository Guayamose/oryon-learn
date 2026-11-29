import {useState} from 'react';
import {Widget, Slider, Toggle, Readout} from '@/widgets/kit';

/** Simulación determinista de una biblioteca con habilidades correctas y defectuosas. */
export default function SkillGrowth({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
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
  events.push(en
   ? `Task ${i+1}: ${!available?'a prior skill is missing':!priorValid?'inherits a faulty skill':correct?'correct candidate':'faulty candidate'}; ${done?'solved':'unsolved'}.`
   : `Tarea ${i+1}: ${!available?'falta una habilidad previa':!priorValid?'hereda una habilidad defectuosa':correct?'candidata correcta':'candidata defectuosa'}; ${done?'resuelta':'sin resolver'}.`);
 }
 const broken=library.filter(x=>!x).length;
 return <Widget locale={locale} layout="bottom" hint={en?"Change the curriculum and toggle verification and retrieval. The behavior follows the stated deterministic rule.":"Cambia el currículo y activa o desactiva verificación y recuperación. El comportamiento sigue la regla determinista descrita."}
  onReset={()=>{setSteps(5);setVerify(true);setRetrieve(true);}}
  controls={<><Slider label={en?"Curriculum tasks":"Tareas del currículo"} min={1} max={6} step={1} value={steps} onChange={setSteps}/>
   <Toggle label={en?"Verify candidates":"Verificar candidatas"} checked={verify} onChange={setVerify}/><Toggle label={en?"Retrieve skills":"Recuperar habilidades"} checked={retrieve} onChange={setRetrieve}/></>}
  readouts={<><Readout label={en?"Tasks solved":"Tareas resueltas"} value={`${success} / ${steps}`}/><Readout label={en?"Faulty skills stored":"Habilidades defectuosas guardadas"} value={String(broken)}/></>}>
  <div style={{padding:'1rem',color:'var(--ink)'}}><p>{en?"Task 1 has no prerequisites; each later task requires every earlier skill. Candidates 2 and 5 are faulty by construction; a skill built on a faulty one also fails.":"La tarea 1 no tiene prerrequisitos; cada tarea posterior requiere todas las habilidades anteriores. Las candidatas 2 y 5 son defectuosas por construcción; una habilidad construida sobre otra defectuosa también falla."}</p>
   <ol>{events.map((event,i)=><li key={i}>{event}</li>)}</ol><p>{en?"This simulation does not measure model quality or prove verification is always sufficient.":"La simulación no mide la calidad de un modelo ni demuestra que verificar siempre sea suficiente."}</p></div>
 </Widget>;
}
