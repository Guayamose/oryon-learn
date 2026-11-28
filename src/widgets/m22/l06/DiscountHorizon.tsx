import {useState} from 'react';
import {Slider,Widget,num,useNarrow} from '@/widgets/kit';

export default function DiscountHorizon({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [gamma,setGamma]=useState(.9),[delay,setDelay]=useState(5),[near,setNear]=useState(2),[far,setFar]=useState(6);const narrow=useNarrow();
 const current=near,delayed=far*gamma**delay,horizon=1/(1-gamma),cutoff=far>near?(near/far)**(1/delay):null;
 const x=(k:number)=>60+465*k/30,y=(v:number)=>225-170*v;
 const verdict=Math.abs(current-delayed)<1e-10?(en?'Indifferent':'Indiferencia'):current>delayed?(en?'Immediate reward':'Premio cercano'):(en?'Delayed reward':'Premio lejano');
 return <Widget layout="bottom" hint={en ? "Adjust the discount and corridor to compare an immediate and a later reward." : "Ajusta el descuento y el pasillo para comparar una recompensa inmediata con otra posterior."} onReset={()=>{setGamma(.9);setDelay(5);setNear(2);setFar(6);}}
  controls={<><Slider label={en ? "Discount γ" : "Descuento γ"} value={gamma} min={0} max={.99} step={.01} onChange={setGamma} format={v=>num(v,2)}/><Slider label={en ? "Time index k of delayed reward" : "Índice temporal k del premio lejano"} value={delay} min={1} max={30} step={1} onChange={setDelay}/><Slider label={en ? "Immediate reward" : "Premio inmediato"} value={near} min={1} max={10} step={1} onChange={setNear}/><Slider label={en ? "Delayed reward" : "Premio lejano"} value={far} min={1} max={20} step={1} onChange={setFar}/></>}
  readouts={<><div>{en?"Effective horizon":"Horizonte efectivo"}<br/><strong>{num(horizon,2)}</strong></div><div>{en?"Immediate return":"Retorno cercano"}<br/><strong>{num(current,3)}</strong></div><div>{en?"Delayed return":"Retorno lejano"}<br/><strong>{num(delayed,3)}</strong></div><div>{en?"Preference":"Preferencia"}<br/><strong>{verdict}</strong></div></>}>
  <div style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en?'Reward weight γᵏ':'Peso de la recompensa γᵏ'}</div>
  <svg viewBox="0 0 555 275" role="img" aria-label={en ? "Reward discount weights from k zero to thirty" : "Pesos de descuento de recompensas entre k cero y treinta"} style={{display:'block',width:'100%',height:'auto'}}>
   {[0,.5,1].map(v=><g key={v}><line x1="60" x2="525" y1={y(v)} y2={y(v)} stroke="var(--viz-grid)"/><text x="52" y={y(v)+4} textAnchor="end" fontSize={narrow?20:12} fill="var(--ink-2)">{num(v,1)}</text></g>)}
   {Array.from({length:31},(_,k)=><line key={k} x1={x(k)} x2={x(k)} y1={y(0)} y2={y(gamma**k)} stroke={k===delay?'var(--viz-2)':'var(--viz-1)'} strokeWidth={k===delay?5:3}/>)}
   <circle cx={x(delay)} cy={y(gamma**delay)} r="5" fill="var(--viz-2)"/><text x="60" y="254" fill="var(--ink-2)" fontSize={narrow?20:12}>k = 0</text><text x="525" y="254" textAnchor="end" fill="var(--ink-2)" fontSize={narrow?20:12}>k = 30</text>
  </svg>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>The highlighted bar is k={delay}, with weight {num(gamma**delay,4)}. {cutoff!==null?`The indifference threshold is γ=${num(cutoff,4)}: above it the delayed reward wins, below it the immediate reward wins.`:'Since the delayed reward does not exceed the immediate one and k≥1, the immediate reward is no worse for γ<1.'}</> : <>La barra destacada es k={delay}, con peso {num(gamma**delay,4)}. {cutoff!==null?`El umbral de indiferencia es γ=${num(cutoff,4)}: por encima gana el premio lejano y por debajo el inmediato.`:'Como el premio lejano no supera al inmediato y k≥1, el inmediato no es peor para γ<1.'}</>}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Convention: Gₜ=Rₜ₊₁+γRₜ₊₂+γ²Rₜ₊₃+…; k=0 corresponds to Rₜ₊₁. The corridor has two deterministic routes: one pays {near} at k=0 and ends; the other pays 0 for the first {delay} transitions, then {far} at k={delay} and ends. The infinite sum of weights is 1/(1−γ), not an exact trajectory cutoff. The plot shows only k=0,…,30; γ=0 retains only the first reward.</> : <>Convención: Gₜ=Rₜ₊₁+γRₜ₊₂+γ²Rₜ₊₃+…; k=0 corresponde a Rₜ₊₁. El pasillo tiene dos rutas deterministas: una paga {near} en k=0 y termina; la otra paga 0 en las primeras {delay} transiciones, luego {far} en k={delay} y termina. La suma infinita de pesos es 1/(1−γ), no un corte exacto de la trayectoria. El gráfico muestra únicamente k=0,…,30; con γ=0 se conserva solo la primera recompensa.</>}</p>
 </Widget>;
}
