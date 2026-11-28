import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Slider, Readout } from '@/widgets/kit';
import { games,mean,names,scores } from './data';

/** Rangos medios por juego y umbral Nemenyi bajo aproximación normal. */
export default function RankDiagram({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [n,setN]=useState(20),[edits,setEdits]=useState<Record<string,number>>({}),[method,setMethod]=useState('0'),[game,setGame]=useState('0');
 const selected=Math.min(Number(game),n-1);
 const key=`${method}:${selected}`,offset=edits[key]??0;
 const means=scores.map((s,j)=>s.slice(0,n).map((row,i)=>mean(row)+(edits[`${j}:${i}`]??0)));
 const ranks=names.map((_,j)=>mean(Array.from({length:n},(_,i)=>{
   const x=means[j][i];let smaller=0,ties=0;
   for(let k=0;k<names.length;k++){if(means[k][i]>x)smaller++;if(means[k][i]===x)ties++}
   return 1+smaller+(ties-1)/2;
 })));
 const cd=2.569*Math.sqrt(4*5/(6*n));
 const sorted=names.map((name,i)=>({name,rank:ranks[i]})).sort((a,b)=>a.rank-b.rank);
 const groups:string[]=[];
 for(let i=0;i<sorted.length;i++){
   let j=i;while(j+1<sorted.length&&sorted[j+1].rank-sorted[i].rank<=cd)j++;
   if(j>i&&(i===0||sorted[j].rank-sorted[i-1].rank>cd))groups.push(sorted.slice(i,j+1).map(v=>v.name).join(', '));
 }
 return <Widget locale={locale} layout="bottom" controls={<><Slider label={tr("Juegos usados en orden alfabético")} min={6} max={26} step={1} value={n} onChange={setN}/><label>{""}{tr("Método ajustado")}{" "}<select value={method} onChange={e=>setMethod(e.target.value)}>{names.map((x,i)=><option key={x} value={i}>{x}</option>)}</select></label><label>{""}{tr("Juego ajustado")}{" "}<select value={String(selected)} onChange={e=>setGame(e.target.value)}>{games.slice(0,n).map((x,i)=><option key={x} value={i}>{x}</option>)}</select></label><Slider label={`${en ? "Change in normalized mean of " : "Cambio en media normalizada de "}${games[selected]}`} min={-2} max={2} step={.1} value={offset} onChange={v=>setEdits({...edits,[key]:v})}/></>} readouts={<Readout label={tr("Diferencia crítica Nemenyi aproximada")} value={cd.toFixed(3)}/>} onReset={()=>{setN(20);setEdits({});setMethod('0');setGame('0')}} hint={tr("Puedes cambiar varias celdas de la matriz; cada ajuste es hipotético. Los datos de partida proceden de cinco ejecuciones públicas por juego.")}>
 <div aria-label={tr("Rangos medios, de uno mejor a cuatro peor")} role="img" style={{padding:'0.5rem'}}>{names.map((name,j)=><div key={name} style={{display:'grid',gridTemplateColumns:'5.5rem minmax(0,1fr) 2.8rem',gap:8,alignItems:'center',marginBottom:12,fontSize:13}}><span>{name}</span><div style={{height:18,position:'relative',borderBottom:'1px solid var(--line-strong)'}}><span style={{position:'absolute',left:`${(ranks[j]-1)/3*100}%`,top:3,width:12,height:12,borderRadius:'50%',background:'var(--viz-1)',transform:'translateX(-50%)'}}/></div><span>{ranks[j].toFixed(2)}</span></div>)}</div><p>{""}{tr("El eje va de 1 (mejor) a 4 (peor). Grupos máximos sin diferencias de rango superiores a CD:")}{" "}{groups.length?groups.join(' · '):tr("ninguno")}{""}{tr(". Un no rechazo no demuestra equivalencia; un método puede pertenecer a más de un grupo.")}{""}</p></Widget>;
}
