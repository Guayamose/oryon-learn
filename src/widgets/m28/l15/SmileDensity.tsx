import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Segment, Slider, Readout, Callout, Legend, num, type Vec2 } from '@/widgets/kit';
import { svi,gfun,density,bsTotal } from './math';
export default function SmileDensity(){
 const [b,setB]=useState(.12),[rho,setRho]=useState(-.4),[s,setS]=useState(.2);
 const data=useMemo(()=>{
  const p={a:.025,b,rho,m:0,s},smile:Vec2[]=[],den:Vec2[]=[];let min=Infinity,Kmin=100;
  for(let i=0;i<=160;i++){const K=60+i*.5,k=Math.log(K/100),x=svi(k,p),g=gfun(k,x.w,x.wk,x.wkk);smile.push([K,Math.sqrt(x.w)]);den.push([K,density(k,x.w,x.wk,x.wkk)]);if(g<min){min=g;Kmin=K;}}
  const butterfly=bsTotal(Kmin-1,svi(Math.log((Kmin-1)/100),p).w)-2*bsTotal(Kmin,svi(Math.log(Kmin/100),p).w)+bsTotal(Kmin+1,svi(Math.log((Kmin+1)/100),p).w);
  const ys=den.map(p=>p[1]),lo=Math.min(0,...ys)-.002,hi=Math.max(...ys)+.003;
  return {smile,den,min,Kmin,butterfly,lo,hi};
 },[b,rho,s]);
 return <Widget layout="bottom" hint="r = q = 0, T = 1. El diagnóstico y la mariposa se calculan en la cuadrícula mostrada; ausencia de violaciones en ella no prueba ausencia global." onReset={()=>{setB(.12);setRho(-.4);setS(.2);}}
  controls={<><Slider label="Pendiente b" value={b} min={.02} max={.8} step={.02} onChange={setB}/><Slider label="Asimetría ρ" value={rho} min={-.9} max={.9} step={.1} onChange={setRho}/><Slider label="Curvatura s" value={s} min={.05} max={.4} step={.05} onChange={setS}/></>}
  readouts={<><Readout label="Mínimo g en rejilla" value={num(data.min,3)}/><Readout label="Strike del mínimo" value={num(data.Kmin,1)}/><Readout label="Coste mariposa de ancho 1" value={num(data.butterfly,5)}/>{data.butterfly<0&&<Callout tone="warn">Coste negativo para un pago mariposa no negativo: violación discreta.</Callout>}</>}>
  <Legend items={[{label:'Volatilidad implícita',color:'var(--viz-1)',kind:'line'},{label:'Densidad implicada',color:'var(--viz-2)',kind:'line'}]}/>
  <Plot x={[55,145]} y={[0,1.2*Math.max(...data.smile.map(x=>x[1]))]} margin={{left:48,right:12,bottom:24,top:10}} equal={false} height={180} xLabel="Strike K" yLabel="σ implícita" ariaLabel="Sonrisa implícita"><Curve points={data.smile} color="var(--viz-1)"/></Plot>
  <Plot x={[55,145]} y={[data.lo,data.hi]} margin={{left:48,right:12,bottom:24,top:10}} equal={false} height={180} xLabel="Strike K" yLabel="Densidad" ariaLabel="Densidad y mariposa"><Segment from={[60,0]} to={[140,0]} color="var(--ink-3)" dashed/><Curve points={data.den} color="var(--viz-2)"/></Plot>
 </Widget>;
}
