import { useState } from 'react';
import { Widget, Slider, Button, Readout, num } from '@/widgets/kit';

const values = [-1, 0, 2];
function experiment(theta: number, target: number, count: number, seed: number) {
  const e = values.map(x => Math.exp(theta*x)); const z = e.reduce((a,b) => a+b,0);
  const p = e.map(x => x/z); const c = values.reduce((a,x,i) => a+p[i]*x,0);
  const softGrad = 2*(c-target)*values.reduce((a,x,i) => a+p[i]*(x-c)**2,0);
  const terms = values.map(x => (x-target)**2*(x-c));
  const exact = terms.reduce((a,x,i) => a+p[i]*x,0);
  const variance = terms.reduce((a,x,i) => a+p[i]*(x-exact)**2,0);
  let state = seed >>> 0; const samples: number[] = []; let lastContext=values[0];
  for (let i=0;i<count;i++) {
    state = (Math.imul(1664525,state)+1013904223) >>> 0;
    const r = state/4294967296; const index = r<p[0] ? 0 : r<p[0]+p[1] ? 1 : 2;
    lastContext=values[index]; samples.push(terms[index]);
  }
  return {p,c,softGrad,exact,variance,lastContext,mean:samples.reduce((a,b)=>a+b,0)/count};
}

export default function SoftHard() {
  const [theta,setTheta] = useState(.4), [target,setTarget] = useState(.5), [count,setCount] = useState(50), [seed,setSeed] = useState(18);
  const r=experiment(theta,target,count,seed);
  return <Widget layout="bottom" hint="La media de muestras estima el gradiente de la pérdida dura esperada; no el de la pérdida aplicada al contexto suave."
    onReset={()=>{setTheta(.4);setTarget(.5);setCount(50);setSeed(18);}}
    controls={<><Slider label="Parámetro θ" value={theta} min={-2} max={2} step={.1} onChange={setTheta}/><Slider label="Objetivo" value={target} min={-1} max={2} step={.1} onChange={setTarget}/><Slider label="Muestras" value={count} min={10} max={500} step={10} onChange={setCount}/><Button onClick={()=>setSeed(x=>x+1)}>Nueva secuencia</Button></>}
    readouts={<><Readout label="Contexto suave" value={num(r.c,3)}/><Readout label="Última muestra dura" value={num(r.lastContext,0)}/><Readout label="Gradiente suave exacto" value={num(r.softGrad,3)}/><Readout label="Gradiente duro exacto" value={num(r.exact,3)}/><Readout label="Media REINFORCE" value={num(r.mean,3)}/><Readout label="Varianza de una muestra" value={num(r.variance,3)}/></>}
  >
    <div style={{padding:'1rem'}}><p>Valores de atención: −1, 0 y 2. Sus probabilidades son {r.p.map(x=>num(x,3)).join(' · ')}. La pérdida es el cuadrado de la distancia al objetivo.</p><svg viewBox="0 0 360 90" role="img" aria-label="Posición del contexto suave y la última muestra dura" style={{width:'100%',maxWidth:480}}><line x1="35" y1="45" x2="325" y2="45" stroke="var(--ink-2)"/>{values.map(x=><text key={x} x={Number((35+(x+1)*290/3).toFixed(3))} y="75" textAnchor="middle" fill="var(--ink)">{x}</text>)}<circle cx={Number((35+(r.c+1)*290/3).toFixed(3))} cy="33" r="7" fill="var(--viz-1)"/><circle cx={Number((35+(r.lastContext+1)*290/3).toFixed(3))} cy="55" r="7" fill="var(--viz-2)"/><text x="10" y="15" fill="var(--ink)">Azul: suave · naranja: muestra</text></svg><p>La varianza de la media de {count} muestras independientes es {num(r.variance/count,4)}. La semilla {seed} determina esta secuencia reproducible.</p></div>
  </Widget>;
}
