import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,rng} from '@/widgets/kit';

/** Etiquetas falsas concentradas en ítems donde los modelos discrepan. */
export default function LabelNoise({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [flips,setFlips]=useState(80);
 const values=useMemo(()=>{
  const gen=rng(14);let cleanA=0,cleanB=0,noisyA=0,noisyB=0;
  for(let i=0;i<1000;i++){
   const y=gen.uniform()<.5?0:1;
   const a=i<200?y:(gen.uniform()<.9?y:1-y);
   const b=i<200?1-y:(gen.uniform()<.95?y:1-y);
   const observed=i<flips?1-y:y;
   cleanA+=Number(a===y);cleanB+=Number(b===y);noisyA+=Number(a===observed);noisyB+=Number(b===observed);
  }
  return [cleanA,cleanB,noisyA,noisyB].map(v=>v/10);
 },[flips]);
 return <Widget locale={locale} layout="bottom" controls={<Slider label={tr("Etiquetas invertidas entre los 200 ítems de desacuerdo")} min={0} max={200} step={10} value={flips} onChange={setFlips}/>} readouts={<><Readout label={tr("A y B con etiquetas verdaderas")} value={`${values[0].toFixed(1)} % / ${values[1].toFixed(1)} %`}/><Readout label={tr("A y B con etiquetas observadas")} value={`${values[2].toFixed(1)} % / ${values[3].toFixed(1)} %`}/></>} onReset={()=>setFlips(80)} hint={tr("Simulación explícita: A acierta los 200 ítems seleccionables y B falla; en los otros 800 sus aciertos se generan con probabilidades 0.90 y 0.95.")}>
 <div role="img" aria-label={tr("Precisión con etiquetas verdaderas y observadas")} style={{padding:'0.5rem'}}>{[tr("A verdadera"),tr("B verdadera"),tr("A observada"),tr("B observada")].map((label,i)=><div key={label} style={{display:'grid',gridTemplateColumns:'6rem minmax(0,1fr) 3.2rem',gap:8,alignItems:'center',marginBottom:10,fontSize:13}}><span>{label}</span><div style={{height:18,background:'var(--surface-2)'}}><div style={{height:'100%',width:`${values[i]}%`,background:i%2?'var(--viz-2)':'var(--viz-1)'}}/></div><span>{values[i].toFixed(1)} %</span></div>)}</div><p>{""}{tr("Las inversiones se concentran en los desacuerdos: esta construcción muestra una posibilidad, no estima la frecuencia de errores de un benchmark real.")}{""}</p></Widget>;
}
