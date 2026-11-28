import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import {useMemo} from 'react';
import {Widget, Player, useStepper, Readout, LineChart, num} from '@/widgets/kit';
import {inverseKl} from './math';
type Sample={x:number,y:number,label:number};
function experiment(){
 let seed=1312;const uniform=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed+.5)/4294967296;};
 const normal=()=>Math.sqrt(-2*Math.log(uniform()))*Math.cos(2*Math.PI*uniform());
 const sample=(n:number):Sample[]=>Array.from({length:n},()=>{const label=uniform()<.5?-1:1,r=.15+.85*uniform(),angle=4*r+(label>0?Math.PI:0);return {x:r*Math.cos(angle)+.08*normal(),y:r*Math.sin(angle)+.08*normal(),label};});
 const priorData=sample(300),cert=sample(1000),test=sample(1000),H=8,D=H*4+1;let weights=Array.from({length:D},()=>.2*normal());
 const forward=(p:Sample,w:number[])=>{let out=w[D-1];for(let j=0;j<H;j++)out+=w[3*H+j]*Math.tanh(w[j]*p.x+w[H+j]*p.y+w[2*H+j]);return out;};
 for(let t=0;t<900;t++){const g=Array(D).fill(0);for(let k=0;k<32;k++){const p=priorData[Math.floor(uniform()*priorData.length)],hidden=Array.from({length:H},(_,j)=>Math.tanh(weights[j]*p.x+weights[H+j]*p.y+weights[2*H+j]));let z=weights[D-1];for(let j=0;j<H;j++)z+=weights[3*H+j]*hidden[j];const d=-p.label/(1+Math.exp(p.label*z));g[D-1]+=d;for(let j=0;j<H;j++){const h=d*weights[3*H+j]*(1-hidden[j]**2);g[j]+=h*p.x;g[H+j]+=h*p.y;g[2*H+j]+=h;g[3*H+j]+=d*hidden[j];}}weights=weights.map((w,j)=>w-.15*g[j]/32);}
 const sigmas=[.005,.01,.02,.04,.06,.08,.1],draws=100,n=cert.length,deltaPB=.025,deltaMC=.025,priorSigma=.1,rows=[];
 for(const sigma of sigmas){const kl=D*(Math.log(priorSigma/sigma)+.5*(sigma*sigma/(priorSigma*priorSigma)-1));let empirical=0,testing=0;
   for(let k=0;k<draws;k++){const w=weights.map(v=>v+sigma*normal());empirical+=cert.reduce((a,p)=>a+(p.label*forward(p,w)<=0?1:0),0)/n/draws;testing+=test.reduce((a,p)=>a+(p.label*forward(p,w)<=0?1:0),0)/test.length/draws;}
   const upper=Math.min(1,empirical+Math.sqrt(Math.log(sigmas.length/deltaMC)/(2*draws))),radius=(kl+Math.log(2*Math.sqrt(n)/deltaPB))/n;
   rows.push({sigma,kl,empirical,upper,test:testing,bound:inverseKl(upper,radius)});
 }
 return rows;
}
export default function SpiralCertificate({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const rows=useMemo(experiment,[]),stepper=useStepper(rows.length,{interval:800}),r=rows[stepper.step],best=rows.reduce((a,b)=>a.bound<b.bound?a:b);
 return <Widget locale={locale} onReset={stepper.reset} hint={tr("Una MLP tanh de 8 unidades se entrena en 300 espirales independientes. Se prueban siete desviaciones diagonales y 100 redes por valor; la corrección Monte Carlo paga la búsqueda. Es una simulación seudoaleatoria, no un certificado de MNIST.", "An 8-unit tanh MLP is trained on 300 independent spiral points. Seven diagonal deviations and 100 networks per value are tested; the Monte Carlo correction accounts for the search. This is a pseudorandom simulation, not an MNIST certificate.")}
 controls={<Player locale={locale} stepper={stepper} label={s=>`${tr("Desviación candidata", "Candidate deviation")} ${s+1} ${tr("de 7", "of 7")}`}/>}
 readouts={<><Readout label={tr("Desviación σ", "Standard deviation σ")} value={num(r.sigma,3)}/><Readout label="KL" value={num(r.kl,2)}/><Readout label={tr("Error empírico superior", "Upper empirical error")} value={num(r.upper,3)}/><Readout label={tr("Error test Monte Carlo", "Monte Carlo test error")} value={num(r.test,3)}/><Readout label={tr("Cota de esta candidata", "Bound for this candidate")} value={num(r.bound,3)} emphasis/><Readout label={tr("Mejor en rejilla", "Best on grid")} value={num(best.bound,3)}/></>}>
 <LineChart height={250} series={[{name:tr("cota kl", "kl bound"),color:'var(--viz-1)',points:rows.map((v,i)=>[i+1,v.bound] as [number,number])},{name:tr("error empírico superior", "upper empirical error"),color:'var(--viz-2)',points:rows.map((v,i)=>[i+1,v.upper] as [number,number])},{name:tr("error test MC", "MC test error"),color:'var(--viz-3)',dashed:true,points:rows.map((v,i)=>[i+1,v.test] as [number,number])}]} x={{label:tr("candidata de σ creciente", "candidate in increasing σ order"),domain:[1,7]}} y={{label:tr("error o cota", "error or bound"),domain:[0,1]}}/>
 </Widget>;
}
