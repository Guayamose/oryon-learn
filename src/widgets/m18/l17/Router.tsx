import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Readout, BarChart } from '@/widgets/kit';

const words=['La','red','elige','expertos','para','cada','token',',','sin','usar','todos','.'];
const E=8;
const scores=words.map((_,t)=>Array.from({length:E},(_,e)=>Math.sin((t+1)*(e+3)*.73)+.1*e));

/** Router determinista con top-k y capacidad por experto. */
export default function Router({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const wordsEn = ['The','model','selects','experts','for','each','token',',','without','using','all','.'];

  const [k,setK]=useState(2),[factor,setFactor]=useState(1);
  const capacity=Math.ceil(factor*words.length*k/E);
  const load=Array(E).fill(0) as number[];
  const dropped=Array(E).fill(0) as number[];
  let lost=0;
  const choices=scores.map(row=>row.map((value,e)=>({value,e})).sort((a,b)=>b.value-a.value||a.e-b.e).slice(0,k));
  const assignment=choices.map(row=>{
    let accepted=0;
    const parts=row.map(({e})=>{if(load[e]<capacity){load[e]++;accepted++;return `E${e}`;}dropped[e]++;return `E${e} ${tr("descartado", "dropped")}`;});
    if(!accepted) lost++;
    return parts.join(', ');
  });
  return <Widget locale={locale} hint={tr("El orden de despacho es el orden de los tokens. La capacidad limita asignaciones por experto; un token puede conservar una ruta y perder otra.", "Dispatch order is token order. Capacity limits assignments per expert; a token can retain one route and lose another.")} onReset={()=>{setK(2);setFactor(1);}}
    controls={<><Slider label={tr("Expertos elegidos por token", "Experts selected per token")} min={1} max={4} step={1} value={k} onChange={setK} /><Slider label={tr("Factor de capacidad", "Capacity factor")} min={0.5} max={2} step={0.25} value={factor} onChange={setFactor} /></>}
    readouts={<><Readout label={tr("Capacidad por experto", "Capacity per expert")} value={String(capacity)} /><Readout label={tr("Asignaciones descartadas", "Dropped assignments")} value={String(dropped.reduce((a,b)=>a+b,0))} /><Readout label={tr("Tokens sin ruta", "Tokens without a route")} value={String(lost)} emphasis /></>}>
    <BarChart data={load.map((value,i)=>({label:`E${i}`,value}))} y={{label:tr("Asignaciones aceptadas", "Accepted assignments")}} height={220} />
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(145px,1fr))',gap:6}}>{words.map((word,i)=><div key={i} style={{padding:6,border:'1px solid var(--line)',borderRadius:5}}><strong>{en ? wordsEn[i] : word}</strong><br />{assignment[i]}</div>)}</div>
  </Widget>;
}
