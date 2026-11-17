import {useState} from 'react';
import {Widget,Slider,Readout,num,pct} from '@/widgets/kit';
/** Simulación determinista y cálculos analíticos, sin datos personales. */
export default function RandomResponse(){
 const [q,setQ]=useState(.5),[p,setP]=useState(.3),[n,setN]=useState(1000);
 const correct=(1+q)/2,epsilon=Math.log((1+q)/(1-q));
 const yes=q*p+(1-q)/2, se=Math.sqrt(yes*(1-yes)/n)/q;
 let state=30;
 const random=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296;};
 let observed=0;
 for(let i=0;i<n;i++){const truth=random()<p, honest=random()<q, coin=random()<.5;observed+=Number(honest?truth:coin);}
 const observedYes=observed/n, estimate=(observedYes-(1-q)/2)/q;
 const estimatedSe=Math.sqrt(observedYes*(1-observedYes)/n)/q;
 return <Widget layout="bottom" hint="Probabilidad q de decir la verdad; en otro caso se responde con un bit justo e independiente." onReset={()=>{setQ(.5);setP(.3);setN(1000);}}
  controls={<><Slider label="Probabilidad q de responder con verdad" value={q} min={.1} max={.9} step={.1} onChange={setQ}/><Slider label="Proporción real hipotética" value={p} min={0} max={1} step={.05} onChange={setP}/><Slider label="Personas n" value={n} min={100} max={5000} step={100} onChange={setN}/></>}
  readouts={<><Readout label="Probabilidad final de respuesta correcta" value={pct(correct)}/><Readout label="ε local" value={num(epsilon,3)}/><Readout label="Error estándar teórico" value={num(se,3)}/><Readout label="Estimación simulada" value={num(estimate,3)}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'0.6rem'}}><div>Probabilidad esperada de respuesta «sí»: {pct(yes)}. En la simulación determinista de semilla 30 hay {observed} respuestas «sí» de {n}.</div><div>Estimación sin recorte: {num(estimate,3)}; intervalo normal aproximado: [{num(estimate-1.96*estimatedSe,3)}, {num(estimate+1.96*estimatedSe,3)}]. Puede salir de [0,1] y no es un intervalo exacto.</div><div>El error estándar supone respuestas verdaderas i.i.d. y aleatorización independiente; usa la proporción hipotética.</div></div>
 </Widget>;
}

