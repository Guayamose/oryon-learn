import {useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';

/** Cota de amplificación Poisson para un mecanismo puro y vecindad añadir/quitar. */
export default function Amplification(){
 const [q,setQ]=useState(.2),[eps,setEps]=useState(1);
 const amp=(rate:number,e:number)=>Math.log1p(rate*Math.expm1(e));
 const path=(e:number)=>Array.from({length:51},(_,i)=>`${i?'L':'M'} ${r2(10+280*i/50)} ${r2(130-120*amp(i/50,e)/4)}`).join(' ');
 return <Widget layout="bottom" hint="La aproximación qε es local para ε pequeño; usa la fórmula completa para valores grandes." onReset={()=>{setQ(.2);setEps(1);}}
  controls={<><Slider label="Probabilidad de inclusión q" value={q} min={0} max={1} step={.05} onChange={setQ}/><Slider label="ε del mecanismo puro" value={eps} min={.1} max={4} step={.1} onChange={setEps}/></>}
  readouts={<><Readout label="ε amplificado" value={num(amp(q,eps),3)}/><Readout label="Aproximación qε" value={num(q*eps,3)}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'.5rem'}}><div>Cota ε′ = ln(1 + q(e^ε − 1)) para inclusión Poisson y vecindad añadir/quitar. No es la fórmula RDP del gaussiano submuestreado.</div>
  <svg viewBox="0 0 300 145" role="img" aria-label="Cota de privacidad amplificada en función de la inclusión" style={{width:'100%',maxWidth:'36rem'}}><line x1="10" y1="130" x2="290" y2="130" stroke="var(--ink-2)"/><line x1="10" y1="10" x2="10" y2="130" stroke="var(--ink-2)"/>{[.5,1,2,4].map((e,i)=><path key={e} d={path(e)} fill="none" stroke={`var(--viz-${i+1})`} strokeWidth="2"/>)}<line x1={r2(10+280*q)} y1="10" x2={r2(10+280*q)} y2="130" stroke="var(--ink-2)" strokeDasharray="3 3"/></svg>
  <div>Horizontal: q de 0 a 1. Vertical: ε′ de 0 a 4. Curvas para ε = 0,5, 1, 2 y 4; la línea discontinua marca q elegido.</div></div>
 </Widget>;
}
