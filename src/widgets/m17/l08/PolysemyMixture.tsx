import { useState } from 'react';
import { Readout, Slider, Widget, num, pct } from '@/widgets/kit';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

const senses = [
  {name:'finanzas', vector:[-.9,.65], color:'var(--viz-1)', words:'crédito, cuenta, oficina'},
  {name:'asiento', vector:[.9,.65], color:'var(--viz-2)', words:'parque, sentarse, madera'},
  {name:'peces', vector:[0,-.9], color:'var(--viz-3)', words:'mar, cardumen, nadar'},
] as const;

export function mixture(counts: number[]) {
  const total=counts.reduce((a,b)=>a+b,0);
  return senses.reduce((v,s,i)=>[v[0]+counts[i]*s.vector[0]/total,v[1]+counts[i]*s.vector[1]/total],[0,0]);
}

export default function PolysemyMixture({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const names = ['finance', 'bench', 'fish'];
  const examples = ['credit, account, office', 'park, sit, wood', 'sea, school, swim'];
  const [finance,setFinance]=useState(3),[seat,setSeat]=useState(3),[fish,setFish]=useState(3);
  const counts=[finance,seat,fish], total=counts.reduce((a,b)=>a+b,0);
  const mean=mixture(counts);
  const x=(v:number)=>200+125*v,y=(v:number)=>160-115*v;
  const reset=()=>{setFinance(3);setSeat(3);setFish(3);};
  return <Widget locale={locale} layout="bottom" ariaLabel={english ? 'Average of three senses of Spanish banco in a geometric model' : 'Promedio de tres sentidos de banco en un modelo geométrico'} onReset={reset}
    hint={english ? 'Change the frequency of the senses and observe how their weighted average moves.' : 'Cambia la frecuencia de los sentidos y observa cómo se desplaza su promedio ponderado.'}
    controls={<><Slider label={english ? 'Finance contexts' : 'Contextos de finanzas'} min={1} max={12} step={1} value={finance} onChange={setFinance}/><Slider label={english ? 'Bench contexts' : 'Contextos de asiento'} min={1} max={12} step={1} value={seat} onChange={setSeat}/><Slider label={english ? 'Fish contexts' : 'Contextos de peces'} min={1} max={12} step={1} value={fish} onChange={setFish}/></>}
    readouts={<><Readout label={english ? 'Total contexts in the model' : 'Contextos totales del modelo'} value={String(total)}/><Readout label={english ? 'Mean coordinates' : 'Media de coordenadas'} value={`(${num(mean[0],3)}, ${num(mean[1],3)})`}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{english ? 'An explicit geometric experiment using the Spanish word “banco”: replace each financial context by (−0.9; 0.65), each bench context by (0.9; 0.65), and each fish-school context by (0; −0.9). The “banco” point is the weighted mean of these three prototypes. The example words are reminders of senses, not points obtained from a corpus.' : 'Experimento geométrico explícito: sustituimos cada contexto financiero por (−0,9; 0,65), cada contexto de asiento por (0,9; 0,65) y cada contexto de peces por (0; −0,9). El punto «banco» es la media ponderada de esos tres prototipos. Los ejemplos de palabras son recordatorios de sentidos, no puntos obtenidos de un corpus.'}</p>
    <svg viewBox="0 0 400 320" role="img" aria-label={english ? 'Three sense prototypes and their weighted average' : 'Tres prototipos de sentido y su promedio ponderado'} style={{display:'block',width:'100%',height:'auto',maxWidth:560}}>
      <line x1="35" x2="365" y1={y(0)} y2={y(0)} stroke="var(--line)"/><line x1={x(0)} x2={x(0)} y1="20" y2="300" stroke="var(--line)"/>
      {senses.map((s,i)=><g key={s.name}><line x1={x(mean[0])} y1={y(mean[1])} x2={x(s.vector[0])} y2={y(s.vector[1])} stroke={s.color} strokeWidth={1+3*counts[i]/total} opacity=".6"/><circle cx={x(s.vector[0])} cy={y(s.vector[1])} r="8" fill={s.color}/><text x={x(s.vector[0])} y={y(s.vector[1])-14} textAnchor="middle" fill="var(--ink)" fontSize="12">{english ? names[i] : s.name}</text></g>)}
      <circle cx={x(mean[0])} cy={y(mean[1])} r="8" fill="var(--surface)" stroke="var(--ink)" strokeWidth="3"/><text x={x(mean[0])+12} y={y(mean[1])+4} fill="var(--ink)" fontSize="12">banco</text>
    </svg>
    <div style={{display:'grid',gap:6,fontSize:'var(--text-sm)'}}>{senses.map((s,i)=><div key={s.name}><span aria-hidden="true" style={{color:s.color}}>● </span><strong>{english ? names[i] : s.name}:</strong> {pct(counts[i]/total,1)} {english ? 'of contexts' : 'de los contextos'}; {english ? examples[i] : s.words}.</div>)}</div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{english ? 'Each line joins the mean to a prototype, and its thickness represents the proportion. The averaging rule is a teaching model, not the training rule for SGNS, GloVe, or fastText: a real embedding can move differently. A single static representation does not change when a different context is presented; a contextual representation can.' : 'Cada línea une el promedio con un prototipo y su grosor representa la proporción. La regla de media es un modelo didáctico, no la regla de entrenamiento de SGNS, GloVe ni fastText: un embedding real puede moverse de otra forma. Una única representación estática no cambia al presentar un contexto distinto; una representación contextual sí puede cambiar.'}</p>
  </Widget>;
}
