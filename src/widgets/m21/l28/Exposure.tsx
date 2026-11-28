import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
export default function Exposure({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [steps,setSteps]=useState(20),[err,setErr]=useState(8);
 const e=err/100, path=(bad:number)=>{let b=0;const out=[b];for(let n=0;n<steps;n++){b=(1-b)*e+b*bad;out.push(b)}return out;};
 const off=path(.95),on=path(.3),x=(i:number)=>r2(35+i*430/steps),y=(v:number)=>r2(185-v*155),line=(ys:number[])=>ys.map((v,i)=>`${x(i)},${y(v)}`).join(' ');
 return <Widget locale={locale} hint={tr("Compara errores esperados al variar longitud y error en el estado correcto.")} onReset={()=>{setSteps(20);setErr(8)}} controls={<><Slider label={tr("Longitud")} min={5} max={40} step={1} value={steps} onChange={setSteps}/><Slider label={tr("Error en estado correcto (%)")} min={1} max={20} step={1} value={err} onChange={setErr}/></>} readouts={<><Readout label={tr("Error final off-policy")} value={`${num(off[steps]*100,1)} %`}/><Readout label={tr("Error final on-policy")} value={`${num(on[steps]*100,1)} %`} emphasis/></>}>
 <div style={{padding:'1rem'}}><p>{""}{tr("Azul: off-policy; naranja: on-policy hipotética. El maestro siempre devuelve al estado correcto.")}{""}</p><svg viewBox="0 0 500 220" role="img" aria-label={tr("Probabilidad de estar en estado incorrecto por paso")} style={{width:'100%',maxWidth:620}}><line x1="35" y1="185" x2="465" y2="185" stroke="var(--ink-2)"/><line x1="35" y1="30" x2="35" y2="185" stroke="var(--ink-2)"/><polyline points={line(off)} fill="none" stroke="var(--viz-1)" strokeWidth="3"/><polyline points={line(on)} fill="none" stroke="var(--viz-2)" strokeWidth="3"/><text x="7" y="35" fill="var(--ink-2)" fontSize="11">1</text><text x="10" y="189" fill="var(--ink-2)" fontSize="11">0</text><text x="465" y="205" textAnchor="end" fill="var(--ink-2)" fontSize="11">{""}{tr("paso")}{" "}{steps}</text></svg><p style={{color:'var(--ink-2)'}}>{""}{tr("En estado incorrecto el alumno permanece mal con probabilidad 0.95 o 0.30, respectivamente. Son parámetros supuestos, no resultados de entrenamiento; on-policy no garantiza esta mejora.")}{""}</p></div></Widget>
}
