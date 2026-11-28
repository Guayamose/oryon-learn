import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,num} from '@/widgets/kit';
const z=[1.2,.4,-.5],names=['A','B','C'];
export default function Gumbel({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [n,N]=useState(500),[temp,T]=useState(1);
 const result=useMemo(()=>{let state=90173;const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return (state+1)/4294967297;};const counts=[0,0,0];let latest=[0,0,0],winner=0;
  for(let i=0;i<n;i++){latest=z.map(x=>x/temp-Math.log(-Math.log(random())));winner=latest.indexOf(Math.max(...latest));counts[winner]++;}
  const e=z.map(x=>Math.exp((x-Math.max(...z))/temp)),sum=e.reduce((a,b)=>a+b,0);return {counts,latest,winner,expected:e.map(x=>x/sum)};
 },[n,temp]);
 return <Widget locale={locale} hint={tr("Cada carrera suma Gumbel independiente a z/T; equivale a sumar ruido de escala T a z. Las frecuencias se aproximan a softmax(z/T) al repetir.")} onReset={()=>{N(500);T(1);}}
 controls={<><Slider label={tr("Carreras")} value={n} min={10} max={2000} step={10} onChange={N}/><Slider label={tr("Temperatura")} value={temp} min={.2} max={2} step={.1} onChange={T}/></>}
 readouts={<><Readout label={tr("Ganador última carrera")} value={names[result.winner]}/><Readout label={tr("Frecuencia A")} value={num(100*result.counts[0]/n,1)+' %'}/><Readout label="Softmax A" value={num(100*result.expected[0],1)+' %'}/></>}>
 <div style={{padding:'1rem'}}><p>{""}{tr("Logits: A = 1.2, B = 0.4, C = −0.5. En la última carrera:")}{" "}{result.latest.map((x,i)=>`${names[i]} ${num(x,2)}`).join(' · ')}.</p>{names.map((name,i)=><div key={name} style={{display:'grid',gridTemplateColumns:'35px 1fr 95px',gap:8,alignItems:'center',marginBottom:10}}><strong>{name}</strong><div style={{background:'var(--surface-2)',height:24,position:'relative'}}><div style={{height:'100%',width:`${100*result.counts[i]/n}%`,background:`var(--viz-${i+1})`}}/><span style={{position:'absolute',left:`${100*result.expected[i]}%`,top:-3,bottom:-3,width:3,background:'var(--viz-text)'}}/></div><span>{num(100*result.counts[i]/n,1)} %</span></div>)}<p>{""}{tr("Barras: frecuencia observada; marca vertical: probabilidad teórica. Los números cambian con la cantidad de carreras y la temperatura.")}{""}</p></div>
 </Widget>;
}
