import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Plot, Curve, Slider, Select, Readout, Legend, num, type Vec2 } from '@/widgets/kit';
type Preset='straddle'|'butterfly'|'forward'|'custom';

/** Pagos terminales de opciones y subyacente sin primas ni costes iniciales. */
export default function PayoffLego({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [preset,setPreset]=useState<Preset>('straddle');
  const [strike,setStrike]=useState(100);
  const [c80,setC80]=useState(0),[c100,setC100]=useState(1),[c120,setC120]=useState(0),[p100,setP100]=useState(1),[stock,setStock]=useState(0),[bond,setBond]=useState(0);
  const choose=(v:Preset)=>{setPreset(v);if(v==='straddle'){setC80(0);setC100(1);setC120(0);setP100(1);setStock(0);setBond(0);}if(v==='butterfly'){setC80(1);setC100(-2);setC120(1);setP100(0);setStock(0);setBond(0);}if(v==='forward'){setC80(0);setC100(1);setC120(0);setP100(-1);setStock(0);setBond(0);}};
  const edit=(setter:(v:number)=>void)=>(v:number)=>{setter(v);setPreset('custom');};
  const payoff=(s:number)=>c80*Math.max(s-(strike-20),0)+c100*Math.max(s-strike,0)+c120*Math.max(s-(strike+20),0)+p100*Math.max(strike-s,0)+stock*s+bond;
  const points=Array.from({length:101},(_,i)=>[i*2,payoff(i*2)] as Vec2), bound=Math.max(30,...points.map(p=>Math.abs(p[1])))*1.1;
  return <Widget locale={locale} layout="bottom" hint={en ? "Combine positions or choose a preset. The chart shows the terminal payoff, before deducting premiums and financing costs." : "Combina posiciones o elige un reto. Solo se muestra el pago final, no el beneficio que incluiría primas y financiación."} onReset={()=>{setStrike(100);choose('straddle');}}
    controls={<><Select label={en ? "Strategy" : "Estrategia"} value={preset} onChange={choose} options={[{value:'straddle',label:'Straddle'},{value:'butterfly',label:(en ? "Butterfly" : "Mariposa")},{value:'forward',label:(en ? "Synthetic forward" : "Forward sintético")},{value:'custom',label:(en ? "Custom" : "Personalizada")}]}/><Slider label={en ? "Middle strike" : "Strike central"} value={strike} min={60} max={140} step={5} onChange={setStrike}/><Slider label={`Calls K ${strike-20}`} value={c80} min={-2} max={2} step={1} onChange={edit(setC80)}/><Slider label={`Calls K ${strike}`} value={c100} min={-2} max={2} step={1} onChange={edit(setC100)}/><Slider label={`Calls K ${strike+20}`} value={c120} min={-2} max={2} step={1} onChange={edit(setC120)}/><Slider label={`Puts K ${strike}`} value={p100} min={-2} max={2} step={1} onChange={edit(setP100)}/><Slider label={en ? "Units of the underlying" : "Unidades de subyacente"} value={stock} min={-2} max={2} step={1} onChange={edit(setStock)}/><Slider label={en ? "Bond payoff" : "Pago del bono"} value={bond} min={-200} max={200} step={10} onChange={edit(setBond)}/></>}
    readouts={<><Readout label={en ? "Payoff if S = 80" : "Pago si S = 80"} value={num(payoff(80),2)}/><Readout label={en ? "Payoff if S = 100" : "Pago si S = 100"} value={num(payoff(100),2)}/><Readout label={en ? "Payoff if S = 120" : "Pago si S = 120"} value={num(payoff(120),2)}/></>}>
    <Legend items={[{label:(en ? "Total payoff at maturity" : "Pago total al vencimiento"),color:'var(--viz-1)',kind:'line'}]}/>
    <Plot x={[-20,200]} y={[-bound,bound]} equal={false} height={260} xLabel={en ? "Terminal price S" : "Precio final S"} ariaLabel={en ? "Terminal payoff for a portfolio of options and bonds" : "Pago final de una cartera de opciones y bonos"}><Curve points={points} color="var(--viz-1)" width={2.5}/></Plot>
  </Widget>;
}
