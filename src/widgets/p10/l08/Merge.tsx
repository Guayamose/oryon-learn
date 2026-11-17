import {useState} from 'react';
import {Widget,Slider,Readout,num} from '@/widgets/kit';

export default function Merge(){
 const [cut,setCut]=useState(2),[scale,setScale]=useState(1);
 const scores=[1,-1,2,0].map(x=>x*scale), values=[1,4,-2,3];
 function part(start:number,end:number){const m=Math.max(...scores.slice(start,end));let l=0,a=0;for(let i=start;i<end;i++){const e=Math.exp(scores[i]-m);l+=e;a+=e*values[i];}return {m,l,a};}
 const left=part(0,cut),right=part(cut,4),m=Math.max(left.m,right.m),wl=Math.exp(left.m-m),wr=Math.exp(right.m-m),l=left.l*wl+right.l*wr,a=left.a*wl+right.a*wr;
 return <Widget hint="Mueve el corte y cambia la escala; cada trozo usa su máximo para evitar desbordamientos." onReset={()=>{setCut(2);setScale(1)}} controls={<><Slider label="Corte después de" value={cut} min={1} max={3} step={1} onChange={setCut}/><Slider label="Escala de puntuaciones" value={scale} min={1} max={5} step={1} onChange={setScale}/></>} readouts={<><Readout label="Salida combinada" value={num(a/l,4)}/><Readout label="Máximo global" value={num(m,2)}/></>}>
 <div style={{padding:'1rem',display:'grid',gap:'1rem'}}><div style={{display:'flex',gap:'.5rem',flexWrap:'wrap'}}>{scores.map((s,i)=><div key={i} style={{padding:'.6rem',border:'1px solid var(--border)',borderRadius:'.4rem',borderBottom:`4px solid var(--viz-${i<cut?1:2})`}}>s={s} · v={values[i]}</div>)}</div>
 <div>Trozo 1: máximo {num(left.m,2)}, suma {num(left.l,4)}, numerador {num(left.a,4)}, factor {num(wl,6)}</div>
 <div>Trozo 2: máximo {num(right.m,2)}, suma {num(right.l,4)}, numerador {num(right.a,4)}, factor {num(wr,6)}</div>
 <div>La suma reescalada es {num(l,4)} y el numerador {num(a,4)}; dividirlos reproduce la atención completa.</div></div></Widget>
}

