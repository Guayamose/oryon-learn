import { useState } from 'react';
import { Widget, Slider, Toggle, Readout, Legend, useWidth, r2, num } from '@/widgets/kit';
import type {Locale} from '@/lib/i18n';

/** Autovectores exactos del laplaciano de un camino de seis nodos. */
export default function LaplacianPE({locale='es'}:{locale?:Locale}){
  const english=locale==='en';
  const [k,setK]=useState(1),[flip,setFlip]=useState(false),[ref,width]=useWidth<HTMLDivElement>(280,280);
  const sign=flip?-1:1;
  const vals=Array.from({length:6},(_,i)=>sign*(k===0?1/Math.sqrt(6):Math.sqrt(2/6)*Math.cos(Math.PI*k*(i+.5)/6)));
  const max=Math.max(...vals.map(Math.abs));
  const x=(i:number)=>r2(35+(width-70)*i/5);
  return <Widget hint={english?'Change frequency k and flip the sign. The same mode permits both orientations.':'Cambia la frecuencia k y voltea el signo. El mismo modo admite ambas orientaciones.'} onReset={()=>{setK(1);setFlip(false);}}
    controls={<><Slider label={english?'Mode index k':'Índice de modo k'} value={k} min={0} max={5} step={1} onChange={setK}/><Toggle label={english?'Flip sign':'Voltear signo'} checked={flip} onChange={setFlip}/></>}
    readouts={<><Readout label={english?'Eigenvalue':'Autovalor'} value={num(2-2*Math.cos(Math.PI*k/6),4)}/><Readout label={english?'Eigenvector norm':'Norma del autovector'} value={num(Math.hypot(...vals),3)}/></>}>
    <Legend items={[{label:english?'Negative value':'Valor negativo',color:'var(--div-neg)',kind:'dot'},{label:english?'Positive value':'Valor positivo',color:'var(--div-pos)',kind:'dot'}]}/>
    <div ref={ref} style={{minWidth:0}}><svg width={width} height="160" role="img" aria-label={english?'Six-node path colored by an eigenvector':'Camino de seis nodos coloreado por un autovector'}>
      {Array.from({length:5},(_,i)=><line key={`e${i}`} x1={x(i)} y1="72" x2={x(i+1)} y2="72" stroke="var(--line-strong)" strokeWidth="2"/>)}
      {vals.map((v,i)=><g key={i}><circle cx={x(i)} cy="72" r="13" fill={`color-mix(in srgb, ${v<0?'var(--div-neg)':'var(--div-pos)'} ${r2(100*Math.abs(v)/max)}%, var(--viz-surface))`} stroke="var(--line-strong)" strokeWidth="1"/>
        <text x={x(i)} y="45" textAnchor="middle" fill="var(--ink-2)" fontSize="11">{i+1}</text><text x={x(i)} y="112" textAnchor="middle" fill="var(--ink)" fontSize="11">{num(v,2)}</text></g>)}
    </svg></div>
  </Widget>;
}
