import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Legend, num } from '@/widgets/kit';
import { upperBounds } from './lib';
export default function TestBounds({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const [n,setN]=useState(300),[k,setK]=useState(0),[delta,setDelta]=useState(.05);
  const bounds=useMemo(()=>upperBounds(k,n,delta),[k,n,delta]);
  const values=[bounds.hoeffding,bounds.bernstein,bounds.exact], names=['Hoeffding',tr("Bernstein empírico", "Empirical Bernstein"),tr("Binomial exacta", "Exact binomial")];
  return <Widget locale={locale} onReset={()=>{setN(300);setK(0);setDelta(.05);}} hint={tr("Las tres cotas son unilaterales. Se recortan a 1; test y modelo deben ser independientes.", "All three bounds are one-sided. They are capped at 1; test data and model must be independent.")}
    controls={<><Slider label={tr("Ejemplos de test", "Test examples")} min={50} max={1000} step={50} value={n} onChange={v=>{setN(v);setK(Math.min(k,v));}}/><Slider label={tr("Errores observados", "Observed errors")} min={0} max={n} step={1} value={k} onChange={setK}/><Slider label={tr("Probabilidad de fallo δ", "Failure probability δ")} min={.01} max={.2} step={.01} value={delta} onChange={setDelta} format={v=>num(v,2)}/></>}
    readouts={<><Readout label={tr("Error observado", "Observed error")} value={num(k/n,4)}/><Readout label="Hoeffding" value={num(values[0],4)}/><Readout label={tr("Bernstein empírico", "Empirical Bernstein")} value={num(values[1],4)}/><Readout label={tr("Binomial exacta", "Exact binomial")} value={num(values[2],4)} emphasis/></>}>
    <div style={{display:'grid',gap:12,maxWidth:600}}>{values.map((v,i)=><div key={names[i]}><div>{names[i]}: {num(v,4)}</div><div style={{height:18,background:'var(--viz-grid)',borderRadius:4}}><div style={{height:'100%',width:`${100*v}%`,background:`var(--viz-${i+1})`,borderRadius:4}}/></div></div>)}</div><Legend items={names.map((label,i)=>({label,color:`var(--viz-${i+1})`,kind:'area' as const}))}/>
  </Widget>;
}
