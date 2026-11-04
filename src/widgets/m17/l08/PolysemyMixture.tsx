import { useState } from 'react';
import { Readout, Slider, Widget, num, pct } from '@/widgets/kit';

const senses = [
  {name:'finanzas', vector:[-.9,.65], color:'var(--viz-1)', words:'crédito, cuenta, oficina'},
  {name:'asiento', vector:[.9,.65], color:'var(--viz-2)', words:'parque, sentarse, madera'},
  {name:'peces', vector:[0,-.9], color:'var(--viz-3)', words:'mar, cardumen, nadar'},
] as const;

export function mixture(counts: number[]) {
  const total=counts.reduce((a,b)=>a+b,0);
  return senses.reduce((v,s,i)=>[v[0]+counts[i]*s.vector[0]/total,v[1]+counts[i]*s.vector[1]/total],[0,0]);
}

export default function PolysemyMixture() {
  const [finance,setFinance]=useState(3),[seat,setSeat]=useState(3),[fish,setFish]=useState(3);
  const counts=[finance,seat,fish], total=counts.reduce((a,b)=>a+b,0);
  const mean=mixture(counts);
  const x=(v:number)=>200+125*v,y=(v:number)=>160-115*v;
  const reset=()=>{setFinance(3);setSeat(3);setFish(3);};
  return <Widget layout="bottom" ariaLabel="Promedio de tres sentidos de banco en un modelo geométrico" onReset={reset}
    hint="Cambia la frecuencia de los sentidos y observa cómo se desplaza su promedio ponderado."
    controls={<><Slider label="Contextos de finanzas" min={1} max={12} step={1} value={finance} onChange={setFinance}/><Slider label="Contextos de asiento" min={1} max={12} step={1} value={seat} onChange={setSeat}/><Slider label="Contextos de peces" min={1} max={12} step={1} value={fish} onChange={setFish}/></>}
    readouts={<><Readout label="Contextos totales del modelo" value={String(total)}/><Readout label="Media de coordenadas" value={`(${num(mean[0],3)}, ${num(mean[1],3)})`}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Experimento geométrico explícito: sustituimos cada contexto financiero por (−0,9; 0,65), cada contexto de asiento por (0,9; 0,65) y cada contexto de peces por (0; −0,9). El punto «banco» es la media ponderada de esos tres prototipos. Los ejemplos de palabras son recordatorios de sentidos, no puntos obtenidos de un corpus.</p>
    <svg viewBox="0 0 400 320" role="img" aria-label="Tres prototipos de sentido y su promedio ponderado" style={{display:'block',width:'100%',height:'auto',maxWidth:560}}>
      <line x1="35" x2="365" y1={y(0)} y2={y(0)} stroke="var(--line)"/><line x1={x(0)} x2={x(0)} y1="20" y2="300" stroke="var(--line)"/>
      {senses.map((s,i)=><g key={s.name}><line x1={x(mean[0])} y1={y(mean[1])} x2={x(s.vector[0])} y2={y(s.vector[1])} stroke={s.color} strokeWidth={1+3*counts[i]/total} opacity=".6"/><circle cx={x(s.vector[0])} cy={y(s.vector[1])} r="8" fill={s.color}/><text x={x(s.vector[0])} y={y(s.vector[1])-14} textAnchor="middle" fill="var(--ink)" fontSize="12">{s.name}</text></g>)}
      <circle cx={x(mean[0])} cy={y(mean[1])} r="8" fill="var(--surface)" stroke="var(--ink)" strokeWidth="3"/><text x={x(mean[0])+12} y={y(mean[1])+4} fill="var(--ink)" fontSize="12">banco</text>
    </svg>
    <div style={{display:'grid',gap:6,fontSize:'var(--text-sm)'}}>{senses.map((s,i)=><div key={s.name}><span aria-hidden="true" style={{color:s.color}}>● </span><strong>{s.name}:</strong> {pct(counts[i]/total,1)} de los contextos; {s.words}.</div>)}</div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Cada línea une el promedio con un prototipo y su grosor representa la proporción. La regla de media es un modelo didáctico, no la regla de entrenamiento de SGNS, GloVe ni fastText: un embedding real puede moverse de otra forma. Una única representación estática no cambia al presentar un contexto distinto; una representación contextual sí puede cambiar.</p>
  </Widget>;
}
