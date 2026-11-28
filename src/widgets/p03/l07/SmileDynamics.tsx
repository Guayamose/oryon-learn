import { useMemo,useState } from 'react';
import { Widget,Slider,Readout,Legend,Plot,Curve,PointMark,num,type Vec2 } from '@/widgets/kit';
import { localData } from './local-data';
import type {Locale} from '@/lib/i18n';

const alpha0=1.90104597, beta=.5, rho=-.78735368, nu=.29294993, F0=100;
const strikes=[85,90,95,100,105,110,115];
function vol(F:number,K:number,alpha:number){
 const q=1-beta, ell=Math.log(F/K), A=(F*K)**(q/2), z=nu/alpha*A*ell;
 const root=Math.sqrt(1-2*rho*z+z*z), x=Math.log((root+z-rho)/(1-rho));
 const ratio=Math.abs(z)<1e-5?1-rho*z/2+(2-3*rho*rho)*z*z/12:z/x;
 const correction=q*q*alpha*alpha/(24*A*A)+rho*beta*nu*alpha/(4*A)+(2-3*rho*rho)*nu*nu/24;
 return alpha/(A*(1+q*q*ell*ell/24+q**4*ell**4/1920))*ratio*(1+correction);
}
const cdf=(x:number)=>{const s=x<0?-1:1,z=Math.abs(x)/Math.SQRT2,t=1/(1+.3275911*z);const e=1-((((((1.061405429*t-1.453152027)*t)+1.421413741)*t-.284496736)*t+.254829592)*t)*Math.exp(-z*z);return (1+s*e)/2};
function call(F:number,K:number,s:number){const d1=Math.log(F/K)/s+s/2;return F*cdf(d1)-K*cdf(d1-s)}
const ref=(K:number)=>vol(F0,K,alpha0);
const stickyDelta=(F:number,K:number)=>ref(K*F0/F);
const alpha=(F:number)=>alpha0+rho*nu*(F**(1-beta)-F0**(1-beta))/(1-beta);
const sabr=(F:number,K:number)=>vol(F,K,alpha(F));
function derivative(f:(F:number)=>number,F:number){const h=.01;return (f(F+h)-f(F-h))/(2*h)}

/** Escenarios de sonrisa y deltas, con proyección local medida por simulación. */
export default function SmileDynamics({locale='es'}:{locale?:Locale}){
 const english=locale==='en';
 const [F,setF]=useState(100);const data=localData.find(r=>r.F===F)!;
 const out=useMemo(()=>{
  const strike:Vec2[]=[],delta:Vec2[]=[],sabrLine:Vec2[]=[];
  for(let i=0;i<=30;i++){const K=85+i;strike.push([K,ref(K)]);delta.push([K,stickyDelta(F,K)]);sabrLine.push([K,sabr(F,K)]);}
  const local:Vec2[]=strikes.map((K,i)=>[K,data.vols[i]]);
  const all=[...strike,...delta,...sabrLine,...local].map(x=>x[1]);const lo=Math.min(...all),hi=Math.max(...all),margin=Math.max(.01,(hi-lo)*.15);
  return {strike,delta,sabrLine,local,domain:[Math.max(0,lo-margin),hi+margin] as [number,number],
   dStrike:derivative(f=>call(f,100,ref(100)),F),dDelta:derivative(f=>call(f,100,stickyDelta(f,100)),F),
   dSabr:derivative(f=>call(f,100,sabr(f,100)),F)};
 },[F,data]);
 return <Widget layout="bottom" hint={english?'Move spot and compare IVs and delta of the K = 100 call. Local points come from 100,000 paths; the largest approximate IV standard error on the grid is shown.':'Mueve el spot y compara las IV y la delta de la call K = 100. Los puntos locales proceden de 100000 trayectorias; se indica el mayor error estándar aproximado de IV en la malla.'} onReset={()=>setF(100)}
  controls={<Slider label={english?'Spot and forward':'Spot y forward'} min={90} max={110} step={5} value={F} onChange={setF} format={v=>num(v,0)}/>}
  readouts={<><Readout label={english?'Sticky-strike delta':'Delta sticky strike'} value={num(out.dStrike,4)}/><Readout label={english?'Sticky-delta delta':'Delta sticky delta'} value={num(out.dDelta,4)}/><Readout label={english?'Modified SABR delta':'Delta SABR modificada'} value={num(out.dSabr,4)}/><Readout label={english?'Local delta':'Delta local'} value={num(data.delta,4)}/><Readout label={english?'Local delta SE':'SE delta local'} value={num(data.deltaSE,4)}/><Readout label={english?'Maximum approximate local IV SE':'Máximo SE IV local aprox.'} value={num(Math.max(...data.ivse),4)}/></>}>
  <Legend items={[{label:'Sticky strike',color:'var(--viz-1)',kind:'line'},{label:'Sticky delta',color:'var(--viz-2)',kind:'line'},{label:'SABR',color:'var(--viz-3)',kind:'line'},{label:'Local (Monte Carlo)',color:'var(--viz-7)',kind:'line'}]}/>
  <Plot x={[85,115]} y={out.domain} equal={false} height={280} margin={{left:45,bottom:30}} xLabel="K" yLabel="IV" ariaLabel={english?'Smiles under four dynamics':'Sonrisas bajo cuatro dinámicas'}>
   <Curve points={out.strike} color="var(--viz-1)"/><Curve points={out.delta} color="var(--viz-2)"/><Curve points={out.sabrLine} color="var(--viz-3)"/><Curve points={out.local} color="var(--viz-7)"/>
   {out.local.map(([x,y])=><PointMark key={x} at={[x,y]} color="var(--viz-7)" r={3}/>)}
  </Plot>
 </Widget>;
}
