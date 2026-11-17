import {useState} from 'react';
import {Widget,Segmented,Slider,Readout,num} from '@/widgets/kit';
import data from './coverage-recorded.json';

export default function CoverageTracker(){
 const [mode,setMode]=useState('additive'),[step,setStep]=useState(1);
 const item=mode==='additive'?data.additive:data.coverage,rows=item.attention,used=Math.min(step,rows.length),tokens=item.source.split(' ');
 const totals=tokens.map((_,j)=>rows.slice(0,used).reduce((sum,row)=>sum+(row[j]??0),0));
 return <Widget layout="bottom" hint="La masa por paso suma uno; valores menores o mayores que uno son pistas, no etiquetas de omisión o repetición." onReset={()=>{setMode('additive');setStep(1)}}
  controls={<><Segmented label="Modelo" value={mode} onChange={v=>{setMode(v);setStep(1)}} options={[{value:'additive',label:'Sin cobertura'},{value:'coverage',label:'Con cobertura'}]}/><Slider label="Pasos acumulados" min={1} max={Math.max(1,rows.length)} step={1} value={used} onChange={setStep}/></>}
  readouts={<><Readout label="Masa total" value={num(totals.reduce((a,b)=>a+b,0),3)}/><Readout label="Pasos" value={`${used} / ${rows.length}`}/></>}>
  <div style={{padding:'1rem'}}><p>Fuente: {item.source}<br/>Referencia: {item.reference}<br/>Hipótesis: {item.hypothesis || '(vacía)'}</p>{tokens.map((word,j)=><div key={j} style={{display:'grid',gridTemplateColumns:'minmax(5rem,1fr) 3fr 5rem',gap:'.5rem',alignItems:'center',marginBottom:'.5rem'}}><span>{word}</span><div style={{height:12,background:'var(--surface-3)'}}><div style={{width:`${Math.min(100,totals[j]/2*100)}%`,height:'100%',background:totals[j]>1?'var(--viz-2)':'var(--viz-1)'}}/></div><span>{num(totals[j],2)}{used===rows.length?(totals[j]>1?' ↑':' ↓'):''}</span></div>)}<p>La escala de cada barra llega a 2; una cobertura mayor se recorta visualmente, no en el cálculo. Las flechas finales indican mayor o menor que 1.</p></div>
 </Widget>;
}
