import { useState } from 'react';
import { Readout, Select, Widget } from '@/widgets/kit';

type Shape='many-one'|'one-many'|'aligned'|'seq2seq';
type Task='sentiment'|'tagging'|'translation'|'caption'|'speech'|'language';
const shapes:{value:Shape;label:string}[]=[
  {value:'many-one',label:'Muchos a uno'},
  {value:'one-many',label:'Uno a muchos'},
  {value:'aligned',label:'Muchos a muchos alineado'},
  {value:'seq2seq',label:'Secuencia a secuencia'},
];
const tasks:Record<Task,{label:string;shape:Shape;note:string;loss:string}>={
  sentiment:{label:'Sentimiento de una reseña',shape:'many-one',note:'La entrada contiene varios tokens y se predice una etiqueta para la reseña.',loss:'Una pérdida sobre la etiqueta de la secuencia.'},
  tagging:{label:'Etiquetado gramatical por token',shape:'aligned',note:'La etiqueta de cada token se alinea con una posición de entrada.',loss:'En este ejemplo, una pérdida por posición etiquetada, excluyendo padding. Un CRF puede usar una pérdida conjunta.'},
  translation:{label:'Traducción automática',shape:'seq2seq',note:'Entrada y salida pueden tener longitudes distintas y no hay correspondencia uno a uno obligatoria.',loss:'En este ejemplo autoregresivo con prefijos de referencia, una pérdida por token de salida, incluido EOS según el protocolo.'},
  caption:{label:'Descripción de una imagen',shape:'one-many',note:'Una imagen condiciona una secuencia de palabras; el encoder puede representar internamente muchos parches.',loss:'Una pérdida por token de la descripción.'},
  speech:{label:'Reconocimiento de voz',shape:'seq2seq',note:'Los fotogramas de entrada y los caracteres no tienen correspondencia uno a uno conocida. Como ejemplo, CTC suma sobre alineamientos latentes monótonos.',loss:'Una pérdida conjunta: el negativo del logaritmo de la suma de probabilidades de alineamientos válidos. Otras arquitecturas usan otras pérdidas.'},
  language:{label:'Modelo de lenguaje causal',shape:'aligned',note:'La salida yₜ predice xₜ₊₁ a partir del prefijo x₁, …, xₜ. Cada objetivo está desplazado una posición respecto a la entrada; la última predicción puede ser EOS.',loss:'Una pérdida por siguiente token válido con prefijos de referencia; la máscara excluye padding.'},
};
const options=(Object.keys(tasks) as Task[]).map(value=>({value,label:tasks[value].label}));

export default function SequenceTaskShapes() {
  const [task,setTask]=useState<Task>('speech'),[answer,setAnswer]=useState<Shape|null>(null);
  const current=tasks[task],correct=answer===current.shape;
  const chooseTask=(value:Task)=>{setTask(value);setAnswer(null);};
  const positions=(count:number)=>Array.from({length:count},(_,i)=>190+70*(i-(count-1)/2));
  const inputCount=current.shape==='one-many'?1:4,outputCount=current.shape==='many-one'?1:current.shape==='seq2seq'?3:4;
  const xs=positions(inputCount),ys=positions(outputCount);
  return <Widget layout="bottom" ariaLabel="Clasificación de tareas secuenciales" onReset={()=>{setTask('speech');setAnswer(null);}}
    hint="Selecciona una tarea y arrástrala a una forma, o pulsa la forma. Después examina el diagrama y el lugar de la pérdida."
    controls={<Select<Task> label="Tarea" value={task} onChange={chooseTask} options={options}/>}
    readouts={<><Readout label="Tu elección" value={answer?shapes.find(s=>s.value===answer)!.label:'Sin responder'}/>
      <Readout label="Resultado" value={answer?(correct?'Correcto':'Revísalo'):'Elige una forma'}/></>}>
    <p draggable onDragStart={event=>event.dataTransfer.setData('text/plain',task)} style={{padding:'8px 10px',border:'1px solid var(--line)',borderRadius:8,cursor:'grab',fontWeight:600}}>{current.label}</p>
    <div style={{display:'flex',flexWrap:'wrap',gap:8}}>{shapes.map(shape=><button key={shape.value} type="button" onClick={()=>setAnswer(shape.value)}
      onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault();if(event.dataTransfer.getData('text/plain')===task)setAnswer(shape.value);}}
      aria-pressed={answer===shape.value} style={{padding:'8px 10px',border:'1px solid var(--line)',borderRadius:8,background:answer===shape.value?'var(--surface-2)':'var(--surface)',color:'var(--ink)',cursor:'pointer'}}>{shape.label}</button>)}</div>
    {answer&&<>
      <p aria-live="polite" style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{correct?'Correcto. ':`La forma más adecuada aquí es ${shapes.find(s=>s.value===current.shape)!.label.toLowerCase()}. `}{current.note}</p>
      <svg viewBox="0 0 360 170" role="img" aria-label={`Esquema de ${shapes.find(s=>s.value===current.shape)!.label}: ${inputCount} elementos de entrada y ${outputCount} de salida como ejemplo. ${task==='speech'?'La pérdida CTC es conjunta sobre la transcripción.':task==='language'?'La salida en cada posición predice el siguiente token a partir del prefijo.':'Hay una pérdida por salida en este ejemplo.'}`} style={{display:'block',width:'100%',height:'auto'}}>
        <text x="10" y="34" fill="var(--ink-2)" fontSize="11">Entrada</text><text x="10" y="115" fill="var(--ink-2)" fontSize="11">Salida</text>
        {xs.map((x,i)=><g key={`x${i}`}><rect x={x-24} y="14" width="48" height="30" rx="5" fill="var(--surface)" stroke="var(--viz-1)" strokeWidth="2"/><text x={x} y="34" textAnchor="middle" fill="var(--ink)" fontSize="11">{task==='caption'?'imagen':`x${i+1}`}</text></g>)}
        <rect x="124" y="61" width="112" height="28" rx="5" fill="var(--surface-2)" stroke="var(--line)"/><text x="180" y="79" textAnchor="middle" fill="var(--ink)" fontSize="11">Modelo</text>
        {xs.map((x,i)=><line key={`a${i}`} x1={x} y1="44" x2="180" y2="61" stroke="var(--ink-2)"/>)}
        {ys.map((x,i)=><g key={`y${i}`}><line x1="180" y1="89" x2={x} y2="101" stroke="var(--ink-2)"/><rect x={x-24} y="101" width="48" height="30" rx="5" fill="var(--surface)" stroke="var(--viz-2)" strokeWidth="2"/><text x={x} y="121" textAnchor="middle" fill="var(--ink)" fontSize="11">{task==='language'?`x${i+2}`:`y${i+1}`}</text></g>)}
        {task==='speech'?<><line x1={ys[0]} x2={ys[ys.length-1]} y1="139" y2="139" stroke="var(--viz-3)" strokeWidth="2"/><text x="190" y="157" textAnchor="middle" fill="var(--ink-2)" fontSize="11">Pérdida CTC conjunta</text></>:<>{ys.map((x,i)=><circle key={`loss${i}`} cx={x} cy="139" r="3" fill="var(--viz-3)"/>)}<text x="190" y="157" textAnchor="middle" fill="var(--ink-2)" fontSize="11">Pérdida por salida</text></>}
      </svg>
      <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}><strong>Pérdida:</strong> {current.loss} El esquema resume cantidades de entrada y salida; sus líneas no representan conexiones internas ni autorizan a una salida causal a consultar tokens futuros.</p>
    </>}
  </Widget>;
}
