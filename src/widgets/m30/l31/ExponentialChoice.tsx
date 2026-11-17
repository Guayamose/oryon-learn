import {useState} from 'react';
import {Widget,Slider,Readout,num,pct} from '@/widgets/kit';
/** Distribución exponencial de diez utilidades fijas de juguete. */
export default function ExponentialChoice(){
 const [eps,setEps]=useState(1);const u=[0,1,2,3,4,5,6,7,8,9];const weights=u.map(v=>Math.exp(eps*(v-9)/2));const total=weights.reduce((a,b)=>a+b,0),p=weights.map(v=>v/total);const expected=p.reduce((a,v,i)=>a+v*u[i],0);
 return <Widget layout="bottom" hint="La sensibilidad declarada es 1 y las utilidades son de juguete." onReset={()=>setEps(1)}
  controls={<Slider label="ε" value={eps} min={0} max={5} step={.1} onChange={setEps}/>}
  readouts={<><Readout label="Utilidad esperada" value={num(expected,2)}/><Readout label="Probabilidad del máximo" value={pct(p[9])}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'0.5rem'}}>{u.map((v,i)=><div key={v} style={{display:'grid',gridTemplateColumns:'5.5rem minmax(0,1fr) 4.5rem',gap:'0.5rem',alignItems:'center'}}><span>Utilidad {v}</span><div style={{height:'0.9rem',background:'var(--surface-2)'}}><div style={{height:'100%',width:`${p[i]*100}%`,background:'var(--viz-1)'}}/></div><span>{pct(p[i])}</span></div>)}</div>
 </Widget>;
}
