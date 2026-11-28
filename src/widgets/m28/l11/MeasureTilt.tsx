import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Polygon, Slider, Readout, Legend, num, type Vec2 } from '@/widgets/kit';

function normalSample(){let state=281103;const out:number[]=[];const random=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return (state+.5)/4294967296;};for(let i=0;i<3000;i++){const a=Math.sqrt(-2*Math.log(random())),b=2*Math.PI*random();out.push(a*Math.cos(b),a*Math.sin(b));}return out;}
const sample=normalSample();

/** Muestra reproducible ponderada y densidades lognormales teóricas. */
export default function MeasureTilt({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [mu,setMu]=useState(.12); const S=100,r=.03,sigma=.25,T=1,theta=(mu-r)/sigma;
  const pdf=(s:number,m:number)=>Math.exp(-Math.pow(Math.log(s/S)-(m-.5*sigma*sigma)*T,2)/(2*sigma*sigma*T))/(s*sigma*Math.sqrt(2*Math.PI*T));
  const points=(m:number):Vec2[]=>Array.from({length:220},(_,i)=>{const s=30+i;return [s,pdf(s,m)];});
  const p=points(mu),q:Vec2[]=p.map(([s,density])=>{const w=(Math.log(s/S)-(mu-.5*sigma*sigma)*T)/sigma;return [s,density*Math.exp(-theta*w-.5*theta*theta*T)];}); const ess=Math.exp(-theta*theta*T);
  const hist=useMemo(()=>{const bins=Array(44).fill(0),raw=Array(44).fill(0);let sw=0,sw2=0;for(const z of sample){const s=S*Math.exp((mu-.5*sigma*sigma)*T+sigma*Math.sqrt(T)*z),w=Math.exp(-theta*Math.sqrt(T)*z-.5*theta*theta*T),i=Math.floor((s-30)/5);sw+=w;sw2+=w*w;if(i>=0&&i<44){bins[i]+=w/(sample.length*5);raw[i]+=1/(sample.length*5);}}return {bins,raw,ess:sw*sw/sw2/sample.length};},[mu,theta]);
  const ymax=Math.max(.024,...hist.bins,...hist.raw)*1.1;
  return <Widget locale={locale} layout="bottom" hint={en ? "The bars show weighted and unweighted mass from 6,000 physical-measure paths with a fixed seed. The curves are theoretical densities, and finite-sample estimates can differ from them." : "Las barras usan 6000 trayectorias físicas con semilla fija y muestran masa ponderada o sin ponderar. Las curvas son densidades teóricas; la igualdad no es exacta en la muestra finita."} onReset={()=>setMu(.12)} controls={<Slider label={en ? "Physical drift μ" : "Deriva física μ"} value={mu} min={-.1} max={.3} step={.01} onChange={setMu}/>} readouts={<><Readout label={en ? "Market price of risk θ" : "Precio de mercado del riesgo θ"} value={num(theta,3)}/><Readout label={en ? "Sample ESS / sample size" : "ESS muestral / muestra"} value={num(hist.ess,3)}/><Readout label={en ? "Asymptotic ESS / sample size" : "ESS asintótico / muestra"} value={num(ess,3)}/></>}>
    <Legend items={[{label:(en ? "Physical-measure histogram" : "Histograma físico"),color:'var(--viz-1)',kind:'area'},{label:(en ? "Weighted histogram" : "Histograma ponderado"),color:'var(--viz-2)',kind:'area'},{label:(en ? "P density" : "Densidad P"),color:'var(--viz-1)',kind:'line'},{label:(en ? "Q density" : "Densidad Q"),color:'var(--viz-2)',kind:'line'}]}/>
    <Plot x={[-20,250]} y={[-.002,ymax]} equal={false} height={260} xLabel={en ? "Terminal price" : "Precio final"} yLabel={en ? "Density" : "Densidad"} ariaLabel={en ? "Physical-measure and weighted histograms against densities" : "Histogramas físicos y ponderados frente a densidades"}><>{hist.raw.map((v,i)=><Polygon key={`p${i}`} points={[[30+5*i,0],[35+5*i,0],[35+5*i,v],[30+5*i,v]]} fill="var(--viz-1)" fillOpacity={.16}/>)}{hist.bins.map((v,i)=><Polygon key={`q${i}`} points={[[30+5*i,0],[35+5*i,0],[35+5*i,v],[30+5*i,v]]} fill="var(--viz-2)" fillOpacity={.16}/>)}</><Curve points={p} color="var(--viz-1)" width={2}/><Curve points={q} color="var(--viz-2)" width={2}/></Plot>
  </Widget>;
}
