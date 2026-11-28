import {useState} from 'react';
import type {ImageMetadata} from 'astro';
import {Widget,Segmented,Readout} from '@/widgets/kit';
import motion0 from './assets/motion-0.png';
import motion1 from './assets/motion-1.png';
import appearance0 from './assets/appearance-0.png';
import appearance1 from './assets/appearance-1.png';
import results from './assets/sampling-results.json';

type Task='motion'|'appearance';
type Count='1'|'4'|'8'|'16';
type Spacing='1'|'2';
type Label='0'|'1';
const strips={motion:{'0':motion0,'1':motion1},appearance:{'0':appearance0,'1':appearance1}} as unknown as Record<Task,Record<Label,ImageMetadata>>;

export default function FrameSampling({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const english = locale === 'en';
 const [task,setTask]=useState<Task>('motion'),[count,setCount]=useState<Count>('4'),[spacing,setSpacing]=useState<Spacing>('1'),[label,setLabel]=useState<Label>('0');
 const frames=Number(count),step=Number(spacing),indices=Array.from({length:frames},(_,i)=>Math.min(15,i*step));
 const row=results.find(r=>r.task===task&&r.frames===frames&&r.spacing===step)!;
 return <Widget hint={english ? "Paired 16×16 synthetic sequences and a linear ridge classifier. Figures are from 100 held-out clips, not UCF101 or VideoMAE." : "Secuencias sintéticas emparejadas de 16×16 píxeles y clasificador lineal ridge. Las cifras son de 100 clips reservados, no de UCF101 ni de VideoMAE."}
  onReset={()=>{setTask('motion');setCount('4');setSpacing('1');setLabel('0')}}
  controls={<><Segmented label={english ? "Task" : "Tarea"} value={task} onChange={setTask} options={[{value:'motion',label:(english ? 'Motion' : 'Movimiento')},{value:'appearance',label:'Color'}]}/>
   <Segmented label={english ? "Example" : "Ejemplo"} value={label} onChange={setLabel} options={task==='motion'?[{value:'0',label:(english ? 'Close' : 'Cerrar')},{value:'1',label:(english ? 'Open' : 'Abrir')}]:[{value:'0',label:(english ? 'Red' : 'Rojo')},{value:'1',label:(english ? 'Blue' : 'Azul')}]}/>
   <Segmented label={english ? "Frames" : "Fotogramas"} value={count} onChange={setCount} options={[{value:'1',label:'1'},{value:'4',label:'4'},{value:'8',label:'8'},{value:'16',label:'16'}]}/>
   <Segmented label={english ? "Spacing" : "Separación"} value={spacing} onChange={setSpacing} options={[{value:'1',label:(english ? '1 step' : '1 paso')},{value:'2',label:(english ? '2 steps' : '2 pasos')}]}/></>}
  readouts={<><Readout label={english ? "Correct on test" : "Aciertos en prueba"} value={`${row.correct} / ${row.total}`}/><Readout label={english ? "Features per clip" : "Características por clip"} value={row.features.toLocaleString('es-ES')}/></>}>
  <div style={{padding:'1rem',display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(3.5rem,1fr))',gap:'.45rem'}}>
   {indices.map((index,i)=><div key={i} style={{minWidth:0,textAlign:'center',color:'var(--ink-2)',fontSize:'.75rem'}}>
    <div role="img" aria-label={`${english ? "Frame" : "Fotograma"} ${index+1}`} style={{width:'100%',aspectRatio:'1',backgroundImage:`url("${strips[task][label].src}")`,backgroundSize:'1600% 100%',backgroundPosition:`${index/15*100}% 0`,imageRendering:'pixelated',border:'1px solid var(--line)'}}/>
    t={index+1}
   </div>)}
  </div>
  <p style={{padding:'0 1rem',color:'var(--ink-2)',fontSize:'.85rem'}}>{english ? "Opening and closing share the same first frame within each pair. Past the end frame 16 repeats; displayed cost counts input values, not GPU time." : "El primer fotograma de apertura y cierre es idéntico dentro de cada pareja. Al pasar del final se repite el fotograma 16; el coste mostrado cuenta valores de entrada, no tiempo de GPU."}</p>
 </Widget>;
}
