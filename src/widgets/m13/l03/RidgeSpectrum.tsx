import { useState } from 'react';
import { Widget, Slider, Readout, Legend, num, useNarrow } from '@/widgets/kit';
const mu=[1,4,16,64];
export default function RidgeSpectrum(){
  const [lambda,setLambda]=useState(4);
  const narrow=useNarrow();
  const shrink=mu.map(m=>m/(m+lambda)), bias=mu.map(m=>(lambda/(m+lambda))**2), variance=mu.map(m=>m/(m+lambda)**2);
  const sum=(a:number[])=>a.reduce((x,y)=>x+y,0);
  return <Widget onReset={()=>setLambda(4)} hint="Cada dirección tiene β = 1 y varianza de ruido 1. La contribución corresponde al error cuadrático de los coeficientes."
    controls={<Slider label="Penalización λ" min={0} max={100} step={1} value={lambda} onChange={setLambda}/>}
    readouts={<><Readout label="Sesgo² total de coeficientes" value={num(sum(bias),3)}/><Readout label="Varianza total de coeficientes" value={num(sum(variance),3)}/><Readout label="Error cuadrático total" value={num(sum(bias)+sum(variance),3)} emphasis/></>}>
    {narrow ? <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:16}}>{mu.map((m,i)=><div key={m}><strong>μ = {m}</strong>{[shrink[i],bias[i],variance[i]].map((v,j)=><div key={j} style={{display:'flex',alignItems:'center',gap:6,marginTop:6}}><div style={{height:12,width:`${Math.max(1,v*75)}%`,maxWidth:'75%',background:`var(--viz-${j+1})`}}/><span>{num(v,2)}</span></div>)}</div>)}</div> : <svg viewBox="0 0 520 245" style={{width:'100%',maxWidth:620}} role="img" aria-label="Encogimiento, sesgo y varianza para cuatro direcciones">
      {mu.map((m,i)=>{const x=45+i*120;return <g key={m}><text x={x} y="23" fill="var(--ink-2)" fontSize="14">μ = {m}</text><rect x={x} y={45+130*(1-shrink[i])} width="24" height={130*shrink[i]} fill="var(--viz-1)"/><rect x={x+30} y={45+130*(1-bias[i])} width="24" height={130*bias[i]} fill="var(--viz-2)"/><rect x={x+60} y={45+130*(1-variance[i])} width="24" height={130*variance[i]} fill="var(--viz-3)"/><text x={x} y="198" fill="var(--ink-2)" fontSize="12">{num(shrink[i],2)} / {num(bias[i],2)} / {num(variance[i],2)}</text></g>;})}
      <line x1="35" x2="505" y1="175" y2="175" stroke="var(--viz-axis)"/><text x="35" y="220" fill="var(--ink-2)" fontSize="13">Altura: escala común de 0 a 1</text>
    </svg>}<Legend items={[{label:'encogimiento',color:'var(--viz-1)',kind:'area'},{label:'sesgo²',color:'var(--viz-2)',kind:'area'},{label:'varianza',color:'var(--viz-3)',kind:'area'}]}/>
  </Widget>;
}
