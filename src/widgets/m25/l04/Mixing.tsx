import { useState } from 'react';
import { Widget, Slider, Readout, num } from '@/widgets/kit';
import Graph from './Graph';
import { adjacency, gap, graph, stationary, step } from './lib';

/** Caminantes con generador reproducible y curva teórica en el mismo grafo. */
export default function Mixing({ locale = 'es' }: { locale?: 'es' | 'en' }){
  const en = locale === 'en';
  const [bridges,setBridges]=useState(1),[time,setTime]=useState(0);const edges=graph(bridges),a=adjacency(8,edges),pi=stationary(a);
  let p=[1,0,0,0,0,0,0,0];for(let k=0;k<time;k++)p=step(p,a,true);
  let random=123456789;const rand=()=>{random=(Math.imul(random,1664525)+1013904223)>>>0;return random/4294967296;};
  const counts=Array(8).fill(0);for(let walker=0;walker<1000;walker++){let u=0;if(time===0)counts[u]++;for(let k=0;k<40;k++){if(rand()>=.5){const degree=a[u].reduce((s,x)=>s+x,0),choice=rand()*degree;let cumulative=0;for(let v=0;v<8;v++){cumulative+=a[u][v];if(choice<cumulative){u=v;break;}}}if(k+1===time)counts[u]++;}}
  const empirical=counts.map(x=>x/1000), empiricalTV=.5*empirical.reduce((s,x,i)=>s+Math.abs(x-pi[i]),0);
  // Calcula toda la curva sin depender de la posición del deslizador.
  let q=[1,0,0,0,0,0,0,0];const curve=[];for(let k=0;k<=40;k++){curve.push(.5*q.reduce((s,x,i)=>s+Math.abs(x-pi[i]),0));q=step(q,a,true);}
  const points=curve.map((v,k)=>`${35+k*6.6},${150-130*Math.max(0,(Math.log10(Math.max(v,1e-5))+5)/5)}`).join(' ');
  return <Widget locale={locale} layout="bottom" hint={en ? 'Move through time and add bridges. The curve is exact; the thousand walkers are a reproducible simulation with finite-sample fluctuations.' : 'Mueve el tiempo y añade puentes. La curva es exacta; los mil caminantes son una simulación reproducible y muestran fluctuación finita.'} onReset={()=>{setBridges(1);setTime(0);}} controls={<><Slider label={en ? 'Bridges' : 'Puentes'} value={bridges} min={1} max={4} step={1} onChange={setBridges}/><Slider label={en ? 'Step' : 'Paso'} value={time} min={0} max={40} step={1} onChange={setTime}/></>} readouts={<><Readout label={en ? 'Exact TV' : 'TV exacta'} value={num(curve[time],4)}/><Readout label={en ? 'Empirical TV' : 'TV empírica'} value={num(empiricalTV,4)}/><Readout label={en ? 'Lazy gap' : 'Hueco perezoso'} value={num(gap(a),4)}/></>}>
    <Graph locale={locale} edges={edges} values={empirical} seed={0}/><svg viewBox="0 0 320 130" width="100%" height="130" role="img" aria-label={en ? 'Histogram of a thousand walkers per node' : 'Histograma de mil caminantes por nodo'}>{counts.map((x,i)=><g key={i}><rect x={18+37*i} y={105-x/10} width="22" height={x/10} fill="var(--viz-1)"/><text x={29+37*i} y="122" textAnchor="middle" fill="var(--ink)" fontSize="10">{i+1}</text></g>)}</svg><svg viewBox="0 0 320 180" width="100%" height="180" role="img" aria-label={en ? 'Exact total variation on a logarithmic scale' : 'Variación total exacta en escala logarítmica'}><line x1="35" y1="150" x2="300" y2="150" stroke="var(--ink-2)"/><polyline points={points} fill="none" stroke="var(--viz-1)" strokeWidth="2"/><circle cx={35+time*6.6} cy={150-130*Math.max(0,(Math.log10(Math.max(curve[time],1e-5))+5)/5)} r="4" fill="var(--viz-5)"/><text x="0" y="23" fill="var(--ink)" fontSize="10">1</text><text x="0" y="75" fill="var(--ink)" fontSize="10">10⁻²</text><text x="0" y="127" fill="var(--ink)" fontSize="10">10⁻⁴</text><text x="35" y="170" fill="var(--ink)" fontSize="11">{en ? 'step 0' : 'paso 0'}</text><text x="264" y="170" fill="var(--ink)" fontSize="11">{en ? 'step 40' : 'paso 40'}</text><text x="35" y="14" fill="var(--ink)" fontSize="11">{en ? 'TV: log scale, floor 10⁻⁵' : 'TV: escala log, suelo 10⁻⁵'}</text></svg>
    <div style={{fontFamily:'var(--font-mono)',fontSize:'.8rem',overflowWrap:'anywhere'}}>{en ? 'exact p' : 'p exacta'} = [{p.map(x=>num(x,3)).join(', ')}]<br/>π = [{pi.map(x=>num(x,3)).join(', ')}]</div>
  </Widget>;
}
