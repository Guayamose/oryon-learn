import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo,useState } from 'react';
import { Widget,Slider,Readout,r2,rng } from '@/widgets/kit';
import {games,iqm,mean,names,scores} from './data';

/** Compara agregaciones de medias por juego ante un cambio extremo. */
export default function Robust({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [method,setMethod]=useState('1'),[shift,setShift]=useState(0);
 const vals=scores[Number(method)].map((row,i)=>mean(row)+(i===0?shift:0));
 const sorted=[...vals].sort((a,b)=>a-b);const median=(sorted[12]+sorted[13])/2;
 const intervals=useMemo(()=>{const gen=rng(325),out:number[][]=[[],[],[]];for(let b=0;b<200;b++){const v=scores[Number(method)].map((row,i)=>mean(Array.from({length:5},()=>row[gen.int(0,4)]))+(i===0?shift:0));const s=[...v].sort((a,b)=>a-b);out[0].push(mean(v));out[1].push((s[12]+s[13])/2);out[2].push(iqm(v))}return out.map(a=>{a.sort((x,y)=>x-y);return `${a[4].toFixed(3)} ${en ? "to" : "a"} ${a[194].toFixed(3)}`})},[method,shift,en]);
 const x=(v:number)=>r2(26+(v+5)*365/17);
 return <Widget locale={locale} layout="bottom" controls={<><label>{""}{tr("Método")}{" "}<select value={method} onChange={e=>setMethod(e.target.value)}>{names.map((n,i)=><option key={n} value={i}>{n}</option>)}</select></label><Slider label={`${en ? "Hypothetical change to " : "Cambio hipotético de "}${games[0]}`} min={-5} max={5} step={.1} value={shift} onChange={setShift}/></>} readouts={<><Readout label={tr("Media; IC")} value={`${mean(vals).toFixed(3)}; ${intervals[0]}`}/><Readout label={tr("Mediana; IC")} value={`${median.toFixed(3)}; ${intervals[1]}`}/><Readout label={tr("IQM de medias; IC")} value={`${iqm(vals).toFixed(3)}; ${intervals[2]}`}/></>} onReset={()=>{setMethod('1');setShift(0)}} hint={tr("Cada punto es la media de cinco ejecuciones; IC percentiles de 200 remuestras por juego. El ajuste es hipotético.")}>
 <svg viewBox="0 0 420 135" role="img" aria-label={tr("Medias normalizadas de 26 juegos")} style={{width:'100%',maxWidth:600}}><line x1="26" x2="391" y1="95" y2="95" stroke="currentColor"/>{vals.map((v,i)=><circle key={i} cx={x(v)} cy={r2(85-(i%5)*12)} r="4" fill={i===0?'var(--viz-2)':'var(--viz-1)'}/>)}<text x="26" y="120" fill="currentColor" fontSize="12">−5</text><text x="375" y="120" fill="currentColor" fontSize="12">12</text><text x="210" y="14" textAnchor="middle" fill="currentColor" fontSize="12">{""}{tr("Puntuación normalizada por juego")}{""}</text></svg><p>{""}{tr("El punto naranja es")}{" "}{games[0]}{""}{tr(". La IQM de estas 26 medias por juego no es la IQM sobre las 130 ejecuciones individuales usada en el laboratorio.")}{""}</p></Widget>;
}
