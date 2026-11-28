import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import {useState} from 'react';
import {Widget,Slider,Readout,num} from '@/widgets/kit';

export default function Merge({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

 const [cut,setCut]=useState(2),[scale,setScale]=useState(1);
 const scores=[1,-1,2,0].map(x=>x*scale), values=[1,4,-2,3];
 function part(start:number,end:number){const m=Math.max(...scores.slice(start,end));let l=0,a=0;for(let i=start;i<end;i++){const e=Math.exp(scores[i]-m);l+=e;a+=e*values[i];}return {m,l,a};}
 const left=part(0,cut),right=part(cut,4),m=Math.max(left.m,right.m),wl=Math.exp(left.m-m),wr=Math.exp(right.m-m),l=left.l*wl+right.l*wr,a=left.a*wl+right.a*wr;
 return <Widget locale={locale} hint={tr("Mueve el corte y cambia la escala; cada trozo usa su máximo para evitar desbordamientos.", "Move the split and change the scale; each chunk uses its maximum to avoid overflow.")} onReset={()=>{setCut(2);setScale(1)}} controls={<><Slider label={tr("Corte después de", "Split after")} value={cut} min={1} max={3} step={1} onChange={setCut}/><Slider label={tr("Escala de puntuaciones", "Score scale")} value={scale} min={1} max={5} step={1} onChange={setScale}/></>} readouts={<><Readout label={tr("Salida combinada", "Combined output")} value={num(a/l,4)}/><Readout label={tr("Máximo global", "Global maximum")} value={num(m,2)}/></>}>
 <div style={{padding:'1rem',display:'grid',gap:'1rem'}}><div style={{display:'flex',gap:'.5rem',flexWrap:'wrap'}}>{scores.map((s,i)=><div key={i} style={{padding:'.6rem',border:'1px solid var(--border)',borderRadius:'.4rem',borderBottom:`4px solid var(--viz-${i<cut?1:2})`}}>s={s} · v={values[i]}</div>)}</div>
 <div>{tr("Trozo 1: máximo ", "Chunk 1: maximum ")}{num(left.m,2)}{tr(", suma ", ", sum ")}{num(left.l,4)}{tr(", numerador ", ", numerator ")}{num(left.a,4)}{tr(", factor ", ", factor ")}{num(wl,6)}</div>
 <div>{tr("Trozo 2: máximo ", "Chunk 2: maximum ")}{num(right.m,2)}{tr(", suma ", ", sum ")}{num(right.l,4)}{tr(", numerador ", ", numerator ")}{num(right.a,4)}{tr(", factor ", ", factor ")}{num(wr,6)}</div>
 <div>{tr("La suma reescalada es ", "The rescaled sum is ")}{num(l,4)} {tr(" y el numerador ", " and the numerator ")}{num(a,4)}{tr("; dividirlos reproduce la atención completa.", "; dividing them reproduces full attention.")}</div></div></Widget>
}

