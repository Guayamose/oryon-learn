import {useState} from 'react';
import {Widget,Slider,Button,Readout,num} from '@/widgets/kit';
import {random} from './random';
export default function Glosten(){
 const [mu,setMu]=useState(.3),[step,setStep]=useState(0),[reveal,setReveal]=useState(false);
 const rng=random(282101),high=rng.uniform()<.5;let p=.5;const path=[p], orders:string[]=[];
 for(let i=0;i<40;i++){
  const informed=rng.uniform()<mu, buy=informed?high:rng.uniform()<.5;
  const ph=buy?(1+mu)/2:(1-mu)/2,pl=buy?(1-mu)/2:(1+mu)/2;
  p=p*ph/(p*ph+(1-p)*pl);path.push(p);orders.push(buy?'C':'V');
 }
 const q=path[step],ask=99+2*(q*(1+mu)/(q*(1+mu)+(1-q)*(1-mu))),bid=99+2*(q*(1-mu)/(q*(1-mu)+(1-q)*(1+mu)));
 return <Widget layout="bottom" hint="Avanza y observa la actualización bayesiana. La secuencia simulada depende de μ y de la semilla." onReset={()=>{setMu(.3);setStep(0);setReveal(false)}} controls={<><Slider label="Fracción informada μ" value={mu} min={0} max={.9} step={.05} onChange={setMu} format={v=>num(v,2)}/><Slider label="Órdenes observadas" value={step} min={0} max={40} step={1} onChange={setStep}/><Button onClick={()=>setReveal(!reveal)}>{reveal?'Ocultar valor':'Mostrar valor'}</Button></>} readouts={<><Readout label="P(valor alto)" value={num(q,3)}/><Readout label="Bid" value={num(bid,3)}/><Readout label="Ask" value={num(ask,3)}/></>}>
 <p>Valor 99 o 101 con igual probabilidad inicial. Un informado compra si el valor es alto y vende si es bajo; el flujo de liquidez compra o vende al azar. {reveal?`Valor simulado: ${high?'101':'99'}.`:'El valor está oculto.'}</p>
 <svg viewBox="0 0 500 200" style={{width:'100%',maxWidth:600}} role="img" aria-label={`Probabilidad actual de valor alto ${num(q,3)}`}><line x1="45" y1="170" x2="475" y2="170" stroke="var(--line-strong)"/><line x1="45" y1="25" x2="45" y2="170" stroke="var(--line-strong)"/><line x1="45" y1="97.5" x2="475" y2="97.5" stroke="var(--ink-2)" strokeDasharray="4 4"/>{[0,.5,1].map(v=><text key={v} x="38" y={175-v*145} textAnchor="end" fill="var(--ink-2)" fontSize="15">{v}</text>)}<polyline points={path.slice(0,step+1).map((v,i)=>`${45+i*430/40},${170-v*145}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth="3"/><circle cx={45+step*430/40} cy={170-q*145} r="5" fill="var(--viz-1)"/><text x="260" y="195" textAnchor="middle" fill="var(--ink-2)" fontSize="15">Órdenes: 0 a 40</text></svg>
 <p>Secuencia observada (C compra, V venta): {orders.slice(0,step).join(' ')||'ninguna'}. Las cotizaciones se recalculan antes de la próxima orden y son expectativas condicionales, sin inventario ni otros costes.</p>
 </Widget>;
}
