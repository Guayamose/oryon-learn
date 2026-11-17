import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
import {normal,maxZ,psr} from '@/widgets/m28/l27/math';
export default function Mejor(){
 const [logN,setLogN]=useState(2),[years,setYears]=useState(5),[rho,setRho]=useState(.2);
 const n=Math.round(10**logN);
 const data=useMemo(()=>{
  const z=normal(4108),t=years*252,common=Array.from({length:t},()=>z()),sr:number[]=[];let best=-Infinity,path:number[]=[];
  for(let j=0;j<n;j++){
   let sum=0,sq=0,wealth=1;const curve=[1];
   for(let i=0;i<t;i++){const r=.01*(Math.sqrt(rho)*common[i]+Math.sqrt(1-rho)*z());sum+=r;sq+=r*r;wealth*=1+r;if((i+1)%21===0)curve.push(wealth)}
   const mean=sum/t,sd=Math.sqrt((sq-t*mean*mean)/(t-1)),sh=mean/sd;sr.push(sh);
   if(sh>best){best=sh;path=curve}
  }
  const avg=sr.reduce((a,b)=>a+b,0)/n,sd=n>1?Math.sqrt(sr.reduce((a,b)=>a+(b-avg)**2,0)/(n-1)):0;
  const effective=Math.max(1,1+(n-1)*(1-rho)),base=maxZ(effective)*sd;
  return {path,best,base,effective,dsr:psr(best,t,0,3,base)};
 },[n,years,rho]);
 const lo=Math.min(...data.path),hi=Math.max(...data.path),span=Math.max(hi-lo,.01);
 return <Widget layout="bottom" hint="El número efectivo es una heurística ilustrativa; el DSR no es un p-valor global." onReset={()=>{setLogN(2);setYears(5);setRho(.2)}} controls={<><Slider label="log10 del número de pruebas" min={0} max={3} step={.25} value={logN} onChange={setLogN}/><Slider label="Años de 252 días" min={1} max={10} step={1} value={years} onChange={setYears}/><Slider label="Correlación común" min={0} max={.9} step={.1} value={rho} onChange={setRho}/></>} readouts={<><Readout label="Pruebas" value={String(n)}/><Readout label="Sharpe anual de la mejor" value={num(data.best*Math.sqrt(252),2)}/><Readout label="Máximo esperado aproximado" value={num(data.base*Math.sqrt(252),2)}/><Readout label="DSR aproximado" value={num(data.dsr,3)}/></>}>
 <p>Retornos diarios normales de media cero, volatilidad 1 % y factor común de correlación seleccionada. Todas las series se generan con la misma semilla; se elige el mayor Sharpe. Sin costes ni habilidad.</p>
 <p>Capital de la ganadora, muestreado cada 21 días: mínimo {num(lo,2)}, máximo {num(hi,2)}. El número efectivo usado es la heurística 1 + (N−1)(1−ρ) = {num(data.effective,1)}; no es una estimación validada.</p>
 <svg viewBox="0 0 500 220" style={{width:'100%',maxWidth:600}} role="img" aria-label="Capital de la mejor estrategia simulada"><polyline points={data.path.map((v,i)=>r2(40+420*i/(data.path.length-1))+','+r2(190-160*(v-lo)/span)).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth="3"/></svg>
 <p>El máximo esperado usa una aproximación normal y dispersión transversal observada; el DSR usa asimetría cero y curtosis tres. Correlación y selección pueden invalidar esta aproximación; compara con la simulación conjunta del laboratorio.</p>
 </Widget>
}
