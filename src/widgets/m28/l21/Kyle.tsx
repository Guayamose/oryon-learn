import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,num} from '@/widgets/kit';
import {random} from './random';
const draw=()=>{const r=random(282102);return Array.from({length:100},()=>[r.normal(),r.normal()])};
export default function Kyle(){
 const [sv,setSv]=useState(1),[su,setSu]=useState(1);const base=useMemo(draw,[]),beta=su/sv,lambda=sv/(2*su);
 const pts=base.map(([v,u])=>({y:beta*sv*v+su*u,v:sv*v}));const maxY=Math.max(...pts.map(p=>Math.abs(p.y)))*1.1,maxV=Math.max(...pts.map(p=>Math.abs(p.v)),lambda*maxY)*1.1;
 const x=(a:number)=>250+205*a/maxY,y=(a:number)=>150-115*a/maxV;
 return <Widget layout="bottom" hint="Cambia las desviaciones típicas. La nube representa valor frente a flujo; la recta es el precio competitivo condicional." onReset={()=>{setSv(1);setSu(1)}} controls={<><Slider label="Desviación del valor σᵥ" value={sv} min={.25} max={3} step={.05} onChange={setSv} format={v=>num(v,2)}/><Slider label="Desviación del ruido σᵤ" value={su} min={.25} max={3} step={.05} onChange={setSu} format={v=>num(v,2)}/></>} readouts={<><Readout label="Intensidad β" value={num(beta,3)}/><Readout label="Impacto λ" value={num(lambda,3)}/><Readout label="Varianza residual / inicial" value="0.5"/></>}>
 <p>Una subasta, 100 pares normales sintéticos fijos. El valor y el flujo de ruido son independientes. Los puntos son el valor fundamental y la recta es el precio dado el flujo total; no son observaciones de mercado.</p>
 <svg viewBox="0 0 500 310" style={{width:'100%',maxWidth:600}} role="img" aria-label={`Nube de valor frente a flujo total y precio competitivo con pendiente ${num(lambda,3)}`}><line x1="45" x2="455" y1="150" y2="150" stroke="var(--line-strong)"/><line x1="250" x2="250" y1="35" y2="265" stroke="var(--line-strong)"/>{pts.map((p,i)=><circle key={i} cx={x(p.y)} cy={y(p.v)} r="3" fill="var(--viz-1)" opacity=".9"/>)}<line x1={x(-maxY)} y1={y(-lambda*maxY)} x2={x(maxY)} y2={y(lambda*maxY)} stroke="var(--viz-2)" strokeWidth="3"/><text x="45" y="282" textAnchor="middle" fill="var(--ink-2)" fontSize="13">−{num(maxY,1)}</text><text x="455" y="282" textAnchor="middle" fill="var(--ink-2)" fontSize="13">{num(maxY,1)}</text><text x="245" y="42" textAnchor="end" fill="var(--ink-2)" fontSize="13">{num(maxV,1)}</text><text x="245" y="265" textAnchor="end" fill="var(--ink-2)" fontSize="13">−{num(maxV,1)}</text><text x="250" y="305" textAnchor="middle" fill="var(--ink-2)" fontSize="15">Flujo total</text><text x="12" y="20" fill="var(--ink-2)" fontSize="15">Valor y precio</text></svg>
 <p>La pendiente es impacto informativo permanente en el modelo de Kyle, no una estimación de impacto temporal de una orden real. Las escalas del gráfico se ajustan al rango de cada muestra.</p>
 </Widget>;
}
