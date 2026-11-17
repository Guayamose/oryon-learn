import {useState} from 'react';
import {Widget,Plot,Curve,Segmented,Legend,num,Readout} from '@/widgets/kit';
import data from './data.json';
type Scheme='euler'|'milstein';type Payoff='european'|'asian';
export default function Coupling(){
 const [scheme,setScheme]=useState<Scheme>('euler'),[payoff,setPayoff]=useState<Payoff>('european'),a=data.variance[scheme+'_'+payoff+'_coupled' as keyof typeof data.variance],b=data.variance[scheme+'_'+payoff+'_independent' as keyof typeof data.variance];
 const points=(v:number[])=>v.map((x,i)=>[i+1,Math.log10(x)] as [number,number]);
 return <Widget layout="bottom" hint="Cada varianza procede de 20000 pares simulados por nivel, con o sin ruido compartido." onReset={()=>{setScheme('euler');setPayoff('european')}} controls={<><Segmented label="Esquema" value={scheme} onChange={setScheme} options={[{value:'euler',label:'Euler'},{value:'milstein',label:'Milstein'}]}/><Segmented label="Pago" value={payoff} onChange={setPayoff} options={[{value:'european',label:'Europeo'},{value:'asian',label:'Asiático'}]}/></>} readouts={<Readout label="Cociente de varianzas en nivel 6" value={num(b[5]/a[5],1)}/>}>
 <Legend items={[{label:'Acoplado',color:'var(--viz-1)',kind:'line'},{label:'Independiente',color:'var(--viz-2)',kind:'line'}]}/><Plot x={[1,6]} y={[-4,3]} height={270} equal={false} margin={{left:42,right:12,top:10,bottom:20}} xStep={1} yStep={1} ariaLabel="Varianza de correcciones por nivel"><Curve points={points(a)} color="var(--viz-1)"/><Curve points={points(b)} color="var(--viz-2)"/></Plot>
 <p>Eje vertical: log₁₀ Var(Pℓ−Pℓ₋₁). Las diferencias independientes mantienen la identidad de expectativas, pero no aprovechan la correlación entre mallas. Las pendientes observadas dependen del esquema y del pago.</p>
 </Widget>;
}
