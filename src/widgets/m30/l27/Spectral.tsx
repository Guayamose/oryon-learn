import SpectralEnglish from './Spectral.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useMemo,useState} from 'react';
import {Widget,Slider,LineChart,Readout,rng,r2,num} from '@/widgets/kit';
const random=rng(29);
const base=Array.from({length:250},()=>[r2(random.normal()),r2(random.normal())] as [number,number]);
/** Mezcla gaussiana explícita: proyección principal y detección por puntuación cuadrática. */
function SpectralSpanish(){
 const [fraction,setFraction]=useState(.12);const [strength,setStrength]=useState(2);
 const result=useMemo(()=>{
  const n=Math.round(base.length*fraction),x=base.map(([a,b],i)=>[a+(i<n?strength:0),b] as [number,number]);
  const mx=x.reduce((s,p)=>s+p[0],0)/x.length,my=x.reduce((s,p)=>s+p[1],0)/x.length;
  let a=0,b=0,c=0;for(const [u,v] of x){a+=(u-mx)**2;b+=(u-mx)*(v-my);c+=(v-my)**2;}
  const lambda=(a+c+Math.sqrt((a-c)**2+4*b*b))/2;
  let vx=b,vy=lambda-a;if(Math.hypot(vx,vy)<1e-12){vx=1;vy=0;}const norm=Math.hypot(vx,vy);vx/=norm;vy/=norm;
  if(vx<0){vx=-vx;vy=-vy;}
  const projected=x.map(([u,v])=>r2((u-mx)*vx+(v-my)*vy));
  const order=projected.map((v,i)=>({i,score:v*v})).sort((p,q)=>q.score-p.score);const selected=order.slice(0,Math.ceil(1.5*n));
  const found=selected.filter(v=>v.i<n).length;
  const hist=(start:number,end:number)=>Array.from({length:20},(_,j)=>{const lo=-4+j*.5,hi=lo+.5;return [lo+.25,projected.slice(start,end).filter(v=>v>=lo&&v<hi).length/(end-start)] as [number,number];});
  return {n,recall:found/n,precision:found/selected.length,clean:hist(n,x.length),poison:hist(0,n)};
 },[fraction,strength]);
 return <Widget layout="bottom" hint="Reduce la fracción o la separación. El detector conoce cuántos ejemplos fueron modificados para fijar el presupuesto, pero no cuáles." onReset={()=>{setFraction(.12);setStrength(2);}} controls={<><Slider label="Fracción modificada" min={.02} max={.3} step={.02} value={fraction} onChange={setFraction}/><Slider label="Separación de medias" min={0} max={4} step={.2} value={strength} onChange={setStrength}/></>} readouts={<><Readout label="Ejemplos modificados" value={String(result.n)}/><Readout label="Recall de seleccionados" value={num(result.recall,3)}/><Readout label="Precisión" value={num(result.precision,3)}/></>}>
 <LineChart series={[{name:'Limpios',points:result.clean,color:'var(--viz-1)'},{name:'Modificados',points:result.poison,color:'var(--viz-8)',dashed:true}]} x={{label:'Proyección sobre el primer vector singular',domain:[-4,6]}} y={{label:'Fracción por intervalo',domain:[0,.35]}} height={250}/>
 <p>Simulación con 250 puntos normales bidimensionales, mismos ruidos fijados y desplazamiento de una subpoblación. Se centra la muestra conjunta, se calcula la primera dirección y se selecciona 1.5 veces el número modificado por proyección cuadrática.</p>
 </Widget>;
}


export default function Spectral({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <SpectralEnglish /> : <SpectralSpanish />;
}
