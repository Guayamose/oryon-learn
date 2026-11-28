import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Button,Readout,num} from '@/widgets/kit';
import {random} from './random';
export default function Glosten({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [mu,setMu]=useState(.3),[step,setStep]=useState(0),[reveal,setReveal]=useState(false);
 const rng=random(282101),high=rng.uniform()<.5;let p=.5;const path=[p], orders:string[]=[];
 for(let i=0;i<40;i++){
  const informed=rng.uniform()<mu, buy=informed?high:rng.uniform()<.5;
  const ph=buy?(1+mu)/2:(1-mu)/2,pl=buy?(1-mu)/2:(1+mu)/2;
  p=p*ph/(p*ph+(1-p)*pl);path.push(p);orders.push(buy ? (en ? 'B' : 'C') : (en ? 'S' : 'V'));
 }
 const q=path[step],ask=99+2*(q*(1+mu)/(q*(1+mu)+(1-q)*(1-mu))),bid=99+2*(q*(1-mu)/(q*(1-mu)+(1-q)*(1+mu)));
 return <Widget locale={locale} layout="bottom" hint={en ? "Step through the Bayesian updates. The simulated order sequence depends on μ and the seed." : "Avanza y observa la actualización bayesiana. La secuencia simulada depende de μ y de la semilla."} onReset={()=>{setMu(.3);setStep(0);setReveal(false)}} controls={<><Slider label={en ? "Informed fraction μ" : "Fracción informada μ"} value={mu} min={0} max={.9} step={.05} onChange={setMu} format={v=>num(v,2)}/><Slider label={en ? "Observed orders" : "Órdenes observadas"} value={step} min={0} max={40} step={1} onChange={setStep}/><Button onClick={()=>setReveal(!reveal)}>{reveal?(en ? "Hide value" : "Ocultar valor"):(en ? "Show value" : "Mostrar valor")}</Button></>} readouts={<><Readout label={en ? "P(high value)" : "P(valor alto)"} value={num(q,3)}/><Readout label="Bid" value={num(bid,3)}/><Readout label="Ask" value={num(ask,3)}/></>}>
 <p>{en ? 'The initial values 99 and 101 are equally likely. Informed traders buy at the high value and sell at the low value. Liquidity traders buy or sell at random.' : 'Valor 99 o 101 con igual probabilidad inicial. Un informado compra si el valor es alto y vende si es bajo; el flujo de liquidez compra o vende al azar.'} {reveal?`${en ? 'Simulated value' : 'Valor simulado'}: ${high?'101':'99'}.`:(en ? "The value is hidden." : "El valor está oculto.")}</p>
 <svg viewBox="0 0 500 200" style={{width:'100%',maxWidth:600}} role="img" aria-label={`${en ? 'Current probability of high value' : 'Probabilidad actual de valor alto'} ${num(q,3)}`}><line x1="45" y1="170" x2="475" y2="170" stroke="var(--line-strong)"/><line x1="45" y1="25" x2="45" y2="170" stroke="var(--line-strong)"/><line x1="45" y1="97.5" x2="475" y2="97.5" stroke="var(--ink-2)" strokeDasharray="4 4"/>{[0,.5,1].map(v=><text key={v} x="38" y={175-v*145} textAnchor="end" fill="var(--ink-2)" fontSize="15">{v}</text>)}<polyline points={path.slice(0,step+1).map((v,i)=>`${45+i*430/40},${170-v*145}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth="3"/><circle cx={45+step*430/40} cy={170-q*145} r="5" fill="var(--viz-1)"/><text x="260" y="195" textAnchor="middle" fill="var(--ink-2)" fontSize="15">{en ? "Orders: 0 to 40" : "Órdenes: 0 a 40"}</text></svg>
 <p>{en ? 'Observed sequence (B buy, S sell)' : 'Secuencia observada (C compra, V venta)'}: {orders.slice(0,step).join(' ')||(en ? "none" : "ninguna")}. {en ? 'Quotes are recalculated before the next order. They are conditional expectations and omit inventory and other costs.' : 'Las cotizaciones se recalculan antes de la próxima orden y son expectativas condicionales, sin inventario ni otros costes.'}</p>
 </Widget>;
}
