import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Readout,num,pct} from '@/widgets/kit';
/** Simulación determinista y cálculos analíticos, sin datos personales. */
export default function RandomResponse({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [q,setQ]=useState(.5),[p,setP]=useState(.3),[n,setN]=useState(1000);
 const correct=(1+q)/2,epsilon=Math.log((1+q)/(1-q));
 const yes=q*p+(1-q)/2, se=Math.sqrt(yes*(1-yes)/n)/q;
 let state=30;
 const random=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296;};
 let observed=0;
 for(let i=0;i<n;i++){const truth=random()<p, honest=random()<q, coin=random()<.5;observed+=Number(honest?truth:coin);}
 const observedYes=observed/n, estimate=(observedYes-(1-q)/2)/q;
 const estimatedSe=Math.sqrt(observedYes*(1-observedYes)/n)/q;
 return <Widget locale={locale} layout="bottom" hint={en ? "Answer truthfully with probability q. Otherwise, answer with an independent unbiased bit." : "Probabilidad q de decir la verdad; en otro caso se responde con un bit justo e independiente."} onReset={()=>{setQ(.5);setP(.3);setN(1000);}}
  controls={<><Slider label={en ? "Probability q of answering truthfully" : "Probabilidad q de responder con verdad"} value={q} min={.1} max={.9} step={.1} onChange={setQ}/><Slider label={en ? "Hypothetical true proportion" : "Proporción real hipotética"} value={p} min={0} max={1} step={.05} onChange={setP}/><Slider label={en ? "Number of people n" : "Personas n"} value={n} min={100} max={5000} step={100} onChange={setN}/></>}
  readouts={<><Readout label={en ? "Overall probability of a correct response" : "Probabilidad final de respuesta correcta"} value={pct(correct)}/><Readout label={en ? "Local ε" : "ε local"} value={num(epsilon,3)}/><Readout label={en ? "Theoretical standard error" : "Error estándar teórico"} value={num(se,3)}/><Readout label={en ? "Simulated estimate" : "Estimación simulada"} value={num(estimate,3)}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'0.6rem'}}><div>{en ? `Expected probability of a “yes” response: ${pct(yes)}. The deterministic simulation with seed 30 returns ${observed} “yes” responses out of ${n}.` : `Probabilidad esperada de respuesta «sí»: ${pct(yes)}. En la simulación determinista de semilla 30 hay ${observed} respuestas «sí» de ${n}.`}</div><div>{en ? `Unclipped estimate: ${num(estimate,3)}. Approximate normal interval: [${num(estimate-1.96*estimatedSe,3)}, ${num(estimate+1.96*estimatedSe,3)}]. The approximation can extend beyond [0,1].` : `Estimación sin recorte: ${num(estimate,3)}; intervalo normal aproximado: [${num(estimate-1.96*estimatedSe,3)}, ${num(estimate+1.96*estimatedSe,3)}]. Puede salir de [0,1] y no es un intervalo exacto.`}</div><div>{en ? "The standard error uses the hypothetical proportion and assumes i.i.d. true responses and independent randomization." : "El error estándar supone respuestas verdaderas i.i.d. y aleatorización independiente; usa la proporción hipotética."}</div></div>
 </Widget>;
}

