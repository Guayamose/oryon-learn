import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,num} from '@/widgets/kit';
import {seedBook,type Side} from './lib';
function simulate(lambda:number,mu:number,delta:number){
 const b=seedBook();let seed=28020,time=0,sumSpread=0,sumDepth=0,n=0,sq=0,last:number|undefined,empty=0;const profile=Array(5).fill(0);
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed+.5)/4294967296};
 for(let i=0;i<1800;i++){
  const rate=lambda+mu+delta*b.orders.length;time+=-Math.log(random())/rate;
  const choice=random()*rate,side:Side=random()<.5?'B':'S';
  if(choice<lambda){const p=side==='B'?96+Math.floor(random()*5):100+Math.floor(random()*5);b.add(`o${i}`,side,p,1)}
  else if(choice<lambda+mu)b.add(`m${i}`,side,0,1,true);
  else if(b.orders.length)b.cancel(b.orders[Math.floor(random()*b.orders.length)].id);
  if(i<200)continue;
  const bids=b.levels('B'),asks=b.levels('S'),bid=bids[0],ask=asks[0];
  if(!bid||!ask){empty++;last=undefined;continue}
  const mid=(bid[0]+ask[0])/2;sumSpread+=ask[0]-bid[0];sumDepth+=(bid[1]+ask[1])/2;n++;
  for(let j=0;j<5;j++)profile[j]+=((bids[j]?.[1]||0)+(asks[j]?.[1]||0))/2;
  if(last!==undefined)sq+=(mid-last)**2;last=mid;
 }
 return {spread:sumSpread/n,depth:sumDepth/n,variance:sq/time,profile:profile.map(v=>v/n),empty,events:n};
}
export default function Flujo(){
 const [l,setL]=useState(8),[m,setM]=useState(3),[d,setD]=useState(.2);const x=useMemo(()=>simulate(l,m,d),[l,m,d]);
 return <Widget layout="bottom" hint="Cambia las tasas. La misma semilla permite repetir la trayectoria, pero una sola simulación tiene ruido." onReset={()=>{setL(8);setM(3);setD(.2)}} controls={<><Slider label="Llegadas limitadas por unidad de tiempo" value={l} min={4} max={16} step={1} onChange={setL}/><Slider label="Órdenes de mercado por unidad de tiempo" value={m} min={1} max={8} step={1} onChange={setM}/><Slider label="Cancelación por orden y unidad de tiempo" value={d} min={.05} max={.5} step={.05} onChange={setD} format={v=>num(v,2)}/></>} readouts={<><Readout label="Spread medio (ticks)" value={num(x.spread,2)}/><Readout label="Profundidad media mejor nivel" value={num(x.depth,2)}/><Readout label="Suma de cambios² / tiempo" value={num(x.variance,3)}/></>}>
 <p>Gillespie con 1.800 eventos, semilla 28020, órdenes unitarias después del libro inicial y cinco precios posibles por lado. Se descartan 200 eventos iniciales; los {x.empty} estados sin uno de los lados no contribuyen a spread ni profundidad. La variación cuadrática omite los saltos a través de esos huecos y divide por todo el tiempo simulado.</p>
 <div role="img" aria-label={`Spread medio ${num(x.spread,2)} ticks y escala dimensional ${num(10*m/l,2)} ticks`} style={{maxWidth:520,margin:'1rem 0'}}>{[['Spread observado',x.spread,'var(--viz-1)'],['Escala μ / (λ / 10)',10*m/l,'var(--viz-2)']].map(([label,value,color])=><div key={String(label)} style={{margin:'.5rem 0'}}><div>{label}: {num(Number(value),2)} ticks</div><div style={{height:15,width:`${100*Number(value)/Math.max(x.spread,10*m/l)}%`,background:String(color),borderRadius:3}} /></div>)}</div>
 <p>Perfil por rango de nivel, normalizado por el primero. Simulación / AAPL LOBSTER nivel 5: {x.profile.map((v,i)=>`${i+1}: ${num(v/x.profile[0],2)} / ${num([164.9258158,158.1416374,161.5180578,163.4977088,162.7674419][i]/164.9258158,2)}`).join(' · ')}. Cuando un rango no existe, su cantidad es cero. El libro de AAPL cuenta acciones y el modelo unidades; los cocientes muestran la forma, no calibran la escala.</p>
 <p>Con una intensidad de órdenes limitada uniforme por precio, Smith y coautores obtienen una escala de spread proporcional a flujo de mercado dividido por flujo limitado por precio. Aquí la tasa limitada por lado y tick es λ/10, por lo que μ/(λ/10) = {num(10*m/l,2)} ticks es una escala dimensional, no una predicción exacta: nuestra rejilla finita, inicialización y reglas difieren del modelo original.</p>
 </Widget>;
}
