import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo,useState } from 'react';
import {Widget,Slider,Readout,rng,useWidth,r2} from '@/widgets/kit';
import {names,scores} from './data';

/** Perfiles por ejecución con bandas bootstrap estratificadas por juego. */
export default function Profiles({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [runs,setRuns]=useState(5),[other,setOther]=useState('0');const [ref,w]=useWidth<HTMLDivElement>(600,280);
 const curves=useMemo(()=>{
  const gen=rng(301),thresholds=Array.from({length:41},(_,i)=>i*.1);
  return [1,Number(other)].map(method=>{
   const rows=scores[method].map(row=>row.slice(0,runs));
   const profile=(rows:number[][])=>thresholds.map(t=>rows.reduce((s,row)=>s+row.filter(v=>v>t).length,0)/(rows.length*runs));
   const point=profile(rows),samples=Array.from({length:200},()=>profile(rows.map(row=>Array.from({length:runs},()=>row[gen.int(0,runs-1)]))));
   const lo=thresholds.map((_,j)=>samples.map(r=>r[j]).sort((a,b)=>a-b)[4]);
   const hi=thresholds.map((_,j)=>samples.map(r=>r[j]).sort((a,b)=>a-b)[194]);
   return {point,lo,hi};
  });
 },[runs,other]);
 const x=(i:number)=>r2(38+i*(w-55)/40),y=(v:number)=>r2(205-v*180);
 return <Widget locale={locale} layout="bottom" controls={<><Slider label={tr("Ejecuciones por juego")} min={2} max={5} step={1} value={runs} onChange={setRuns}/><label>{""}{tr("Comparar Simulus con")}{" "}<select value={other} onChange={e=>setOther(e.target.value)}>{[0,2,3].map(i=><option key={i} value={i}>{names[i]}</option>)}</select></label></>} readouts={<Readout label={tr("Remuestras estratificadas")} value={tr("200 por método")}/>} onReset={()=>{setRuns(5);setOther('0')}} hint={tr("Las bandas son intervalos percentiles puntuales, no bandas simultáneas; los juegos permanecen fijos.")}>
 <div ref={ref}><svg width={w} height="240" role="img" aria-label={tr("Perfiles de rendimiento y bandas bootstrap")}><line x1="38" x2={w-17} y1="205" y2="205" stroke="currentColor"/><line x1="38" x2="38" y1="25" y2="205" stroke="currentColor"/>{[0,.5,1].map(v=><g key={v}><line x1="38" x2={w-17} y1={y(v)} y2={y(v)} stroke="var(--viz-grid)"/><text x="32" y={y(v)+4} textAnchor="end" fontSize="12" fill="currentColor">{v}</text></g>)}{curves.map((c,j)=><g key={j}><polygon points={[...c.hi.map((v,i)=>`${x(i)},${y(v)}`),...c.lo.map((v,i)=>`${x(i)},${y(v)}`).reverse()].join(' ')} fill={j?'var(--viz-2)':'var(--viz-1)'} opacity=".12"/><polyline points={c.point.map((v,i)=>`${x(i)},${y(v)}`).join(' ')} fill="none" stroke={j?'var(--viz-2)':'var(--viz-1)'} strokeWidth="2"/></g>)}<text x="38" y="225" fontSize="12" fill="currentColor">0</text><text x={w-20} y="225" fontSize="12" textAnchor="end" fill="currentColor">4</text></svg></div><p>{""}{tr("Azul: Simulus. Naranja:")}{" "}{names[Number(other)]}{""}{tr(". Eje horizontal: umbral normalizado; vertical: fracción de ejecuciones que lo supera.")}{""}</p></Widget>;
}
