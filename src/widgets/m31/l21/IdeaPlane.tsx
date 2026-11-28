import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Slider, Readout, ScatterPlot } from '@/widgets/kit';

export default function IdeaPlane({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const initial=[{feasible:4,interest:7,after:6},{feasible:8,interest:6,after:8},{feasible:6,interest:3,after:5}];
  const [ideas,setIdeas]=useState(initial);const [selected,setSelected]=useState(0);const [months,setMonths]=useState(6);
  const {feasible,interest,after}=ideas[selected];const update=(key:'feasible'|'interest'|'after',value:number)=>setIdeas(items=>items.map((item,i)=>i===selected?{...item,[key]:value}:item));
  const recommendation=feasible>=5 ? (interest>=5?tr("Desarrollar"):tr("Justificar utilidad")) : (interest>=5?tr("Probar primero"):tr("Reconsiderar"));
  return <Widget locale={locale} layout="bottom" hint={tr("Las puntuaciones son juicios personales. Una prueba puede subir o bajar la viabilidad; el horizonte no garantiza un resultado.")} onReset={()=>{setIdeas(initial);setSelected(0);setMonths(6);}} controls={<><Slider label={tr("Viabilidad inicial")} value={feasible} min={0} max={10} step={1} onChange={v=>update('feasible',v)}/><Slider label={tr("Interés")} value={interest} min={0} max={10} step={1} onChange={v=>update('interest',v)}/><Slider label={tr("Viabilidad tras la prueba")} value={after} min={0} max={10} step={1} onChange={v=>update('after',v)}/><Slider label={tr("Horizonte (meses)")} value={months} min={1} max={24} step={1} onChange={setMonths}/></>} readouts={<Readout label={tr("Lectura inicial")} value={recommendation}/>}>
    <label>{""}{tr("Idea seleccionada")}{" "}<select value={selected} onChange={e=>setSelected(Number(e.target.value))}>{ideas.map((_,i)=><option value={i} key={i}>Idea {i+1}</option>)}</select></label>
    <ScatterPlot points={[...ideas.map((idea,i)=>({x:idea.feasible,y:idea.interest,group:0,label:`Idea ${i+1}`})),{x:after,y:interest,group:1,label:tr("Seleccionada tras prueba")}]} groups={[tr("Tres ideas iniciales"),tr("Seleccionada tras prueba")]} x={{label:tr("Viabilidad estimada"),domain:[0,10]}} y={{label:tr("Interés personal"),domain:[0,10]}} height={240}/>
    <p>{""}{tr("Coordenadas iniciales (viabilidad, interés):")}{" "}{ideas.map((idea,i)=>`Idea ${i+1} (${idea.feasible}, ${idea.interest})`).join('; ')}.</p>
    <p>{""}{tr("Cuadrantes orientativos: interés y viabilidad altos, desarrollar; interés alto y viabilidad baja, probar; interés bajo y viabilidad alta, justificar su utilidad; ambos bajos, reconsiderar. El corte 5 es una convención didáctica.")}{""}</p>
    <p>{""}{tr("Con")}{" "}{months} {" "}{tr("meses,")}{" "}{months<=6?tr("prioriza una prueba que quepa pronto y tenga una decisión explícita."):tr("reserva hitos para actualizar la estimación antes de comprometer todo el plazo.")} {" "}{tr("Una prueba negativa puede reducir la viabilidad; no es una mejora automática.")}{""}</p>
  </Widget>;
}
