import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import {useState} from 'react';
import {Widget,Slider,Readout,LineChart,num} from '@/widgets/kit';
export default function RateMap({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const [alpha,setAlpha]=useState(2),[r,setR]=useState(.5),s=Math.min(r,1),power=2*s/(2*s+1/alpha),lp=1/(2*s+1/alpha),ns=[100,1000,10000,100000,1000000],lambdas=Array.from({length:161},(_,i)=>10**(-8+i*.05)),mu=Array.from({length:300},(_,i)=>(i+1)**(-alpha)),risk=(lambda:number,n:number)=>mu.reduce((v,m,i)=>v+(lambda/(m+lambda))**2*m**(2*r)/(i+1)**2+(m/(m+lambda))**2/n,0),points=ns.map(n=>[Math.log10(n),Math.log10(Math.min(...lambdas.map(l=>risk(l,n))))] as [number,number]);
return <Widget locale={locale} onReset={()=>{setAlpha(2);setR(.5)}} hint={tr("Modelo de secuencia finito: 300 autovalores i⁻ᵅ, coeficientes objetivo μᵢʳ/i, ruido de varianza 1/n y λ elegido en rejilla. Puntos: riesgo esperado exacto, no una prueba de la tasa asintótica.", "Finite sequence model: 300 eigenvalues i⁻ᵅ, target coefficients μᵢʳ/i, noise variance 1/n and λ selected on a grid. Points show exact expected risk, not a proof of the asymptotic rate.")} controls={<><Slider label={tr("Decaimiento α", "Decay α")} min={1.2} max={3} step={.1} value={alpha} onChange={setAlpha}/><Slider label={tr("Fuente r", "Source r")} min={.2} max={2} step={.1} value={r} onChange={setR}/></>} readouts={<><Readout label={tr("Exponente de riesgo", "Risk exponent")} value={num(power,3)} emphasis/><Readout label={tr("Exponente de λ", "λ exponent")} value={num(lp,3)}/></>}>
<LineChart height={245} series={[{name:tr("riesgo del modelo de secuencia", "sequence-model risk"),color:'var(--viz-1)',points}]} x={{label:'log₁₀ n',domain:[2,6]}} y={{label:tr("log₁₀ riesgo esperado", "log₁₀ expected risk"),domain:[-6,0]}}/>
</Widget>}
