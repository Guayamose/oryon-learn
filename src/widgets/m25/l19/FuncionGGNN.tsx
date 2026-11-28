import { useState, useId } from 'react';
import { Widget, Segmented, Slider, Toggle, Readout, Legend, num, useNarrow } from '@/widgets/kit';
import { TOY_GGNN } from './toyGGNNData';

type Mode='all'|'no_data'|'no_control';
const XY=[[65,95],[180,45],[300,95],[410,95]];
export default function FuncionGGNN({locale='es'}:{locale?:'es'|'en'}) { const en=locale==='en';
  const [nullable,setNullable]=useState(true),[guard,setGuard]=useState(true);
  const [mode,setMode]=useState<Mode>('all'),[step,setStep]=useState(3);
  const narrow=useNarrow(), id=useId().replace(/:/g,'');
  const names=en?['Pointer',guard?'Guard':'No guard','Read','Return']:['Puntero',guard?'Guarda':'Sin guarda','Lectura','Retorno'];
  const data=TOY_GGNN[`${nullable?1:0}${guard?1:0}-${mode}`];
  const edges=[{u:0,v:2,type:'Datos',color:'var(--viz-1)',visible:mode!=='no_data'}, {u:1,v:2,type:'Control',color:'var(--viz-2)',visible:mode!=='no_control'}, {u:2,v:3,type:'Secuencia',color:'var(--ink-2)',visible:true}];
  return <Widget locale={locale} hint={en?"Change the pointer assumption, guard, edge type and message step.":"Cambia el supuesto sobre el puntero, la guarda, el tipo de arista y el paso de mensajes."} onReset={()=>{setNullable(true);setGuard(true);setMode('all');setStep(3);}}
    controls={<><Toggle label={en?"Pointer may be null":"Puntero puede ser nulo"} checked={nullable} onChange={setNullable} /><Toggle label={en?"Include null guard":"Incluir guarda de nulidad"} checked={guard} onChange={setGuard} /><Segmented label={en?"Edge ablation":"Ablación de aristas"} value={mode} onChange={setMode} options={[{value:'all',label:en?'All':'Todas'}, {value:'no_data',label:en?'Without data':'Sin datos'}, {value:'no_control',label:en?'Without control':'Sin control'}]} /><Slider label={en?"Message step":"Paso de mensajes"} value={step} min={0} max={3} step={1} onChange={setStep} /></>}
    readouts={<><Readout label={en?"Trained head score":"Puntuación de la cabeza entrenada"} value={num(data.prob[step],4)} /><Readout label={en?"Read state norm":"Norma del estado de lectura"} value={num(data.norms[step][2],3)} /><Readout label={en?"Synthetic code label":"Etiqueta sintética del código"} value={nullable&&!guard?(en?'Possible null':'Posible nulo'):(en?'No such case':'Sin ese caso')} /></>}
  >
    <pre style={{whiteSpace:'pre-wrap',padding:'0.7rem 1rem',margin:0,fontSize:'var(--text-sm)',color:'var(--ink)',background:'var(--surface-2)'}}>{`int read_demo(int *p) {\n${guard?'  if (p == 0) return 0;\n':''}  return *p;\n}`}</pre>
    <div style={{padding:'0.5rem 1rem'}}><Legend items={[{label:en?'Data':'Datos',color:'var(--viz-1)',kind:'line'},{label:'Control',color:'var(--viz-2)',kind:'line'},{label:en?'Sequence':'Secuencia',color:'var(--ink-2)',kind:'line'}]} /></div>
    <svg viewBox="0 0 480 155" role="img" aria-label={en?"Synthetic function graph":"Grafo sintético de la función"} style={{width:'100%',height:'auto'}}>
      <defs><marker id={id} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="var(--ink-2)" /></marker></defs>
      {edges.filter(e=>e.visible).map(e=><line key={e.type} x1={XY[e.u][0]+15} y1={XY[e.u][1]} x2={XY[e.v][0]-19} y2={XY[e.v][1]} stroke={e.color} strokeWidth="3" markerEnd={`url(#${id})`} />)}
      {XY.map(([x,y],i)=><g key={names[i]}><circle cx={x} cy={y} r={10+Math.min(data.norms[step][i],3)*3} fill="var(--viz-surface)" stroke="var(--ink-2)" strokeWidth="2" /><text x={x} y={y+38} textAnchor="middle" fontSize={narrow?18:15} fill="var(--ink)">{names[i]}</text></g>)}
    </svg>
    <p style={{padding:'0 1rem',color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en?"Circles show state norm at each node. The guard node is an empty placeholder when there is no check. The head trained only on step 3; applying it to earlier steps is a probe. Removing an edge changes what the model sees, not code or its label.":"Círculos: norma del estado en cada nodo. El nodo de guarda es un marcador vacío cuando no hay comprobación. La cabeza se entrenó solo en el paso 3; aplicarla a pasos anteriores es una sonda. Quitar una arista cambia lo que ve el modelo, no el código ni su etiqueta."}</p>
  </Widget>;
}
