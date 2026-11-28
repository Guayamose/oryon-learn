import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
import type { Locale } from '@/lib/i18n';
function simulate(trueSharpe:number,years:number,skew:number,rho:number){
 let seed=51051;const u=()=>{seed=(1664525*seed+1013904223)>>>0;return (seed+.5)/4294967296};
 const normal=()=>Math.sqrt(-2*Math.log(u()))*Math.cos(2*Math.PI*u());
 const out:number[]=[],nullOut:number[]=[];const n=years*12,scale=Math.sqrt((1-skew)**2+skew**2),mu=trueSharpe/Math.sqrt(12);
 for(let b=0;b<600;b++){
  let v=0,sum=0,sq=0;
  for(let i=0;i<n+80;i++){
   const e=((1-skew)*normal()+skew*(-Math.log(u())-1))/scale;
   v=rho*v+Math.sqrt(1-rho*rho)*e;
   if(i>=80){sum+=v;sq+=v*v}
  }
  const mean=sum/n,sd=Math.sqrt(Math.max((sq-n*mean*mean)/(n-1),1e-12));
  out.push(Math.sqrt(12)*(mean+mu)/sd);nullOut.push(Math.sqrt(12)*mean/sd);
 }
 out.sort((a,b)=>a-b);return {out,nullRate:nullOut.filter(v=>v>1).length/nullOut.length};
}
export default function SharpeMuestra({ locale = 'es' }: { locale?: Locale }){
 const english=locale==='en';
 const [truth,setTruth]=useState(.5),[years,setYears]=useState(5),[skew,setSkew]=useState(0),[rho,setRho]=useState(.2);
 const result=useMemo(()=>simulate(truth,years,skew,rho),[truth,years,skew,rho]);
 const bins=Array.from({length:20},()=>0);for(const x of result.out){const k=Math.max(0,Math.min(19,Math.floor((x+3)/6*20)));bins[k]++}
 const ymax=Math.max(...bins),q=(p:number)=>result.out[Math.floor(p*(result.out.length-1))];
 return <Widget layout="bottom" hint={english?'The histogram groups extremes in the first and last bins; the simulation uses one family of processes.':'El histograma agrupa los extremos en los primeros y últimos intervalos; la simulación es una sola familia de procesos.'} onReset={()=>{setTruth(.5);setYears(5);setSkew(0);setRho(.2)}} controls={<><Slider label={english?'True conventional Sharpe':'Sharpe convencional verdadero'} min={0} max={2} step={.1} value={truth} onChange={setTruth}/><Slider label={english?'Years of monthly data':'Años mensuales'} min={2} max={20} step={1} value={years} onChange={setYears}/><Slider label={english?'Asymmetric mixture':'Mezcla asimétrica'} min={0} max={1} step={.1} value={skew} onChange={setSkew}/><Slider label={english?'AR(1) autocorrelation':'Autocorrelación AR(1)'} min={-.3} max={.7} step={.1} value={rho} onChange={setRho}/></>} readouts={<><Readout label={english?'Estimated median':'Mediana estimada'} value={num(q(.5),2)}/><Readout label={english?'2.5% to 97.5% percentiles':'Percentiles 2,5 % a 97,5 %'} value={num(q(.025),2)+(english?' to ':' a ')+num(q(.975),2)}/><Readout label={english?'If true Sharpe is 0: estimated > 1':'Si Sharpe real es 0: estimado > 1'} value={num(result.nullRate*100,1)+' %'}/></>}>
 <p>{english?'600 synthetic monthly histories per setting; conventional estimator mean/standard deviation × √12. The true value uses marginal mean and standard deviation even with autocorrelation; it is not the Sharpe of aggregate annual return.':'600 historias sintéticas mensuales por ajuste; estimador convencional media/desviación × √12. El valor verdadero usa media y desviación marginales, incluso cuando hay autocorrelación; no es el Sharpe de retorno anual agregado.'}</p>
 {english?<p>Histogram of estimates: horizontal axis −3 to 3; maximum bar height {ymax} histories. Outside values accumulate in the extreme bars.</p>:<p>Histograma de estimaciones: eje horizontal −3 a 3; máximo de la altura {ymax} historias. Los valores externos se acumulan en las barras extremas.</p>}
 <svg viewBox="0 0 500 170" style={{width:'100%',maxWidth:600}} role="img" aria-label={english?'Distribution of Sharpe estimates in 600 simulations':'Distribución de estimaciones Sharpe en 600 simulaciones'}>{bins.map((c,i)=><rect key={i} x={r2(25+i*22)} y={r2(150-125*c/ymax)} width="19" height={r2(125*c/ymax)} fill="var(--viz-1)"/>)}</svg>
 <p>{english?'The mixture combines normal and centered exponential distributions with normalized variance; AR(1) preserves marginal variance. The null probability uses the same disturbances with zero mean, rather than the chosen mean.':'La mezcla combina normal y exponencial centrada con varianza normalizada; AR(1) conserva varianza marginal. La probabilidad bajo valor nulo se calcula con las mismas perturbaciones y media cero, no con la media elegida.'}</p>
 </Widget>
}
