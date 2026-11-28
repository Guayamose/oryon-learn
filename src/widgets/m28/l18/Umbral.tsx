import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, LineChart, rng, num } from '@/widgets/kit';

/** Diagnóstico de umbral y estimación Pareto sobre una mezcla de cuerpo uniforme y cola Pareto. */
export default function Umbral({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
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
  return <Widget locale={locale} layout="bottom" hint={en ? "Move the threshold from the uniform body into the Pareto tail. A purer tail leaves fewer observations." : "Mueve el umbral desde el cuerpo uniforme hacia la cola Pareto. Una cola más limpia deja menos datos."} onReset={()=>setU(1)}
    controls={<Slider label={en ? "Threshold u" : "Umbral u"} value={u} min={.25} max={2.4} step={.05} onChange={setU} format={v=>num(v,2)} />}
    readouts={<><Readout label={en ? "Exceedances" : "Excesos"} value={String(resultado.n)} /><Readout label={en ? "Pareto tail index" : "Índice Pareto"} value={num(resultado.xi,3)} /><Readout label={en ? "Approximate normal interval" : "Intervalo normal aproximado"} value={`${num(resultado.xi-1.96*resultado.se,3)} ${en ? 'to' : 'a'} ${num(resultado.xi+1.96*resultado.se,3)}`} /><Readout label={en ? "99.9% extrapolated VaR" : "VaR extrapolado 99.9 %"} value={num(resultado.q,2)} /></>}>
    <p>{en ? "The 3,000 simulated losses use a fixed seed. The mixture is 80% uniform between 0 and 1, and 20% Pareto above 1 with tail index 0.4. The estimator averages log losses relative to a fixed threshold. The normal interval is meaningful when the Pareto approximation is good and there are enough exceedances." : "3000 pérdidas simuladas con semilla fija: 80 % uniforme entre 0 y 1; 20 % Pareto desde 1 con índice de cola 0.4. El estimador promedia logaritmos de pérdidas sobre el umbral fijo, y el intervalo normal solo es interpretable cuando la cola Pareto es una buena aproximación y hay suficientes excesos."}</p>
    <LineChart series={[{name:(en ? "Empirical mean residual life" : "Vida media residual empírica"),points:resultado.curva}]} x={{label:(en ? "Threshold" : "Umbral")}} y={{label:(en ? "Mean excess" : "Media del exceso")}} marker={u} height={250} endDots={false} />
  </Widget>;
}
