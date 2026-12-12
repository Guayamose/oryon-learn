import type { Locale } from '@/lib/i18n';
import { useEffect, useState } from 'react';
import { Widget, Plot, Curve, Segmented, Slider, Readout, num, type Vec2 } from '@/widgets/kit';
import { call, delta, rng } from './math';

type Market='normal'|'jump'|'student';
function experiment(n:number,market:Market,cost:number){
  const random=rng(281210+n),count=10000,dt=1/n,sigma=.2,K=100,values:number[]=[];
  for(let path=0;path<count;path++){
    let S=100,h=delta(S,K,0,sigma,1),cash=call(S,K,0,0,sigma,1)-h*S-cost*Math.abs(h)*S;
    for(let i=0;i<n;i++){
      let z=random.normal();if(market==='student'){let chi=0;for(let j=0;j<5;j++){const a=random.normal();chi+=a*a;}z*=Math.sqrt(3/chi);}
      let jump=0;if(market==='jump'&&random.uniform()<.5*dt)jump=random.uniform()<.5?-.15:.15;
      const correction=market==='jump'?Math.log(1+.5*dt*(Math.cosh(.15)-1)):0;
      S*=Math.exp(-.5*sigma*sigma*dt+sigma*Math.sqrt(dt)*z+jump-correction);
      const next=i===n-1?0:delta(S,K,0,sigma,1-(i+1)*dt);
      cash-=(next-h)*S+cost*Math.abs(next-h)*S;h=next;
    }
    values.push(cash-Math.max(S-K,0));
  }
  const mean=values.reduce((a,b)=>a+b,0)/count,sd=Math.sqrt(values.reduce((a,b)=>a+(b-mean)**2,0)/(count-1));
  const bins=Array(60).fill(0),width=.5;let excluded=0;for(const v of values){const i=Math.floor((v+15)/width);if(i>=0&&i<60)bins[i]++;else excluded++;}
  return {mean,sd,rmse:Math.sqrt(values.reduce((a,b)=>a+b*b,0)/count),excluded,curve:bins.map((x,i)=>[-15+(i+.5)*width,x/(count*width)] as Vec2)};
}
export default function HedgeDistribution({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [market,setMarket]=useState<Market>('normal'),[bp,setBp]=useState(0);
  const [d,setD]=useState<ReturnType<typeof experiment>[]|null>(null);
  useEffect(()=>{setD(null);const timer=setTimeout(()=>setD([252,52,12].map(n=>experiment(n,market,bp/10000))),0);return ()=>clearTimeout(timer);},[market,bp]);
  const max=Math.max(.1,...(d??[]).flatMap(x=>x.curve.map(p=>p[1])));
  return <Widget locale={locale} layout="bottom" hint={en ? "Uses 10,000 paths per frequency with fixed seeds. Values outside [−15,15] still count in the statistics and are omitted from the chart. Trading costs apply to each trade, including opening and closing." : "10 000 trayectorias por frecuencia, semillas fijas; se excluyen de la gráfica valores fuera de [−15,15], no de las estadísticas. Coste por operación, incluida apertura y cierre."} onReset={()=>{setMarket('normal');setBp(0);}}
    controls={<><Segmented label={en ? "Innovations" : "Innovaciones"} value={market} onChange={setMarket} options={[{value:'normal',label:'Normal'},{value:'jump',label:(en ? "Jumps" : "Saltos")},{value:'student',label:'Student t₅'}]}/><Slider label={en ? "Trading cost per trade (bp)" : "Coste por operación (pb)"} value={bp} min={0} max={20} step={5} onChange={setBp}/></>}
    readouts={d?<><Readout label={en ? "Daily: mean / standard deviation" : "Diaria: media / desviación"} value={`${num(d[0].mean,2)} / ${num(d[0].sd,2)}`}/><Readout label={en ? "Weekly: mean / standard deviation" : "Semanal: media / desviación"} value={`${num(d[1].mean,2)} / ${num(d[1].sd,2)}`}/><Readout label={en ? "Monthly: mean / standard deviation" : "Mensual: media / desviación"} value={`${num(d[2].mean,2)} / ${num(d[2].sd,2)}`}/><Readout label={en ? "RMSE daily / weekly / monthly" : "RMSE diario / semanal / mensual"} value={d.map(x=>num(x.rmse,2)).join(' / ')}/><Readout label={en ? "Outside chart (daily / weekly / monthly)" : "Fuera de gráfica (diaria/semanal/mensual)"} value={d.map(x=>x.excluded).join(' / ')}/></>:<Readout label={en ? "Simulation" : "Simulación"} value={en ? "Calculating 30,000 paths" : "Calculando 30 000 trayectorias"}/>}>
    <div style={{display:'flex',flexWrap:'wrap',gap:'0.4rem 1rem',fontSize:'var(--text-sm)'}}>{[en?'Daily: 252':'Diaria: 252',en?'Weekly: 52':'Semanal: 52',en?'Monthly: 12':'Mensual: 12'].map((label,i)=><span key={label} style={{display:'inline-flex',alignItems:'center',gap:4}}><svg width="34" height="12" aria-hidden="true"><line x1="1" x2="33" y1="6" y2="6" stroke={['var(--viz-1)','var(--viz-2)','var(--viz-5)'][i]} strokeWidth="2" strokeDasharray={[undefined,'7 3','2 3'][i]}/></svg>{label}</span>)}</div>
    <Plot x={[-20,16]} y={[-.03,1.2*max]} equal={false} height={280} xLabel={en ? "Short-call P&L" : "P&L de call vendida"} yLabel={en ? "Density" : "Densidad"} ariaLabel={en ? "Hedging-error distribution" : "Distribución de error de cobertura"}>{d?.map((series,i)=><g key={i} strokeDasharray={[undefined,'7 3','2 3'][i]}><Curve points={series.curve} color={['var(--viz-1)','var(--viz-2)','var(--viz-5)'][i]} width={2}/></g>)}</Plot>
  </Widget>;
}
