import type { Locale } from '@/lib/i18n';
import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,LineChart} from '@/widgets/kit';
import {useWidgetLocale} from '@/widgets/kit/locale';
import {basisData,basis,fit,variance} from './lib';
export default function PredictiveBasis({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [alpha,setAlpha]=useState(1),[beta,setBeta]=useState(25),[width,setWidth]=useState(.5);
 const r=useMemo(()=>{const X=basisData.map(([x])=>basis(x,width)),y=basisData.map(([,v])=>v),state=fit(X,y,alpha,beta),xs=Array.from({length:161},(_,i)=>-6+12*i/160),means=xs.map(x=>basis(x,width).reduce((s,v,i)=>s+v*state.m[i],0)),sd=xs.map(x=>Math.sqrt(1/beta+variance(basis(x,width),state.S)));return {xs,means,sd,far:variance(basis(6,width),state.S)};},[alpha,beta,width]);
 const band=r.xs.map((x,i)=>[x,r.means[i]-1.96*r.sd[i],r.means[i]+1.96*r.sd[i]] as [number,number,number]);
 return <Widget locale={localeOverride} layout="bottom" hint={en?'Change prior, noise and width. The nine bases are localized between −2 and 2.':'Cambia prior, ruido y anchura. Las nueve bases están localizadas entre −2 y 2.'} onReset={()=>{setAlpha(1);setBeta(25);setWidth(.5);}} controls={<><Slider label={en?'Prior precision α':'Precisión del prior α'} value={alpha} min={.1} max={5} step={.1} onChange={setAlpha}/><Slider label={en?'Noise precision β':'Precisión del ruido β'} value={beta} min={1} max={50} step={1} onChange={setBeta}/><Slider label={en?'Basis width':'Anchura de las bases'} value={width} min={.2} max={1.5} step={.1} onChange={setWidth}/></>} readouts={<><Readout label={en?'Parameter variance at x=6':'Varianza paramétrica en x=6'} value={r.far.toExponential(2)}/><Readout label={en?'Noise variance':'Varianza de ruido'} value={(1/beta).toFixed(3)}/></>}>
 <LineChart height={260} x={{label:'x'}} y={{label:'y'}} series={[{name:en?'Mean and 95 % predictive':'Media y 95 % predictivo',points:r.xs.map((x,i)=>[x,r.means[i]]),band,color:'var(--viz-1)'},{name:en?'Synthetic data':'Datos sintéticos',points:basisData,color:'var(--viz-2)'}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>{en?'Sixteen synthetic sin(2x) observations with noise standard deviation 0.18 and a fixed seed. Basis centers lie between −2 and 2; the band includes weight uncertainty and assumed noise. The line joining the data only helps locate them.':'Dieciséis datos sintéticos de sin(2x) con ruido de desviación 0.18 y semilla fija. Las bases tienen centros entre −2 y 2; la banda incluye incertidumbre de pesos y ruido supuesto. La línea que une los datos solo ayuda a ubicarlos.'}</p>
 </Widget>;
}
