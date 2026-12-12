import { useMemo, useState } from 'react';
import { Widget, LineChart, Slider, Readout, rng, num } from '@/widgets/kit';

/** NEES y NIS medios de 30 filtros escalares con ruido conocido y supuestos variables. */
export default function ConsistencyMeter({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [q,setQ]=useState(1),[r,setR]=useState(1);
  const data=useMemo(()=>{
    const gen=rng(31), T=60, M=30, nees=Array(T).fill(0), nis=Array(T).fill(0);
    for(let j=0;j<M;j++) {
      let x=gen.normal(0,1), mean=0, P=1;
      for(let k=0;k<T;k++) {
        x+=gen.normal(0,Math.sqrt(0.05));
        const z=x+gen.normal(0,Math.sqrt(0.5));
        const pred=P+q*0.05,S=pred+r*0.5,innovation=z-mean,K=pred/S;
        nis[k]+=innovation*innovation/S/M;
        mean+=K*innovation;P=(1-K)*pred;
        nees[k]+=(x-mean)**2/P/M;
      }
    }
    const pair=(xs:number[]):[number,number][]=>xs.map((y,x)=>[x+1,y]);
    return {nees:pair(nees),nis:pair(nis),max:Math.max(2,...nees,...nis)};
  },[q,r]);
  const lower=0.55969241,upper=1.56597474;
  return <Widget layout="bottom" hint={english ? "Change assumed variances. Bands are for the correct model and 30 independent simulations at each instant." : "Cambia las varianzas asumidas. Las bandas son para el modelo correcto y 30 simulaciones independientes en cada instante."} onReset={()=>{setQ(1);setR(1);}}
    controls={<><Slider label={english ? "Assumed Q factor" : "Factor supuesto de Q"} value={q} min={0.2} max={3} step={0.1} onChange={setQ}/><Slider label={english ? "Assumed R factor" : "Factor supuesto de R"} value={r} min={0.2} max={3} step={0.1} onChange={setR}/></>}
    readouts={<><Readout label={english ? "Final mean NEES" : "NEES medio final"} value={num(data.nees[59][1],2)}/><Readout label={english ? "Final mean NIS" : "NIS medio final"} value={num(data.nis[59][1],2)}/></>}>
    <p>{english ? "Mean NEES; dashed lines are the 95% limits." : "NEES medio; las líneas discontinuas son los límites del 95 %."}</p>
    <LineChart height={240} x={{label:(english ? "Time step" : "Instante"),domain:[1,60]}} y={{label:'NEES',domain:[0,Math.ceil(data.max*1.1)]}} series={[
      {name:'NEES',points:data.nees,color:'var(--viz-1)'},
      {name:(english ? "95% lower limit" : "Límite inferior 95 %"),points:[[1,lower],[60,lower]],color:'var(--ink-2)',dashed:true},
      {name:(english ? "95% upper limit" : "Límite superior 95 %"),points:[[1,upper],[60,upper]],color:'var(--ink-2)',dashed:true},
    ]}/>
    <p>{english ? "Mean NIS; the vertical scale is the same as above." : "NIS medio; la escala vertical es la misma que arriba."}</p>
    <LineChart height={240} x={{label:(english ? "Time step" : "Instante"),domain:[1,60]}} y={{label:'NIS',domain:[0,Math.ceil(data.max*1.1)]}} series={[
      {name:'NIS',points:data.nis,color:'var(--viz-5)'},
      {name:(english ? "95% lower limit" : "Límite inferior 95 %"),points:[[1,lower],[60,lower]],color:'var(--ink-2)',dashed:true},
      {name:(english ? "95% upper limit" : "Límite superior 95 %"),points:[[1,upper],[60,upper]],color:'var(--ink-2)',dashed:true},
    ]}/>
  </Widget>;
}
