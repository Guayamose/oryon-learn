import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, LineChart, rng, num } from '@/widgets/kit';

const phi=(x:number)=>Math.exp(-x*x/2)/Math.sqrt(2*Math.PI);
function cdf(x:number) {
  const a=Math.abs(x),t=1/(1+.2316419*a);
  const c=phi(a)*t*(.319381530+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));
  return x>=0?1-c:c;
}
function call(s:number,k:number,t:number,sigma:number) {
  if(t<=0) return Math.max(s-k,0);
  const d1=(Math.log(s/k)+sigma*sigma*t/2)/(sigma*Math.sqrt(t));
  return s*cdf(d1)-k*cdf(d1-sigma*Math.sqrt(t));
}

/** Compara pérdidas de una cartera corta en calls por repricing y delta-gamma. */
export default function Opciones({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [dias,setDias]=useState(10),[cantidad,setCantidad]=useState(1);
  const result=useMemo(()=>{
    const s=100,k=100,sigma=.3,t=dias/252,dt=1/252;
    const d1=sigma*Math.sqrt(t)/2,delta=cdf(d1),gamma=phi(d1)/(s*sigma*Math.sqrt(t));
    const actual=call(s,k,t,sigma), random=rng(281702);
    const full:number[]=[],approx:number[]=[];
    for(let i=0;i<4000;i++) {
      const nuevo=s*Math.exp(-sigma*sigma*dt/2+sigma*Math.sqrt(dt)*random.normal()), ds=nuevo-s;
      full.push(cantidad*(call(nuevo,k,t-dt,sigma)-actual));
      approx.push(cantidad*(delta*ds+.5*gamma*ds*ds));
    }
    const min=Math.min(...full,...approx),max=Math.max(...full,...approx),width=(max-min)/40;
    const series=[full,approx].map((values,j)=>{
      const bins=Array<number>(40).fill(0);
      for(const v of values) bins[Math.min(39,Math.floor((v-min)/width))]++;
      return {points:bins.map((count,i)=>[min+(i+.5)*width,count/values.length] as [number,number])};
    });
    const quant=(a:number[])=>[...a].sort((x,y)=>x-y)[Math.ceil(.99*a.length)-1];
    return {series,full:quant(full),approx:quant(approx)};
  },[dias,cantidad]);
  return <Widget locale={locale} layout="bottom" hint={en ? "Bring maturity closer and compare VaR for the short portfolio. The approximation omits time decay." : "Acerca el vencimiento y compara el VaR de la cartera corta. La aproximación omite el paso del tiempo."} onReset={()=>{setDias(10);setCantidad(1);}}
    controls={<><Slider label={en ? "Days to maturity" : "Días hasta vencimiento"} value={dias} min={2} max={40} step={1} onChange={setDias} /><Slider label={en ? "Number of short calls" : "Número de calls cortas"} value={cantidad} min={1} max={5} step={1} onChange={setCantidad} /></>}
    readouts={<><Readout label={en ? "99% VaR from repricing" : "VaR 99 % revaloración"} value={num(result.full,3)} /><Readout label={en ? "99% delta–gamma VaR" : "VaR 99 % delta-gamma"} value={num(result.approx,3)} /></>}>
    <p>{en ? "Black–Scholes with S = K = 100, zero interest and dividends, 30% annual volatility, and a one-day horizon. The 4,000 lognormal scenarios use a fixed seed. The histogram shows the fraction in each bin. The short-position loss is the change in the call price." : "Black-Scholes con S = K = 100, tasa y dividendos nulos, volatilidad 30 % anual y un día de horizonte. Escenarios lognormales con semilla fija; el histograma muestra fracciones de 4000 escenarios. La pérdida de la posición corta es el cambio de precio de la call."}</p>
    <LineChart series={result.series.map((series, index) => ({ ...series, name: index ? 'Delta-gamma' : en ? 'Repricing' : 'Revaloración' }))} x={{label:(en ? "Loss" : "Pérdida")}} y={{label:(en ? "Fraction per bin" : "Fracción por intervalo")}} height={260} endDots={false} />
  </Widget>;
}
