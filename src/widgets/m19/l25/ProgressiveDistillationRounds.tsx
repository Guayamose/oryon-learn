import { useState, type CSSProperties } from 'react';
import { Player, Segmented, Widget, num, useStepper } from '@/widgets/kit';
import results from './distillation-results.json';
import image0 from './distillation-images/round-0.png';
import image1 from './distillation-images/round-1.png';
import image2 from './distillation-images/round-2.png';
import image3 from './distillation-images/round-3.png';

type Round='0'|'1'|'2'|'3';
const images:unknown[]=[image0,image1,image2,image3];
function imageUrl(value:unknown){if(typeof value==='string')return value;if(value&&typeof value==='object'&&'src' in value)return String(value.src);return '';}
export default function ProgressiveDistillationRounds(){
 const [round,setRound]=useState<Round>('0'),player=useStepper(8,{interval:900}),row=results.rounds[Number(round)],teacher=256/2**player.step,student=teacher/2;
 const completed=results.rounds.slice(1,Number(round)+1),teacherForwards=completed.reduce((s,r)=>s+(r.training?.teacher_forward_images??0),0),studentForwards=completed.reduce((s,r)=>s+(r.training?.student_forward_images??0),0),studentBackwards=completed.reduce((s,r)=>s+(r.training?.student_backward_images??0),0);
 const box:CSSProperties={border:'1px solid var(--line)',borderRadius:'.5rem',padding:'.6rem',minWidth:0,background:'var(--surface-2)'};
 return <Widget layout="bottom" hint="Reproduce las ocho rondas teóricas y compara las cuatro mediciones reales de la prueba corta." onReset={()=>{player.reset();setRound('0');}} controls={<Segmented label="Ronda medida" value={round} onChange={setRound} options={[{value:'0',label:'Maestro 8'},{value:'1',label:'Alumno 4'},{value:'2',label:'Alumno 2'},{value:'3',label:'Alumno 1'}]}/>} readouts={<>
  <div><span style={{color:'var(--ink-2)'}}>NFE de muestreo</span><br/><strong>{row.nfe}</strong></div><div><span style={{color:'var(--ink-2)'}}>FID de ocho muestras</span><br/><strong>{num(row.fid,2)}</strong></div><div><span style={{color:'var(--ink-2)'}}>Recorte previo</span><br/><strong>{num(100*row.fraction_clipped,1)} %</strong></div>
 </>}>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 .5rem'}}>Esquema de una destilación 256 → 1: en cada ronda el alumno aprende a aproximar dos saltos consecutivos del maestro con uno. La animación cuenta rondas, no representa imágenes entrenadas a 256 pasos.</p>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,200px),1fr))',gap:'.55rem'}}>
   <div style={box}><strong>Maestro: {teacher} pasos</strong><p style={{margin:'.35rem 0 0',fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Estado inicial → intermedio → destino<br/>Dos evaluaciones en este par</p></div>
   <div style={box}><strong>Alumno: {student} {student===1?'paso':'pasos'}</strong><p style={{margin:'.35rem 0 0',fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Estado inicial → destino predicho<br/>Una evaluación para el salto</p></div>
  </div>
  <div style={{margin:'.75rem 0'}}><Player stepper={player} label={i=>`Ronda ${i+1} de 8`}/></div>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,200px),1fr))',gap:'.7rem',alignItems:'start'}}>
   <div style={box}><strong>Prueba medida: {row.nfe} NFE</strong><img src={imageUrl(images[Number(round)])} alt={`Ocho muestras reales de la ronda ${round}`} style={{display:'block',width:'100%',maxWidth:256,height:'auto',imageRendering:'pixelated',marginTop:'.5rem',border:'1px solid var(--line)'}}/></div>
   <div style={box}><strong>Coste acumulado de los alumnos</strong><p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'.4rem 0 0'}}>Forward del maestro: {teacherForwards} ejemplos<br/>Forward del alumno: {studentForwards} ejemplos<br/>Backward del alumno: {studentBackwards} ejemplos</p></div>
  </div>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.7rem 0 0'}}>La prueba reproducible usa CIFAR-10: {results.train_count} imágenes de entrenamiento, {results.test_count} de test, docente ε de ancho {results.teacher.width} y T = {results.teacher.T} con solo {results.teacher.effective_updates} actualizaciones previas. Se midieron 8 → 4 → 2 → 1 NFE con los mismos ocho latentes generados desde la semilla {results.sample_seed}, y dos actualizaciones de alumno por ronda. Las cuentas son ejemplos procesados, no FLOPs; excluyen entrenar el docente y evaluar FID.</p>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>FID usa InceptionV3W de clean-fid con RGB uint8 y bicúbico a 299. Solo hay ocho imágenes por lado, la covarianza en 2048 dimensiones tiene rango máximo 7 y el resultado es extremadamente sesgado. Precisión y cobertura kNN con k = 3 fueron cero en esta prueba; no prueban ausencia de diversidad. El docente y los alumnos apenas están entrenados, la distribución terminal del proceso directo se aleja de la normal de arranque y se recorta una gran fracción de componentes RGB: las imágenes parecen ruido y estos números no permiten clasificar métodos. Cifras, hashes y protocolo: <code>distillation-results.json</code>; código: <code>progressive_distillation.py</code>.</p>
 </Widget>;
}
