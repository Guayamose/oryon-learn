import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Slider, Toggle, BarChart } from '@/widgets/kit';

/** Efectos aditivos con un grafo conectado y cero media por revisor. */
export default function ReviewerCalibration({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [severity,setSeverity]=useState(0.8);const [adjust,setAdjust]=useState(false);
  const qualities=[0,0.15,0.3,0.45], biases=[-severity,0,severity];
  const pairs=[[0,1],[0,2],[1,2],[0,2]];
  const rows=pairs.flatMap((reviewers,p)=>reviewers.map(r=>({p,r,y:qualities[p]+biases[r]})));
  let a=[0,0,0,0],b=[0,0,0];
  for(let iter=0;iter<100;iter++){
    a=a.map((_,p)=>{const rs=rows.filter(x=>x.p===p);return rs.reduce((s,x)=>s+x.y-b[x.r],0)/rs.length;});
    b=b.map((_,r)=>{const rs=rows.filter(x=>x.r===r);return rs.reduce((s,x)=>s+x.y-a[x.p],0)/rs.length;});
    const mean=b.reduce((s,x)=>s+x,0)/3;b=b.map(x=>x-mean);a=a.map(x=>x+mean);
  }
  const raw=qualities.map((_,p)=>{const rs=rows.filter(x=>x.p===p);return rs.reduce((s,x)=>s+x.y,0)/rs.length;});
  return <Widget locale={locale} layout="bottom" hint={tr("Aumenta la severidad y activa la corrección. El ejemplo no tiene ruido residual; el grafo es conectado.")} onReset={()=>{setSeverity(0.8);setAdjust(false);}} controls={<><Slider label={tr("Severidad")} value={severity} min={0} max={1.5} step={0.1} onChange={setSeverity}/><Toggle label={tr("Corregir efectos")} checked={adjust} onChange={setAdjust}/></>}>
    <BarChart data={(adjust?a:raw).map((value,i)=>({label:`Paper ${i+1}`,value}))} />
  </Widget>;
}
