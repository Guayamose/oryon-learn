import type { Locale } from '@/lib/i18n';
import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
import {random} from './random';
type Event={t:number;parent:number;generation:number};
function cascade(branch:number,seed:number){const r=random(seed),events:Event[]=[];let t=0;while(true){t+=-Math.log(r.u())/.3;if(t>30)break;events.push({t,parent:-1,generation:0})}
 for(let i=0;i<events.length&&events.length<1500;i++){
  let k=0,product=1;do{k++;product*=r.u()}while(product>Math.exp(-branch));k--;
  for(let j=0;j<k;j++){const time=events[i].t-Math.log(r.u());if(time<=30&&events.length<1500)events.push({t:time,parent:i,generation:events[i].generation+1})}
 }
 return events;
}
export default function Hawkes({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [branch,setBranch]=useState(.6),[seed,setSeed]=useState(1);const events=useMemo(()=>cascade(branch,282204+seed),[branch,seed]);const visible=events.slice(0,200),children=events.filter(e=>e.parent>=0).length,gen=Math.max(0,...events.map(e=>e.generation));
 const x=(t:number)=>r2(35+t*440/30),y=(g:number)=>35+Math.min(g,6)*25;
 return <Widget locale={locale} layout="bottom" hint={en ? "Change the branching ratio and the seed. The finite observation window cuts off later descendants." : "Cambia la razón de ramificación y la semilla. La ventana finita recorta descendientes posteriores."} onReset={()=>{setBranch(.6);setSeed(1)}} controls={<><Slider label={en ? "Branching ratio n" : "Razón de ramificación n"} value={branch} min={0} max={.95} step={.05} onChange={setBranch} format={v=>num(v,2)}/><Slider label={en ? "Seed" : "Semilla"} value={seed} min={1} max={5} step={1} onChange={setSeed}/></>} readouts={<><Readout label={en ? "Observed events" : "Eventos observados"} value={String(events.length)}/><Readout label={en ? "Observed descendants" : "Descendientes observados"} value={String(children)}/><Readout label={en ? "Maximum generation" : "Generación máxima"} value={String(gen)}/></>}>
 <p>{en ? "Poisson immigrants arrive at rate 0.3 per unit time. Each event has a Poisson(n) number of children with exponential delays of mean one. The plot shows at most 200 events in [0, 30]. Generations 6 and above share a row." : "Inmigrantes Poisson con tasa 0.3 por unidad de tiempo. Cada evento tiene un número Poisson(n) de hijos y demoras exponenciales de media uno. Se muestran como máximo 200 eventos de la ventana [0, 30]; las generaciones 6 o superiores comparten fila."}</p>
 <svg viewBox="0 0 500 230" style={{width:'100%',maxWidth:600}} role="img" aria-label={`${events.length} ${en ? 'events' : 'eventos'}, ${children} ${en ? 'observed descendants' : 'descendientes observados'}`}><line x1="35" x2="475" y1="202" y2="202" stroke="var(--line-strong)"/>{visible.map((e,i)=>e.parent>=0&&e.parent<visible.length?<line key={`l${i}`} x1={x(events[e.parent].t)} y1={y(events[e.parent].generation)} x2={x(e.t)} y2={y(e.generation)} stroke="var(--ink-2)" opacity=".6"/>:null)}{visible.map((e,i)=><circle key={i} cx={x(e.t)} cy={y(e.generation)} r="3.5" fill={e.parent<0?'var(--viz-2)':'var(--viz-1)'}/>)}<text x="255" y="224" textAnchor="middle" fill="var(--ink-2)" fontSize="15">{en ? "Time 0 to 30" : "Tiempo 0 a 30"}</text><text x="10" y="18" fill="var(--ink-2)" fontSize="14">{en ? "Generation 0 to 6+" : "Generación 0 a 6+"}</text></svg>
 <p>{en ? "For a stationary univariate Hawkes process, n is the expected long-run fraction of descendants among all events. A single observation window can produce a different fraction, and ratios near 1 can occur without a flash crash." : "En un Hawkes estacionario univariante, n es la proporción esperada de descendientes sobre todos los eventos a largo plazo. La proporción observada en una ventana y en una sola muestra puede diferir; cercanía a 1 no prueba que vaya a ocurrir un flash crash."}</p>
 </Widget>;
}
