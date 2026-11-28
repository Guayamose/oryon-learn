import type { Locale } from '@/lib/i18n';
import {useMemo,useState} from 'react';
import {Widget,Segmented,Readout,num,r2} from '@/widgets/kit';
import {random} from './random';
type Mode='limpio'|'normaliza'|'supervivientes'|'cierre';
export default function Sesgos({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [mode,setMode]=useState<Mode>('limpio');
 const returns=useMemo(()=>{const r=random(282501);return Array.from({length:250},()=>Array.from({length:80},()=>.01*r.n()))},[]);
 const totals=Array.from({length:80},(_,j)=>returns.reduce((s,row)=>s+row[j],0)),chosen=new Set([...Array(80).keys()].sort((a,b)=>totals[b]-totals[a]).slice(0,40)),fullMean=totals.map(v=>v/250),past=Array(80).fill(0),equity=[1];
 for(let t=0;t<250;t++){
  let pnl=0,count=0;
  if(t>0)for(let j=0;j<80;j++){
   if(mode==='supervivientes'&&!chosen.has(j))continue;
   const mu=mode==='normaliza'?fullMean[j]:past[j]/t;
   const s=mode==='cierre'?returns[t][j]:returns[t-1][j];
   pnl+=(s>=mu?1:-1)*returns[t][j];count++;
  }
  equity.push(equity[equity.length-1]*(1+(count?pnl/count:0)));
  for(let j=0;j<80;j++)past[j]+=returns[t][j];
 }
 const lo=Math.min(...equity),hi=Math.max(...equity),span=Math.max(hi-lo,.001);
 return <Widget locale={locale} layout="bottom" hint={en ? "Compare different kinds of data leakage in the same market without an edge. The rules omit trading costs." : "Compara el mismo mercado sin ventaja con diferentes filtraciones; las reglas no tienen costes."} onReset={()=>setMode('limpio')} controls={<Segmented label={en ? "Variant" : "Variante"} value={mode} onChange={setMode} options={[{value:'limpio',label:'Causal'},{value:'normaliza',label:(en ? "Future mean" : "Media futura")},{value:'supervivientes',label:(en ? "Future universe" : "Universo futuro")},{value:'cierre',label:(en ? "Unavailable close" : "Cierre imposible")}]}/>} readouts={<Readout label={en ? "Final / initial capital" : "Capital final / inicial"} value={num(equity.at(-1)!,3)}/>}>
 <p>{en ? "250 days and 80 assets with independent zero-mean Gaussian returns. The rule centers the prior return by the available mean and takes equal-size long or short positions. This example omits costs and bankruptcies." : "250 días y 80 activos con retornos gaussianos independientes de media cero. La regla usa el retorno previo centrado en la media disponible y toma posiciones largas o cortas iguales. No hay costes ni quiebras en este ejemplo."}</p>
 <svg viewBox="0 0 500 220" style={{width:'100%',maxWidth:600}} role="img" aria-label={`${en ? 'Final relative capital' : 'Capital final relativo'} ${num(equity.at(-1)!,3)}`}><line x1="45" x2="475" y1="180" y2="180" stroke="var(--line-strong)"/><polyline points={equity.map((v,i)=>`${r2(45+430*i/250)},${r2(180-145*(v-lo)/span)}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth="3"/><text x="40" y="40" textAnchor="end" fill="var(--ink-2)" fontSize="14">{num(hi,2)}</text><text x="40" y="184" textAnchor="end" fill="var(--ink-2)" fontSize="14">{num(lo,2)}</text><text x="260" y="210" textAnchor="middle" fill="var(--ink-2)" fontSize="15">{en ? "Days 0 to 250" : "Días 0 a 250"}</text></svg>
 <p>{mode==='limpio'?(en ? "The mean uses earlier data, and the previous day's return determines the position." : "La media se calcula con datos anteriores y el retorno del día previo determina la posición."):mode==='normaliza'?(en ? "Each asset mean uses the full sample, including future values. This leakage can affect each sample differently." : "La media de cada activo se calcula con toda la muestra, incluido el futuro. Esta fuga no tiene por qué inflar el resultado en cada muestra."):mode==='supervivientes'?(en ? "After observing the outcomes, keep the 40 assets with the highest cumulative return. The selection uses outcomes and simulates no actual delistings." : "Se conservan a posteriori los 40 activos con mayor retorno acumulado. Es una selección por resultado, no una simulación de bajas reales."):(en ? "The same day's return determines a position that would already have earned it. The close was unavailable before execution." : "Se usa el retorno del día para decidir una posición que ya habría cobrado ese mismo retorno: el cierre no era disponible antes de ejecutarlo.")}</p>
 </Widget>;
}
