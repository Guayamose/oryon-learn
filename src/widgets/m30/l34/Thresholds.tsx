import {useState} from 'react';
import {Widget,Slider,Readout,pct,r2} from '@/widgets/kit';
const levels=[0,.25,.5,.75,1];
const data=[{pos:[2,3,10,20,15],neg:[25,15,7,2,1]},{pos:[3,7,10,14,6],neg:[20,20,12,6,2]}];
function rates(g:number,t:number){const x=data[g],pos=x.pos.reduce((a,b)=>a+b,0),neg=x.neg.reduce((a,b)=>a+b,0);const tp=x.pos.reduce((a,b,i)=>a+(levels[i]>=t?b:0),0),fp=x.neg.reduce((a,b,i)=>a+(levels[i]>=t?b:0),0);return {tpr:tp/pos,fpr:fp/neg,select:(tp+fp)/(pos+neg),accuracy:(tp+neg-fp)/(pos+neg)};}
function ece(g:number){const x=data[g],total=x.pos.reduce((s,v)=>s+v,0)+x.neg.reduce((s,v)=>s+v,0);return levels.reduce((sum,level,i)=>{const n=x.pos[i]+x.neg[i];return sum+(n?Math.abs(x.pos[i]/n-level)*n/total:0)},0);}
/** Tablas de frecuencias construidas, no datos reales. */
export default function Thresholds(){
 const [a,setA]=useState(.5),[b,setB]=useState(.5);const A=rates(0,a),B=rates(1,b);
 const thresholds=[1.1,1,.75,.5,.25,0];
 const path=(g:number)=>thresholds.map((t,i)=>{const v=rates(g,t);return `${i?'L':'M'} ${r2(10+280*v.fpr)} ${r2(130-120*v.tpr)}`}).join(' ');
 return <Widget layout="bottom" hint="Cambiar el umbral cambia las decisiones, no la calibración intrínseca de las puntuaciones originales." onReset={()=>{setA(.5);setB(.5);}}
  controls={<><Slider label="Umbral A" value={a} min={0} max={1} step={.25} onChange={setA} format={v=>v.toFixed(2)}/><Slider label="Umbral B" value={b} min={0} max={1} step={.25} onChange={setB} format={v=>v.toFixed(2)}/></>}
  readouts={<><Readout label="Selección A − B" value={pct(A.select-B.select)}/><Readout label="TPR A − B" value={pct(A.tpr-B.tpr)}/><Readout label="FPR A − B" value={pct(A.fpr-B.fpr)}/><Readout label="Error de calibración por bins A / B" value={`${pct(ece(0))} / ${pct(ece(1))}`}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'0.5rem'}}><div>Dos tablas sintéticas de 100 ejemplos; grupo A tiene 50 positivos y B 40. Se decide positivo cuando la puntuación alcanza el umbral.</div>
   <div>Puntuaciones 0 / 0,25 / 0,5 / 0,75 / 1. Recuentos A: {data[0].pos.map((v,i)=>v+data[0].neg[i]).join(' / ')}; B: {data[1].pos.map((v,i)=>v+data[1].neg[i]).join(' / ')}.</div>
   {[['A',A],['B',B]].map(([name,r])=>{const x=r as typeof A;return <div key={String(name)} style={{border:'1px solid var(--line)',borderRadius:'4px',padding:'0.7rem'}}>Grupo {String(name)}: selección {pct(x.select)} · TPR {pct(x.tpr)} · FPR {pct(x.fpr)} · exactitud {pct(x.accuracy)}</div>})}
   <div>ROC empíricas: horizontal FPR y vertical TPR de 0 a 1. Azul es A y naranja B; los puntos marcan los umbrales elegidos. Los segmentos representan mezclas aleatorias entre reglas vecinas.</div>
   <svg viewBox="0 0 300 145" role="img" aria-label="Curvas ROC, umbrales seleccionados y punto de igualdad de odds" style={{width:'100%',maxWidth:'36rem'}}><line x1="10" y1="130" x2="290" y2="130" stroke="var(--ink-2)"/><line x1="10" y1="10" x2="10" y2="130" stroke="var(--ink-2)"/><path d={path(0)} fill="none" stroke="var(--viz-1)" strokeWidth="2"/><path d={path(1)} fill="none" stroke="var(--viz-2)" strokeWidth="2"/><circle cx={r2(10+280*A.fpr)} cy={r2(130-120*A.tpr)} r="4" fill="var(--viz-1)"/><circle cx={r2(10+280*B.fpr)} cy={r2(130-120*B.tpr)} r="4" fill="var(--viz-2)"/><circle cx={r2(10+280/3)} cy={40} r="4" fill="var(--viz-5)"/></svg>
   <div>El punto magenta (FPR 1/3, TPR 3/4) es alcanzable en esta tabla: en A mezcla las reglas «nadie», umbral 0,5 y «todos» con pesos 4/21, 25/42 y 3/14; en B usa umbral 0,5. Es una solución del programa lineal sobre estos conteos, no una garantía fuera de ellos.</div>
   <div style={{color:'var(--ink-2)'}}>El error de calibración es la media ponderada de |fracción positiva − puntuación| en los cinco valores; no cambia con el umbral. Estas frecuencias son ilustrativas y no implican etiquetas sin sesgo.</div>
  </div>
 </Widget>;
}
