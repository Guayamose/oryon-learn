import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Segmented,Slider,Readout,num} from '@/widgets/kit';
import data from './coverage-recorded.json';

export default function CoverageTracker({ locale = 'es' }: { locale?: Locale }) {
 const en = locale === 'en';
 const [mode,setMode]=useState('additive'),[step,setStep]=useState(1);
 const item=mode==='additive'?data.additive:data.coverage,rows=item.attention,used=Math.min(step,rows.length),tokens=item.source.split(' ');
 const totals=tokens.map((_,j)=>rows.slice(0,used).reduce((sum,row)=>sum+(row[j]??0),0));
 return <Widget locale={locale} layout="bottom" hint={en ? "Mass per step sums to one. Values below or above one are clues rather than labels of omission or repetition." : "La masa por paso suma uno; valores menores o mayores que uno son pistas, no etiquetas de omisión o repetición."} onReset={()=>{setMode('additive');setStep(1)}}
  controls={<><Segmented label={en ? "Model" : "Modelo"} value={mode} onChange={v=>{setMode(v);setStep(1)}} options={[{value:'additive',label:(en ? "Without coverage" : 'Sin cobertura')},{value:'coverage',label:(en ? "With coverage" : 'Con cobertura')}]}/><Slider label={en ? "Accumulated steps" : "Pasos acumulados"} min={1} max={Math.max(1,rows.length)} step={1} value={used} onChange={setStep}/></>}
  readouts={<><Readout label={en ? "Total mass" : "Masa total"} value={num(totals.reduce((a,b)=>a+b,0),3)}/><Readout label={en ? "Steps" : "Pasos"} value={`${used} / ${rows.length}`}/></>}>
  <div style={{padding:'1rem'}}><p>{en ? 'Source: ' : 'Fuente: '}<span lang="es">{item.source}</span><br/>{en ? 'Reference: ' : 'Referencia: '}<span lang="en">{item.reference}</span><br/>{en ? 'Hypothesis: ' : 'Hipótesis: '}<span lang="en">{item.hypothesis || (en ? "(empty)" : '(vacía)')}</span></p>{tokens.map((word,j)=><div key={j} style={{display:'grid',gridTemplateColumns:'minmax(5rem,1fr) 3fr 5rem',gap:'.5rem',alignItems:'center',marginBottom:'.5rem'}}><span lang="es">{word}</span><div style={{height:12,background:'var(--surface-3)'}}><div style={{width:`${Math.min(100,totals[j]/2*100)}%`,height:'100%',background:totals[j]>1?'var(--viz-2)':'var(--viz-1)'}}/></div><span>{num(totals[j],2)}{used===rows.length?(totals[j]>1?' ↑':' ↓'):''}</span></div>)}<p>{en ? 'Each bar is scaled to 2. Larger coverage is clipped visually, while the calculation retains its value. Final arrows indicate values above or below 1.' : 'La escala de cada barra llega a 2; una cobertura mayor se recorta visualmente, no en el cálculo. Las flechas finales indican mayor o menor que 1.'}</p></div>
 </Widget>;
}
