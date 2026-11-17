import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, LineChart, rng, num } from '@/widgets/kit';

/** Diagnóstico de umbral y estimación Pareto sobre una mezcla de cuerpo uniforme y cola Pareto. */
export default function Umbral() {
  const [u,setU]=useState(1);
  const data=useMemo(()=>{
    const random=rng(281801);
    return Array.from({length:3000},()=>random.uniform()<.8 ? random.uniform() : (1-random.uniform())**(-.4));
  },[]);
  const resultado=useMemo(()=>{
    const excess=data.filter(x=>x>u);
    const xi=excess.reduce((s,x)=>s+Math.log(x/u),0)/excess.length;
    const se=xi/Math.sqrt(excess.length);
    const q=u*(excess.length/(data.length*.001))**xi;
    const curva=Array.from({length:45},(_,i)=>{
      const threshold=.25+i*.05;
      const x=data.filter(v=>v>threshold);
      return [threshold,x.reduce((s,v)=>s+v-threshold,0)/x.length] as [number,number];
    });
    return {n:excess.length,xi,se,q,curva};
  },[data,u]);
  return <Widget layout="bottom" hint="Mueve el umbral desde el cuerpo uniforme hacia la cola Pareto. Una cola más limpia deja menos datos." onReset={()=>setU(1)}
    controls={<Slider label="Umbral u" value={u} min={.25} max={2.4} step={.05} onChange={setU} format={v=>num(v,2)} />}
    readouts={<><Readout label="Excesos" value={String(resultado.n)} /><Readout label="Índice Pareto" value={num(resultado.xi,3)} /><Readout label="Intervalo normal aproximado" value={`${num(resultado.xi-1.96*resultado.se,3)} a ${num(resultado.xi+1.96*resultado.se,3)}`} /><Readout label="VaR extrapolado 99.9 %" value={num(resultado.q,2)} /></>}>
    <p>3000 pérdidas simuladas con semilla fija: 80 % uniforme entre 0 y 1; 20 % Pareto desde 1 con índice de cola 0.4. El estimador promedia logaritmos de pérdidas sobre el umbral fijo, y el intervalo normal solo es interpretable cuando la cola Pareto es una buena aproximación y hay suficientes excesos.</p>
    <LineChart series={[{name:'Vida media residual empírica',points:resultado.curva}]} x={{label:'Umbral'}} y={{label:'Media del exceso'}} marker={u} height={250} endDots={false} />
  </Widget>;
}
