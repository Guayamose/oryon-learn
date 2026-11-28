import { useState } from 'react';
import { Widget, Slider, Readout, num } from '@/widgets/kit';
export default function JointAssociation({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
 const [gap,setGap]=useState(.5),[gate,setGate]=useState(3.84);
 const means=[1,1+gap],obs=[1.35,1+gap+.35],v=.04,rho=.875;
 const single=(z:number,m:number)=>(z-m)**2/v;
 const nn=obs.map(z=>{const d=means.map(m=>single(z,m));const i=d[0]<d[1]?0:1;return d[i]<=gate?i:-1;});
 const pairs=[[0,1],[1,0]].map(pair=>{const a=obs[0]-means[pair[0]],b=obs[1]-means[pair[1]];return {pair,d:(a*a+b*b-2*rho*a*b)/(v*(1-rho*rho)),ok:single(obs[0],means[pair[0]])<=gate&&single(obs[1],means[pair[1]])<=gate};}).filter(x=>x.ok&&x.d<=5.991).sort((a,b)=>a.d-b.d);
 const joint=pairs[0];const label=(i:number)=>i<0?(english ? 'unmatched' : 'sin pareja'):String.fromCharCode(65+i);
 const x=(a:number)=>55+a*140;
 return <Widget layout="bottom" hint={english ? "Both measurements share a positive error; joint search requires distinct pairs and uses their cross-covariance." : "Las dos medidas comparten un error positivo; la búsqueda conjunta exige parejas distintas y usa su covarianza cruzada."} onReset={()=>{setGap(.5);setGate(3.84);}}
  controls={<><Slider label={english ? "Landmark separation" : "Separación de landmarks"} value={gap} min={.2} max={1} step={.05} onChange={setGap}/><Slider label={english ? "Individual χ² gate (1D)" : "Puerta individual χ² (1D)"} value={gate} min={1} max={9} step={.1} onChange={setGate}/></>}
  readouts={<><Readout label={english ? "Nearest neighbor" : "Vecino más próximo"} value={`${label(nn[0])}, ${label(nn[1])}`}/><Readout label={english ? "Joint pair" : "Pareja conjunta"} value={joint?`${label(joint.pair[0])}, ${label(joint.pair[1])}`:(english ? 'none' : 'ninguna')}/><Readout label={english ? "Joint distance²" : "Distancia conjunta²"} value={joint?num(joint.d,2):(english ? 'not accepted' : 'no aceptada')}/></>}>
  <svg viewBox="0 0 500 210" role="img" aria-label={english ? "Two landmarks and two observations shifted by common error" : "Dos landmarks y dos observaciones desplazadas por error común"} style={{width:'100%',maxHeight:260}}>
   <rect x="30" y="35" width="440" height="125" fill="var(--surface-2)"/>
   {means.map((m,i)=><g key={i}><ellipse cx={x(m)} cy="100" rx={Math.sqrt(gate*v)*140} ry="27" fill="var(--viz-1)" fillOpacity="0.1" stroke="var(--viz-1)" strokeDasharray="4 3"/><circle cx={x(m)} cy="100" r="6" fill="var(--viz-1)"/><text x={x(m)} y="185" textAnchor="middle" fill="var(--ink)">{label(i)}</text></g>)}
   {obs.map((z,i)=><g key={i}><path d={`M ${x(z)-6} 94 l 12 12 m -12 0 l 12 -12`} stroke="var(--viz-5)" strokeWidth="3"/><text x={x(z)} y="65" textAnchor="middle" fill="var(--ink)">z{i+1}</text></g>)}
  </svg>
  <p>{english ? "Schematic ellipses: only the horizontal coordinate enters the 1D test. The true association is A, B; there is no complete alternative if the gate rejects a measurement." : "Elipses esquemáticas: solo la coordenada horizontal entra en la prueba 1D. La asociación verdadera es A, B; no existe alternativa completa si la puerta rechaza alguna medida."}</p>
 </Widget>;
}
