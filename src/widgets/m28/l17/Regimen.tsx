import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, LineChart, rng, num } from '@/widgets/kit';

/** Pronósticos un paso adelante en una trayectoria sintética con cambio de régimen. */
export default function Regimen({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [ventana,setVentana]=useState(80);
  const resultado=useMemo(()=>{
    const random=rng(281701), n=300, r:number[]=[], h:number[]=[.0001];
    for(let i=0;i<n;i++) {
      r.push(random.normal()*(i<150?.01:.03));
      if(i+1<n) h.push(.000002+.08*r[i]*r[i]+.9*h[i]);
    }
    const series = Array.from({ length: 4 }, () => ({ points: [] as [number, number][] }));
    const excepciones=[0,0,0];
    for(let i=ventana;i<n;i++) {
      const actual=-r[i], datos=r.slice(i-ventana,i);
      const quant=(v:number[])=>v.sort((a,b)=>a-b)[Math.ceil(.95*v.length)-1];
      const hist=quant(datos.map(x=>-x));
      const media=datos.reduce((a,b)=>a+b,0)/ventana;
      const desv=Math.sqrt(datos.reduce((a,b)=>a+(b-media)**2,0)/(ventana-1));
      const normal=-media+1.6448536269514722*desv;
      const filtrada=quant(datos.map((x,j)=>-x/Math.sqrt(h[i-ventana+j])))*Math.sqrt(h[i]);
      [hist,normal,filtrada].forEach((v,j)=>{if(actual>v) excepciones[j]++;});
      [actual,hist,normal,filtrada].forEach((v,j)=>series[j].points.push([i,v*100]));
    }
    return {series,excepciones,n:n-ventana};
  },[ventana]);
  return <Widget locale={locale} layout="bottom" hint={en ? "Change the window and watch the three thresholds respond to the regime change at period 150." : "Modifica la ventana y observa cómo se adaptan los tres umbrales después del cambio en el periodo 150."} onReset={()=>setVentana(80)}
    controls={<Slider label={en ? "Historical window" : "Ventana histórica"} value={ventana} min={40} max={120} step={10} onChange={setVentana} />}
    readouts={<><Readout label={en ? "Historical VaR exceptions" : "Excepciones histórica"} value={`${resultado.excepciones[0]} / ${resultado.n}`} /><Readout label={en ? "Normal VaR exceptions" : "Excepciones normal"} value={`${resultado.excepciones[1]} / ${resultado.n}`} /><Readout label={en ? "Filtered VaR exceptions" : "Excepciones filtrada"} value={`${resultado.excepciones[2]} / ${resultado.n}`} /></>}>
    <p>{en ? "Independent normal returns have a standard deviation of 1% before period 150 and 3% afterward. The filter uses fixed GARCH parameters and cannot observe the regime change." : "Rendimientos normales independientes con desviación 1 % antes del periodo 150 y 3 % después. El filtro usa parámetros GARCH fijados, no estimados; no conoce el cambio de régimen."}</p>
    <LineChart series={resultado.series.map((series, index) => ({ ...series, name: (en ? ['Loss', 'Historical', 'Normal', 'Filtered'] : ['Pérdida', 'Histórica', 'Normal', 'Filtrada'])[index] }))} x={{label:(en ? "Period" : "Periodo")}} y={{label:(en ? "Loss or VaR (%)" : "Pérdida o VaR (%)")}} height={260} marker={150} endDots={false} />
  </Widget>;
}
