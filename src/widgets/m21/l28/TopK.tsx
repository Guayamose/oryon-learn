import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
import data from './logits.json';
export default function TopK({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [i,setI]=useState(0),[j,setJ]=useState(2),row=data.rows[i],v=row.values[j],gb=6*v.k+4;
 const x=(n:number)=>r2(42+n*72),y=(v:number)=>r2(180-v*145);
 return <Widget locale={locale} hint={tr("Elige uno de los tres prefijos y k. Se guarda un normalizador FP32 además de pares valor FP16 e índice de 32 bits.")} onReset={()=>{setI(0);setJ(2)}} controls={<><Slider label={tr("Prefijo (índice)")} min={0} max={2} step={1} value={i} onChange={setI}/><Slider label={tr("k (índice)")} min={0} max={5} step={1} value={j} onChange={setJ}/></>} readouts={<><Readout label="k" value={String(v.k)} emphasis/><Readout label={tr("Masa conservada")} value={`${num(v.mass*100,1)} %`}/><Readout label={tr("KL completa")} value={num(row.full_kl,4)}/><Readout label={tr("KL agregada")} value={num(v.coarse_kl,4)}/><Readout label={tr("Brecha de KL")} value={num(v.kl_gap,4)}/><Readout label={tr("Mil millones de tokens")} value={`${num(gb,0)} GB`}/></>}>
 <div style={{padding:'1rem'}}><p>{""}{tr("Prefijo real: “")}{""}{row.prompt}{""}{tr("”. Masa de probabilidad conservada por k.")}{""}</p><svg viewBox="0 0 430 215" role="img" aria-label={tr("Masa del maestro frente al número de logits guardados")} style={{width:'100%',maxWidth:580}}><line x1="42" y1="180" x2="402" y2="180" stroke="var(--ink-2)"/><line x1="42" y1="35" x2="42" y2="180" stroke="var(--ink-2)"/><polyline points={row.values.map((v,n)=>`${x(n)},${y(v.mass)}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth="3"/>{row.values.map((v,n)=><g key={v.k}><circle cx={x(n)} cy={y(v.mass)} r={j===n?5:3} fill="var(--viz-1)"/><text x={x(n)} y="201" fill="var(--ink-2)" textAnchor="middle" fontSize="11">{v.k}</text></g>)}<text x="10" y="40" fill="var(--ink-2)" fontSize="11">1</text><text x="10" y="184" fill="var(--ink-2)" fontSize="11">0</text></svg><p style={{color:'var(--ink-2)'}}>{""}{tr("k se muestra en posiciones discretas. Son tres prefijos BF16 en RTX 3060: no predicen la distribución de otros datos. GB decimales, sin metadatos salvo el normalizador.")}{""}</p></div></Widget>
}
