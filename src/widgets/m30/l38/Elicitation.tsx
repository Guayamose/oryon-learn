import ElicitationEnglish from './Elicitation.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,LineChart,Readout,num} from '@/widgets/kit';

function ElicitationSpanish(){
  const [effort,setEffort]=useState(2),[threshold,setThreshold]=useState(.7);
  const score=(x:number)=>.9*(1-Math.exp(-x/3));
  const points=Array.from({length:101},(_,i)=>[i/10,score(i/10)] as [number,number]);
  return <Widget layout="bottom" hint="Curva hipotética para ilustrar una brecha de elicitación, no una medición de capacidad ni un pronóstico sobre un modelo." onReset={()=>{setEffort(2);setThreshold(.7);}}
    controls={<><Slider label="Esfuerzo de evaluación" min={0} max={10} step={.1} value={effort} onChange={setEffort}/><Slider label="Umbral de revisión" min={.1} max={.9} step={.05} value={threshold} onChange={setThreshold}/></>}
    readouts={<><Readout label="Puntuación observada" value={num(score(effort),2)}/><Readout label="Con el esfuerzo máximo representado" value={num(score(10),2)}/><Readout label="Umbral superado" value={score(effort)>=threshold?'Sí':'No'}/></>}>
    <LineChart series={[{name:'Capacidad observada hipotética',points,color:'var(--viz-1)'},{name:'Umbral',points:[[0,threshold],[10,threshold]],color:'var(--viz-2)',dashed:true}]} x={{label:'Esfuerzo (unidades hipotéticas)',domain:[0,10]}} y={{label:'Puntuación',domain:[0,1]}} marker={effort}/>
  </Widget>;
}


export default function Elicitation({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <ElicitationEnglish /> : <ElicitationSpanish />;
}
