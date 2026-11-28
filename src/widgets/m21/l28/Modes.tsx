import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
import data from './modes.json';
export default function Modes({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [i,setI]=useState(0),[family,setFamily]=useState(0), row=(family===0?data.results:data.skew_results)[i], W=500,H=230,x=(v:number)=>r2(35+(v+5)*43),y=(v:number)=>r2(190-v*210);
 const line=(ys:number[])=>ys.map((v,j)=>`${x(data.x[j])},${y(v)}`).join(' ');
 return <Widget locale={locale} hint={tr("Cambia la mezcla entre KL directa e inversa. La búsqueda usa una cuadrícula finita de medias y desviaciones.")} onReset={()=>{setI(0);setFamily(0)}} controls={<><Slider label={tr("Peso de KL inversa")} min={0} max={10} step={1} value={i} onChange={setI}/><Slider label={tr("Familia: 0 ordinaria, 1 sesgada")} min={0} max={1} step={1} value={family} onChange={setFamily}/></>} readouts={<><Readout label={tr("Familia")} value={family===0?tr("ordinaria"):tr("sesgada")}/><Readout label={tr("Objetivo elegido")} value={num(row.objective,3)}/><Readout label={tr("Peso inverso")} value={num(i/10,1)} emphasis/><Readout label={tr("Media del alumno")} value={num(row.mu,2)}/><Readout label={tr("Desviación")} value={num(row.sigma,2)}/><Readout label={tr("KL directa")} value={num(row.forward,3)}/><Readout label={tr("KL inversa")} value={num(row.reverse,3)}/></>}>
 <div style={{padding:'1rem'}}><p>{""}{tr("Azul: maestro bimodal. Naranja: alumno normal unimodal optimizado.")}{""}</p><svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={tr("Densidades del maestro bimodal y el alumno normal")} style={{width:'100%',maxWidth:620}}><line x1="35" y1="190" x2="465" y2="190" stroke="var(--ink-2)"/><polyline points={line(data.p)} fill="none" stroke="var(--viz-1)" strokeWidth="3"/><polyline points={line(row.q)} fill="none" stroke="var(--viz-2)" strokeWidth="3"/>{[-4,-2,0,2,4].map(v=><text key={v} x={x(v)} y="212" textAnchor="middle" fill="var(--ink-2)" fontSize="12">{v}</text>)}</svg><p style={{color:'var(--ink-2)'}}>{""}{tr("En la familia ordinaria se mezclan dos KL; en la sesgada se mezclan dos KL con denominador suavizado y α = 0.1. Las KL mostradas en los controles son las ordinarias. La cuadrícula muestra una solución si hay simetría; las distribuciones se normalizan en el intervalo.")}{""}</p></div></Widget>
}

