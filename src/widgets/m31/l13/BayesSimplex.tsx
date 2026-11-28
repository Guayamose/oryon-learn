import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,rng,r2} from '@/widgets/kit';
import {mean,names,scores} from './data';

/** Muestras de la posterior Dirichlet del test bayesiano de rangos con signo. */
export default function BayesSimplex({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [rope,setRope]=useState(.1),[other,setOther]=useState('0');
 const rows=useMemo(()=>{
  const d=[0,...scores[1].map((row,i)=>mean(row)-mean(scores[Number(other)][i]))];
  const gen=rng(812),H=(x:number,t:number)=>x>t?1:x===t?.5:0;
  return Array.from({length:200},()=>{
   const weights=d.map((_,i)=>i===0?gen.normal()**2/2:-Math.log(Math.max(gen.uniform(),1e-15)));
   const total=weights.reduce((a,b)=>a+b,0);const w=weights.map(v=>v/total);let left=0,right=0;
   for(let i=0;i<d.length;i++)for(let j=0;j<d.length;j++){const prod=w[i]*w[j],sum=d[i]+d[j];left+=prod*H(-sum,2*rope);right+=prod*H(sum,2*rope)}
   return [left,Math.max(0,1-left-right),right];
  });
 },[rope,other]);
 const avg=(i:number)=>mean(rows.map(v=>v[i]));
 const modal=(i:number)=>rows.filter(v=>v.indexOf(Math.max(...v))===i).length/rows.length;
 const point=(v:number[])=>[r2(35+330*v[2]+165*v[1]),r2(235-200*v[1])];
 return <Widget locale={locale} layout="bottom" controls={<><Slider label={tr("ROPE normalizada")} min={0} max={1} step={.05} value={rope} onChange={setRope}/><label>{""}{tr("Comparar Simulus con")}{" "}<select value={other} onChange={e=>setOther(e.target.value)}>{[0,2,3].map(i=><option key={i} value={i}>{names[i]}</option>)}</select></label></>} readouts={<><Readout label={tr("Masa media: Simulus peor")} value={avg(0).toFixed(3)}/><Readout label={tr("Masa media: ROPE")} value={avg(1).toFixed(3)}/><Readout label={tr("Masa media: Simulus mejor")} value={avg(2).toFixed(3)}/><Readout label={tr("Posterior: región mejor es la mayor")} value={modal(2).toFixed(3)}/></>} onReset={()=>{setRope(.1);setOther('0')}} hint={tr("200 muestras Dirichlet con pseudocuenta 0.5 en diferencia cero; cada punto es una tripleta de masas, no un dataset observado.")}>
 <svg viewBox="0 0 400 270" role="img" aria-label={tr("Simplex de probabilidades posteriores")} style={{width:'100%',maxWidth:550}}><polygon points="35,235 365,235 200,35" fill="none" stroke="var(--ink-2)"/>{rows.map((v,i)=>{const [x,y]=point(v);return <circle key={i} cx={x} cy={y} r="2.7" fill="var(--viz-1)" opacity=".45"/>})}<text x="35" y="256" fill="currentColor" fontSize="12">{""}{tr("Peor")}{""}</text><text x="365" y="256" fill="currentColor" textAnchor="end" fontSize="12">{""}{tr("Mejor")}{""}</text><text x="200" y="25" fill="currentColor" textAnchor="middle" fontSize="12">ROPE</text></svg><p>{""}{tr("Las observaciones son las diferencias entre medias por juego. Las masas posteriores dependen del prior y de tratar los juegos como unidades intercambiables.")}{""}</p></Widget>;
}
