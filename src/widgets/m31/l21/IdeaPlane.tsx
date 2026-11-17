import { useState } from 'react';
import { Widget, Slider, Readout, ScatterPlot } from '@/widgets/kit';

export default function IdeaPlane() {
  const initial=[{feasible:4,interest:7,after:6},{feasible:8,interest:6,after:8},{feasible:6,interest:3,after:5}];
  const [ideas,setIdeas]=useState(initial);const [selected,setSelected]=useState(0);const [months,setMonths]=useState(6);
  const {feasible,interest,after}=ideas[selected];const update=(key:'feasible'|'interest'|'after',value:number)=>setIdeas(items=>items.map((item,i)=>i===selected?{...item,[key]:value}:item));
  const recommendation=feasible>=5 ? (interest>=5?'Desarrollar':'Justificar utilidad') : (interest>=5?'Probar primero':'Reconsiderar');
  return <Widget layout="bottom" hint="Las puntuaciones son juicios personales. Una prueba puede subir o bajar la viabilidad; el horizonte no garantiza un resultado." onReset={()=>{setIdeas(initial);setSelected(0);setMonths(6);}} controls={<><Slider label="Viabilidad inicial" value={feasible} min={0} max={10} step={1} onChange={v=>update('feasible',v)}/><Slider label="Interés" value={interest} min={0} max={10} step={1} onChange={v=>update('interest',v)}/><Slider label="Viabilidad tras la prueba" value={after} min={0} max={10} step={1} onChange={v=>update('after',v)}/><Slider label="Horizonte (meses)" value={months} min={1} max={24} step={1} onChange={setMonths}/></>} readouts={<Readout label="Lectura inicial" value={recommendation}/>}>
    <label>Idea seleccionada <select value={selected} onChange={e=>setSelected(Number(e.target.value))}>{ideas.map((_,i)=><option value={i} key={i}>Idea {i+1}</option>)}</select></label>
    <ScatterPlot points={[...ideas.map((idea,i)=>({x:idea.feasible,y:idea.interest,group:0,label:`Idea ${i+1}`})),{x:after,y:interest,group:1,label:'Seleccionada tras prueba'}]} groups={['Tres ideas iniciales','Seleccionada tras prueba']} x={{label:'Viabilidad estimada',domain:[0,10]}} y={{label:'Interés personal',domain:[0,10]}} height={240}/>
    <p>Coordenadas iniciales (viabilidad, interés): {ideas.map((idea,i)=>`Idea ${i+1} (${idea.feasible}, ${idea.interest})`).join('; ')}.</p>
    <p>Cuadrantes orientativos: interés y viabilidad altos, desarrollar; interés alto y viabilidad baja, probar; interés bajo y viabilidad alta, justificar su utilidad; ambos bajos, reconsiderar. El corte 5 es una convención didáctica.</p>
    <p>Con {months} meses, {months<=6?'prioriza una prueba que quepa pronto y tenga una decisión explícita.':'reserva hitos para actualizar la estimación antes de comprometer todo el plazo.'} Una prueba negativa puede reducir la viabilidad; no es una mejora automática.</p>
  </Widget>;
}
