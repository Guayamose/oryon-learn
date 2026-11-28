import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useEffect,useMemo,useState} from 'react';
import {LineChart,Slider,Widget,num,rng} from '@/widgets/kit';

type State={mean:number;variance:number;tail:number;count:number};
function stats(data:number[]):State{const mean=data.reduce((s,x)=>s+x,0)/data.length;return {mean,variance:data.reduce((s,x)=>s+(x-mean)**2,0)/data.length,tail:data.filter(x=>Math.abs(x)>2).length/data.length,count:data.length}}
function simulate(n:number,seed:number,accumulate:boolean){
 const initial=rng(seed),random=rng(seed+73),first=Array.from({length:n},()=>initial.normal()),states=[stats(first)];let pool=first;
 for(let t=1;t<=30;t++){const last=states[t-1],samples=Array.from({length:n},()=>last.mean+Math.sqrt(last.variance)*random.normal());pool=accumulate?pool.concat(samples):samples;states.push(stats(pool));}
 return states;
}
export default function ModelCollapseGaussian({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [n,setN]=useState(100),[seed,setSeed]=useState(13),[step,setStep]=useState(0),[playing,setPlaying]=useState(false),[mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);
 useEffect(()=>{if(!playing)return;const id=window.setInterval(()=>setStep(t=>{if(t>=30){setPlaying(false);return 30}return t+1}),280);return ()=>window.clearInterval(id)},[playing]);
 const data=useMemo(()=>({replace:simulate(n,seed,false),keep:simulate(n,seed,true)}),[n,seed]);
 const variance=[{name:tr("Reemplazar"),color:'var(--viz-1)',points:data.replace.map((x,t)=>[t,x.variance] as [number,number])},{name:tr("Acumular"),color:'var(--viz-2)',points:data.keep.map((x,t)=>[t,x.variance] as [number,number])},{name:tr("Esperanza, reemplazo"),color:'var(--viz-3)',dashed:true,points:data.replace.map((_,t)=>[t,data.replace[0].variance*((n-1)/n)**t] as [number,number])}];
 const tails=[{name:tr("Reemplazar"),color:'var(--viz-1)',points:data.replace.map((x,t)=>[t,x.tail] as [number,number])},{name:tr("Acumular"),color:'var(--viz-2)',points:data.keep.map((x,t)=>[t,x.tail] as [number,number])}];
 const vmax=Math.max(...variance.flatMap(s=>s.points.map(p=>p[1])),.1)*1.12,tmax=Math.max(...tails.flatMap(s=>s.points.map(p=>p[1])),.05)*1.15,rep=data.replace[step],keep=data.keep[step];
 const reset=()=>{setN(100);setSeed(13);setStep(0);setPlaying(false)};
 return <Widget locale={locale} layout="bottom" hint={tr("Cambia n o la semilla: el resultado de una trayectoria no es la esperanza.")} onReset={reset} controls={<>
  <Slider label={tr("Muestras por generación")} value={n} min={20} max={1000} step={10} onChange={setN} format={x=>num(x,0)}/>
  <Slider label={tr("Semilla")} value={seed} min={1} max={50} step={1} onChange={setSeed} format={x=>num(x,0)}/>
  <Slider label={tr("Generación")} value={step} min={0} max={30} step={1} onChange={x=>{setPlaying(false);setStep(x)}} format={x=>num(x,0)}/>
  <button type="button" onClick={()=>{if(step===30)setStep(0);setPlaying(v=>!v)}}>{playing?tr("Pausar"):tr("Reproducir")}</button>
 </>} readouts={<><div><span>{""}{tr("Varianza, reemplazar")}{""}</span><br/><strong>{num(rep.variance,3)}</strong></div><div><span>{""}{tr("Varianza, acumular")}{""}</span><br/><strong>{num(keep.variance,3)}</strong></div><div><span>{""}{tr("Cola |x| > 2")}{""}</span><br/><strong>{num(100*rep.tail,1)} % / {num(100*keep.tail,1)} %</strong></div></>}>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Generación 0: n muestras de N(0,1). Ajustamos media y varianza por máxima verosimilitud; después tomamos n muestras del ajuste. Reemplazar descarta el conjunto anterior; acumular lo conserva. Ambas ramas empiezan con la misma muestra y usan la misma secuencia de ruido estándar.")}{""}</p>
  {mounted?<><LineChart series={variance} x={{label:tr("generación"),domain:[0,30]}} y={{label:tr("varianza ajustada"),domain:[0,vmax]}} marker={step} height={220} endDots={false} hover={false}/><LineChart series={tails} x={{label:tr("generación"),domain:[0,30]}} y={{label:tr("fracción con |x| > 2"),domain:[0,tmax]}} marker={step} height={220} endDots={false} hover={false}/></>:<div style={{height:440}}/>}
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("En el paso seleccionado: medias")}{" "}{num(rep.mean,3)} / {num(keep.mean,3)}{""}{tr("; tamaños")}{" "}{rep.count} / {keep.count}{""}{tr(". Las colas son fracciones empíricas del conjunto utilizado para el ajuste, con umbral fijo respecto a la distribución inicial; no son probabilidades exactas de la gaussiana ajustada.")}{""}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Condicionado al ajuste inicial, la esperanza bajo reemplazo es s₀²[(n−1)/n]^t, porque la varianza MLE usa denominador n. Una trayectoria puede subir o bajar, y acumular no garantiza conservar las colas en cada semilla. Este ejemplo ilustra un mecanismo concreto de error finito, no todos los fenómenos de")}{" "}<a href="https://arxiv.org/html/2305.17493">{""}{tr("colapso por entrenamiento recursivo")}{""}</a>.</p>
 </Widget>;
}
