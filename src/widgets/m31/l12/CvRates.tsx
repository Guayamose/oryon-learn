import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Segmented, Readout } from '@/widgets/kit';

/** Tasas medidas en 100 experimentos sintéticos por condición, no tasas universales. */
const RATES:Record<string,number[]>={
 '120-5-null':[.08,.02,.01,0], '120-5-alt':[.10,.01,0,0],
 '120-10-null':[.07,.02,.01,0], '120-10-alt':[.05,.01,0,0],
 '300-5-null':[.09,.02,.03,.02], '300-5-alt':[.07,.04,.01,.05],
 '300-10-null':[.02,.02,.03,.02], '300-10-alt':[.13,.04,.01,.05],
};
export default function CvRates({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [n,setN]=useState('120'),[k,setK]=useState('5'),[mode,setMode]=useState('null');
 const values=RATES[`${n}-${k}-${mode}`];
 return <Widget locale={locale} layout="bottom" controls={<><Segmented label={tr("Tamaño de datos")} value={n} onChange={setN} options={[{value:'120',label:'120'},{value:'300',label:'300'}]}/><Segmented label={tr("Pliegues para el t ingenuo")} value={k} onChange={setK} options={[{value:'5',label:'5'},{value:'10',label:'10'}]}/><Segmented label={tr("Experimento")} value={mode} onChange={setMode} options={[{value:'null',label:tr("Mismo algoritmo")},{value:'alt',label:tr("Profundidad distinta")}]}/></>} readouts={<Readout label={tr("Repeticiones por condición")} value="100"/>} onReset={()=>{setN('120');setK('5');setMode('null')}} hint={tr("Resultados de la simulación reproducible del laboratorio: la tasa bajo la nula es un error de tipo I estimado, con incertidumbre Monte Carlo.")}>
 <div role="img" aria-label={tr("Tasas de rechazo para cuatro contrastes")} style={{padding:'0.5rem 0.25rem'}}>
 {[tr("t ingenuo"),'t 5×2','F 5×2',tr("t corregido")].map((label,i)=><div key={label} style={{display:'grid',gridTemplateColumns:'5.5rem minmax(0,1fr) 3.2rem',gap:8,alignItems:'center',marginBottom:10,fontSize:13}}><span>{label}</span><div style={{position:'relative',height:20,background:'var(--surface-2)'}}><div style={{height:'100%',width:`${values[i]/.15*100}%`,background:'var(--viz-1)'}}/><div style={{position:'absolute',left:`${.05/.15*100}%`,top:0,bottom:0,borderLeft:'2px dashed var(--ink-2)'}}/></div><span>{values[i].toFixed(2)}</span></div>)}
 </div><p>{""}{tr("La línea discontinua marca 0.05. La escala termina en 0.15. Estas tasas no muestran inflación monótona con k y tienen incertidumbre Monte Carlo: cada una usa 100 repeticiones.")}{""}</p></Widget>;
}
