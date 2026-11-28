import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Plot, Curve, Callout, num, type Vec2 } from '@/widgets/kit';
import { cosPricer, implied, type Params } from './heston';
import type {Locale} from '@/lib/i18n';

const INITIAL:Params={v0:.04,theta:.04,kappa:1.5,xi:.3,rho:-.7};
function bounds(points:Vec2[]):[number,number]{
 const values=points.map(x=>x[1]).filter(Number.isFinite);if(!values.length)return [0,.6];
 const lo=Math.min(...values),hi=Math.max(...values),pad=Math.max(.03,(hi-lo)*.2);
 return [Math.max(0,lo-pad),hi+pad];
}
/** Calcula precios COS y los invierte a volatilidades Black al cambiar Heston. */
export default function HestonSmile({locale='es'}:{locale?:Locale}){
 const english=locale==='en';
 const [p,setP]=useState<Params>(INITIAL);
 const curves=useMemo(()=>{
  const smile:Vec2[]=[],atm:Vec2[]=[];let omitted=0;
  const pair=(T:number)=>[cosPricer(T,p,256,3),cosPricer(T,p,512,3)] as const;
  const checked=(K:number,T:number,coarse:(K:number)=>number,fine:(K:number)=>number)=>{
   const c=implied(K,T,coarse(K)),f=implied(K,T,fine(K));
   if(!Number.isFinite(c)||!Number.isFinite(f)||Math.abs(c-f)>.001){omitted++;return NaN;}
   return f;
  };
  const [coarse,fine]=pair(1);
  for(let i=0;i<=32;i++){const k=-.3+i*.6/32,K=100*Math.exp(k);smile.push([k,checked(K,1,coarse,fine)]);}
  for(let i=0;i<=18;i++){const T=.2+i*.1,[c,f]=pair(T);atm.push([T,checked(100,T,c,f)]);}
  return {smile,atm,omitted};
 },[p]);
 const set=(key:keyof Params,v:number)=>setP(q=>({...q,[key]:v}));
 return <Widget layout="bottom" hint={english?'Change one parameter at a time. COS with 256 and 512 terms is compared; points are omitted if their IVs differ by more than 0.001 or an inversion fails. This finite test does not certify the tail. Feller describes the variance boundary.':'Cambia un parámetro cada vez. Se compara COS con 256 y 512 términos; se omiten puntos si sus IV difieren más de 0.001 o una inversión falla. Esta prueba finita no certifica la cola. Feller describe la frontera de varianza.'} onReset={()=>setP(INITIAL)}
  controls={<>
   <Slider label={english?'Initial variance v₀':'Varianza inicial v₀'} min={.01} max={.12} step={.005} value={p.v0} onChange={v=>set('v0',v)} format={v=>num(v,3)}/>
   <Slider label={english?'Level θ':'Nivel θ'} min={.01} max={.12} step={.005} value={p.theta} onChange={v=>set('theta',v)} format={v=>num(v,3)}/>
   <Slider label={english?'Reversion κ':'Reversión κ'} min={.5} max={3} step={.1} value={p.kappa} onChange={v=>set('kappa',v)} format={v=>num(v,2)}/>
   <Slider label={english?'Variance volatility ξ':'Volatilidad de varianza ξ'} min={.15} max={.9} step={.05} value={p.xi} onChange={v=>set('xi',v)} format={v=>num(v,2)}/>
   <Slider label={english?'Correlation ρ':'Correlación ρ'} min={-.85} max={.85} step={.05} value={p.rho} onChange={v=>set('rho',v)} format={v=>num(v,2)}/>
  </>}
  readouts={<><Readout label="2κθ" value={num(2*p.kappa*p.theta,4)}/><Readout label="ξ²" value={num(p.xi*p.xi,4)}/><Readout label={english?'Omitted points':'Puntos omitidos'} value={String(curves.omitted)}/>{2*p.kappa*p.theta>=p.xi*p.xi?<Callout tone="good">{english?'Feller satisfied.':'Feller satisfecha.'}</Callout>:<Callout tone="warn">{english?'Feller not satisfied: zero may be reachable.':'Feller no satisfecha: cero puede ser alcanzable.'}</Callout>}{curves.omitted>0&&<Callout tone="warn">{english?'Some points fail the resolution check.':'Algunos puntos no pasan el control de resolución.'}</Callout>}</>}>
  <strong>{english?'Smile at T = 1':'Sonrisa a T = 1'}</strong>
  <div style={{marginBottom:'1.25rem'}}><Plot x={[-.3,.3]} y={bounds(curves.smile)} equal={false} height={200} margin={{left:42,bottom:30}} xLabel="k" yLabel="IV" ariaLabel={english?'Heston smile':'Sonrisa Heston'}><Curve points={curves.smile}/></Plot></div>
  <strong>{english?'ATM term structure':'Estructura ATM'}</strong>
  <Plot x={[.2,2]} y={bounds(curves.atm)} equal={false} height={200} margin={{left:42,bottom:30}} xLabel="T" yLabel="IV ATM" ariaLabel={english?'At-the-money Heston volatility':'Volatilidad Heston en el dinero'}><Curve points={curves.atm}/></Plot>
 </Widget>;
}
