import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useMemo,useState} from 'react';
import {Widget,Slider,Segmented,Readout,num} from '@/widgets/kit';
import evidence from './evidence.json';
type Prompt={prompt:string;logits_f32_base64:string;labels:Record<string,string>};
const data=evidence.prompts as Record<string,Prompt>;
function decode(s:string){const raw=atob(s),buf=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)buf[i]=raw.charCodeAt(i);const view=new DataView(buf.buffer);return Array.from({length:raw.length/4},(_,i)=>view.getFloat32(i*4,true));}
const logits=Object.fromEntries(Object.entries(data).map(([k,v])=>[k,decode(v.logits_f32_base64)]));
export default function Distribution({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [prompt,P]=useState('factual'),[temp,T]=useState(1),[k,K]=useState(0),[mass,M]=useState(.9),[minp,N]=useState(0);
 const result=useMemo(()=>{
  const z=logits[prompt],order=z.map((_,i)=>i).sort((a,b)=>z[b]-z[a]);
  if(temp===0)return {order,probs:order.map((_,i)=>i===0?1:0),beforeMass:1,entropy:0,count:1};
  const e=order.map(i=>Math.exp((z[i]-z[order[0]])/temp)),total=e.reduce((a,b)=>a+b,0),raw=e.map(x=>x/total);
  let keep=raw.map((_,i)=>k===0||i<k),den=raw.reduce((a,x,i)=>a+(keep[i]?x:0),0),sum=0;
  for(let i=0;i<raw.length;i++){if(!keep[i])continue;const before=sum;sum+=raw[i]/den;if(mass<1&&before>=mass)keep[i]=false;}
  den=raw.reduce((a,x,i)=>a+(keep[i]?x:0),0);const max=raw[0]/den;
  keep=keep.map((x,i)=>x&&raw[i]/den>=minp*max);const kept=raw.reduce((a,x,i)=>a+(keep[i]?x:0),0);
  const probs=raw.map((x,i)=>keep[i]?x/kept:0),entropy=-probs.reduce((a,x)=>a+(x?x*Math.log(x):0),0);
  return {order,probs,beforeMass:kept,entropy,count:keep.filter(Boolean).length};
 },[prompt,temp,k,mass,minp]);
 return <Widget locale={locale} hint={tr("Logits reales precomputados de SmolLM2-135M; temperatura, top-k, top-p y min-p se aplican en ese orden al vocabulario completo. Los 15 primeros se muestran por legibilidad.")} onReset={()=>{P('factual');T(1);K(0);M(.9);N(0);}}
 controls={<><Segmented label="Prompt" value={prompt} onChange={P} options={[{value:'factual',label:'Factual'},{value:'creative',label:tr("Creativo")},{value:'code',label:tr("Código")}]}/><Slider label={tr("Temperatura (0 = voraz)")} value={temp} min={0} max={2} step={.1} onChange={T}/><Slider label={tr("Top-k (0 = desactivado)")} value={k} min={0} max={100} step={1} onChange={K}/><Slider label="Top-p" value={mass} min={.1} max={1} step={.05} onChange={M}/><Slider label="Min-p" value={minp} min={0} max={1} step={.05} onChange={N}/></>}
 readouts={<><Readout label={tr("Tokens retenidos")} value={num(result.count,0)}/><Readout label={tr("Masa previa conservada")} value={num(100*result.beforeMass,1)+' %'}/><Readout label={tr("Entropía final (nats)")} value={num(result.entropy,3)}/></>}>
 <div style={{padding:'1rem'}}><p>Prompt: <strong>{data[prompt].prompt}</strong></p><div style={{display:'grid',gap:4}}>{result.order.slice(0,15).map((id,i)=><div key={id} style={{display:'grid',gridTemplateColumns:'minmax(80px,1fr) 2fr 55px',gap:8,alignItems:'center'}}><span>{JSON.stringify(data[prompt].labels[String(id)]??`token ${id}`)}</span><div style={{height:16,background:'var(--surface-2)'}}><div style={{height:'100%',width:`${Math.min(100,100*result.probs[i])}%`,background:'var(--viz-1)'}}/></div><span>{num(result.probs[i]*100,2)}%</span></div>)}</div><p>{""}{tr("Se muestran los primeros 15 por logit; ceros indican exclusión. La masa se mide después de temperatura y antes de truncar, con los 49 152 tokens.")}{""}</p></div>
 </Widget>;
}
