import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, BarChart, rng, pct } from '@/widgets/kit';

/** Dos comités bajo un modelo normal explícito, no una reconstrucción de NeurIPS. */
export default function ReviewLottery({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [noise,setNoise]=useState(1); const [reviewers,setReviewers]=useState(3); const [rate,setRate]=useState(25);
  const result=useMemo(()=>{
    const r=rng(3120); const n=500; const q=Array.from({length:n},()=>r.normal());
    const scores=[0,1].map(()=>q.map(x=>{let s=0;for(let j=0;j<reviewers;j++)s+=r.normal();return x+noise*s/reviewers;}));
    const k=Math.round(n*rate/100);
    const sets=scores.map(values=>new Set(values.map((v,i)=>({v,i})).sort((a,b)=>b.v-a.v||a.i-b.i).slice(0,k).map(v=>v.i)));
    let disagreements=0;for(let i=0;i<n;i++)if(sets[0].has(i)!==sets[1].has(i))disagreements++;
    return disagreements/n;
  },[noise,reviewers,rate]);
  return <Widget locale={locale} layout="bottom" hint={tr("Ajusta el ruido, la cantidad de revisores y la fracción aceptada. La semilla fija permite reproducir el modelo.")} onReset={()=>{setNoise(1);setReviewers(3);setRate(25);}} controls={<><Slider label={tr("Desviación del ruido")} value={noise} min={0} max={3} step={0.1} onChange={setNoise}/><Slider label={tr("Revisores por paper")} value={reviewers} min={1} max={8} step={1} onChange={setReviewers}/><Slider label={tr("Aceptación (%)")} value={rate} min={5} max={50} step={5} onChange={setRate}/></>} readouts={<Readout label={tr("Desacuerdo simulado")} value={pct(result)}/>}>
    <BarChart y={{domain:[0,1],label:tr("Fracción de papers")}} data={[{label:tr("Modelo"),value:result},{label:'NeurIPS 2021',value:203/882}]} />
  </Widget>;
}
