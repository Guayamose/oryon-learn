import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useEffect,useMemo,useState} from 'react';
import {LineChart,Slider,Widget,num} from '@/widgets/kit';

const names=['Web','Código','Matemáticas'],colors=['var(--viz-1)','var(--viz-2)','var(--viz-3)'];
function trace(quality:number,eta:number,smoothing:number){
 const floors=[1.4,1.6,1.9],referenceGap=[.28,.38,.48],gap=[.8,1.3,1.7],alpha=[1/3,1/3,1/3],rows=[];
 for(let t=0;t<=50;t++){
  const proxy=gap.map((g,i)=>floors[i]+g),ref=floors.map((x,i)=>x+(1-quality)*referenceGap[i]),excess=proxy.map((x,i)=>Math.max(0,x-ref[i]));
  rows.push({t,alpha:[...alpha],proxy,ref,excess});if(t===50)break;
  const logits=alpha.map((a,i)=>Math.log(a)+eta*excess[i]),max=Math.max(...logits),w=logits.map(x=>Math.exp(x-max)),sum=w.reduce((a,b)=>a+b,0);
  for(let i=0;i<3;i++){alpha[i]=(1-smoothing)*w[i]/sum+smoothing/3;gap[i]*=Math.exp(-.11*alpha[i]);}
 }
 return rows;
}
export default function DoremiWeightsAnimation({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [quality,setQuality]=useState(.7),[eta,setEta]=useState(.5),[smooth,setSmooth]=useState(.02),[step,setStep]=useState(0),[playing,setPlaying]=useState(false),[mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);
 useEffect(()=>{if(!playing)return;const id=window.setInterval(()=>setStep(x=>{if(x>=50){setPlaying(false);return 50}return x+1}),220);return ()=>window.clearInterval(id)},[playing]);
 const rows=useMemo(()=>trace(quality,eta,smooth),[quality,eta,smooth]),cur=rows[step],avg=names.map((_,i)=>step?rows.slice(1,step+1).reduce((s,r)=>s+r.alpha[i],0)/step:1/3);
 const series=names.map((name,i)=>({name:tr(name),color:colors[i],points:rows.map(r=>[r.t,r.alpha[i]] as [number,number])}));
 const reset=()=>{setQuality(.7);setEta(.5);setSmooth(.02);setStep(0);setPlaying(false)};
 return <Widget locale={locale} layout="bottom" hint={tr("Compara la evolución de los pesos con los excesos y su media temporal.")} onReset={reset} controls={<>
  <Slider label={tr("Calidad supuesta de referencia")} value={quality} min={0} max={1} step={.05} onChange={setQuality} format={x=>num(x,2)}/>
  <Slider label={tr("Paso de pesos η")} value={eta} min={0} max={2} step={.05} onChange={setEta} format={x=>num(x,2)}/>
  <Slider label={tr("Suavizado uniforme c")} value={smooth} min={0} max={.2} step={.01} onChange={setSmooth} format={x=>num(x,2)}/>
  <Slider label={tr("Paso mostrado")} value={step} min={0} max={50} step={1} onChange={x=>{setPlaying(false);setStep(x)}} format={x=>num(x,0)}/>
  <button type="button" onClick={()=>{if(step===50)setStep(0);setPlaying(v=>!v)}}>{playing?tr("Pausar"):tr("Reproducir")}</button>
 </>} readouts={<>{names.map((n,i)=><div key={n}><span>{tr(n)}{""}{tr(": peso / media")}{""}</span><br/><strong>{num(cur.alpha[i],3)} / {num(avg[i],3)}</strong></div>)}</>}>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Control determinista de tres dominios: no es un entrenamiento de lenguaje. La gráfica muestra pesos por paso; la marca vertical señala el paso seleccionado. Los valores de pérdida son por token en este ejemplo, iguales dentro de cada dominio.")}{""}</p>
  {mounted?<LineChart series={series} x={{label:tr("paso"),domain:[0,50]}} y={{label:tr("peso"),domain:[0,1]}} marker={step} height={240} endDots={false} hover={false}/>:<div style={{height:240}}/>}
  <div style={{display:'flex',gap:'1rem',flexWrap:'wrap',fontSize:'var(--text-sm)'}}>{names.map((n,i)=><div key={n} style={{borderLeft:`4px solid ${colors[i]}`,paddingLeft:8}}><strong>{tr(n)}</strong><br/>proxy {num(cur.proxy[i],3)}<br/>{""}{tr("referencia")}{" "}{num(cur.ref[i],3)}<br/>{""}{tr("exceso recortado")}{" "}{num(cur.excess[i],3)}</div>)}</div>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Fijamos pisos h=(1,4; 1,6; 1,9), brechas iniciales g=(0,8; 1,3; 1,7) y referencia h+(1−q)(0,28; 0,38; 0,48). En cada paso λᵢ=max(hᵢ+gᵢ−refᵢ,0); α′ᵢ∝αᵢexp(ηλᵢ), αᵢ=(1−c)α′ᵢ+c/3 y gᵢ←gᵢexp(−0,11αᵢ). La última ecuación es un modelo didáctico de aprendizaje, no una red entrenada. El promedio mostrado incluye los pesos de los pasos 1 a t; en t=0 se muestra la inicialización uniforme.")}{""}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("En")}{" "}<a href="https://arxiv.org/html/2305.10429">{""}{tr("DoReMi, algoritmo 1")}{""}</a>{""}{tr(", se recorta el exceso por token antes de promediar, se suavizan los pesos y se devuelve su media temporal. Una referencia imperfecta o cambios en la dinámica pueden cambiar la prioridad; este control no garantiza una trayectoria universal.")}{""}</p>
 </Widget>;
}
