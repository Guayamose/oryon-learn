import {useMemo,useState} from 'react';
import {Widget,Plot,Curve,Slider,Readout,Legend,Callout,type Vec2} from '@/widgets/kit';
import {base,cosPrice,iv,type Params} from './math';
export default function HestonSmile(){
 const [p,setP]=useState<Params>(base);const set=(key:keyof Params)=>(v:number)=>setP(x=>({...x,[key]:v}));
 const curves=useMemo(()=>[.25,1,2].map(T=>Array.from({length:31},(_,i)=>{const K=70+i*2,price=cosPrice(100,K,.03,T,p);return [K,iv(price,100,K,.03,T)] as Vec2;})),[p]);
 const feller=2*p.kappa*p.theta-p.xi*p.xi;
 return <Widget layout="bottom" hint="Cada punto usa COS con 128 términos y una ventana finita; se invierte el precio en Black-Scholes. Se omiten precios a menos de 0.00001 de una cota. La condición de Feller evita alcanzar cero bajo hipótesis CIR, pero su fallo no hace negativa la varianza continua." onReset={()=>setP(base)} controls={<><Slider label="Varianza inicial v₀" value={p.v0} min={.01} max={.12} step={.01} onChange={set('v0')}/><Slider label="Media θ" value={p.theta} min={.01} max={.12} step={.01} onChange={set('theta')}/><Slider label="Reversión κ" value={p.kappa} min={.3} max={3} step={.1} onChange={set('kappa')}/><Slider label="Volatilidad de varianza ξ" value={p.xi} min={.1} max={.8} step={.05} onChange={set('xi')}/><Slider label="Correlación ρ" value={p.rho} min={-.9} max={.9} step={.1} onChange={set('rho')}/></>} readouts={<><Readout label="2κθ − ξ²" value={feller.toFixed(3)}/><Readout label="Puntos omitidos" value={String(curves.flat().filter(point=>!Number.isFinite(point[1])).length)}/>{feller<0&&<Callout tone="warn">Feller no se cumple; cero puede ser alcanzable.</Callout>}</>}>
 <Legend items={[{label:'T = 0.25',color:'var(--viz-1)',kind:'line'},{label:'T = 1',color:'var(--viz-2)',kind:'line'},{label:'T = 2',color:'var(--viz-3)',kind:'line'}]}/><Plot x={[70,130]} y={[0,.6]} equal={false} margin={{left:42,bottom:24}} height={280} xLabel="Strike K" yLabel="Volatilidad implícita" ariaLabel="Sonrisas de Heston"><Curve points={curves[0]} color="var(--viz-1)"/><Curve points={curves[1]} color="var(--viz-2)"/><Curve points={curves[2]} color="var(--viz-3)"/></Plot></Widget>;
}

