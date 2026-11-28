import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Slider, Readout, Legend, num, type Vec2 } from '@/widgets/kit';
import { call, delta } from './math';

function normals(){
  let state=281101; const out:number[]=[];
  const uniform=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0; return (state+.5)/4294967296;};
  for(let i=0;i<128;i++){const u=uniform(),v=uniform(),a=Math.sqrt(-2*Math.log(u));out.push(a*Math.cos(2*Math.PI*v),a*Math.sin(2*Math.PI*v));}
  return out;
}
const increments=normals();
export default function DynamicHedge({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [power,setPower]=useState(5),[mu,setMu]=useState(.08),n=2**power,r=.03,sigma=.25,K=100;
  const data=useMemo(()=>{
    const dt=1/n, group=256/n, S:Vec2[]=[[0,100]], C:Vec2[]=[[0,call(100,K,r,0,sigma,1)]], err:Vec2[]=[[0,0]];
    let s=100,wealth=call(s,K,r,0,sigma,1);
    for(let i=0;i<n;i++){
      const h=delta(s,K,r,sigma,1-i*dt), bond=wealth-h*s;
      let z=0;for(let j=0;j<group;j++)z+=increments[i*group+j]/Math.sqrt(group);
      s*=Math.exp((mu-.5*sigma*sigma)*dt+sigma*Math.sqrt(dt)*z);wealth=h*s+bond*Math.exp(r*dt);
      const t=(i+1)*dt,c=call(s,K,r,0,sigma,1-t);S.push([t,s]);C.push([t,c]);err.push([t,wealth-c]);
    }
    const all=[...S,...C].map(x=>x[1]), maxerr=Math.max(1,...err.map(x=>Math.abs(x[1])));return {S,C,err,last:wealth-Math.max(s-K,0),lo:Math.min(-5,...all)-5,hi:Math.max(...all)+5,maxerr};
  },[n,mu]);
  return <Widget locale={locale} layout="bottom" hint={en ? "The self-financing portfolio starts at the call price. Hedging error is the portfolio value minus the option value and can rise for a particular path as you refine the grid." : "La cartera autofinanciada parte del precio de la call. El error es cartera menos opción; una trayectoria concreta no tiene por qué mejorar monótonamente al refinar la malla."} onReset={()=>{setPower(5);setMu(.08);}} controls={<><Slider label={en ? "Step-count exponent (2^k)" : "Potencia de pasos (2^k)"} value={power} min={3} max={8} step={1} onChange={setPower}/><Slider label={en ? "Physical drift μ" : "Deriva física μ"} value={mu} min={-.1} max={.3} step={.01} onChange={setMu}/></>} readouts={<><Readout label={en ? "Steps" : "Pasos"} value={String(n)}/><Readout label={en ? "Initial price" : "Precio inicial"} value={num(call(100,K,r,0,sigma,1),4)}/><Readout label={en ? "Terminal error" : "Error final"} value={num(data.last,4)}/></>}>
    <Legend items={[{label:(en ? "Underlying" : "Subyacente"),color:'var(--viz-1)',kind:'line'},{label:'Call',color:'var(--viz-2)',kind:'line'},{label:(en ? "Portfolio minus call" : "Cartera menos call"),color:'var(--viz-5)',kind:'line'}]}/>
    <Plot x={[-.05,1.05]} y={[data.lo,data.hi]} equal={false} height={220} xLabel={en ? "Time" : "Tiempo"} yLabel={en ? "Value" : "Valor"} ariaLabel={en ? "Underlying and option" : "Subyacente y opción"}><Curve points={data.S} color="var(--viz-1)"/><Curve points={data.C} color="var(--viz-2)"/></Plot>
    <Plot x={[-.05,1.05]} y={[-1.3*data.maxerr,1.3*data.maxerr]} equal={false} height={160} xLabel={en ? "Time" : "Tiempo"} yLabel="Error" ariaLabel={en ? "Hedging error on an expanded scale" : "Error de cobertura en escala ampliada"}><Curve points={data.err} color="var(--viz-5)" width={2}/></Plot>
  </Widget>;
}
