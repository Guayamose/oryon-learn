import { useEffect, useState } from 'react';
import { Arrow, FunctionGraph, Legend, Player, Plot, Segmented, Widget, num, useStepper } from '@/widgets/kit';
import { alpha, beta, density1, score1, variance } from './mixture';
type Direction='adelante'|'atras';
export default function FokkerPlanckEvolution(){
 const [direction,setDirection]=useState<Direction>('adelante'),[mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);
 const player=useStepper(101,{interval:80}),t=(direction==='adelante'?player.step:100-player.step)/100,a=alpha(t),v=variance(t);
 const arrows=Array.from({length:17},(_,i)=>{const x=-4+ i*.5,speed=-.5*beta(t)*(x+score1(x,t));return {x,dx:.32*Math.tanh(speed*3)}});
 return <Widget layout="bottom" hint="Reproduce la densidad; invierte el sentido y observa el campo de velocidad." onReset={()=>{player.reset();setDirection('adelante')}} controls={<Segmented label="Recorrido" value={direction} onChange={d=>{player.reset();setDirection(d)}} options={[{value:'adelante',label:'Hacia delante'},{value:'atras',label:'Hacia atrás'}]}/>} readouts={<><div><span style={{color:'var(--ink-2)'}}>Tiempo t</span><br/><strong>{num(t,2)}</strong></div><div><span style={{color:'var(--ink-2)'}}>Escala de medias a(t)</span><br/><strong>{num(a,4)}</strong></div><div><span style={{color:'var(--ink-2)'}}>Varianza por componente</span><br/><strong>{num(v,4)}</strong></div></>}>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 .5rem'}}>La curva es la marginal analítica; las flechas indican el campo de la EDO de flujo en el sentido seleccionado.</p>
 {mounted?<Plot x={[-5,5]} y={[0,.85]} equal={false} height={300} margin={{left:44,bottom:28}} xLabel="x" yLabel="pₜ(x)" ariaLabel="Densidad de la mezcla y campo de velocidades"><FunctionGraph f={x=>density1(x,t)} color="var(--viz-1)" width={3}/>{arrows.map((p,i)=><Arrow key={i} from={[p.x,.035]} to={[p.x+(direction==='adelante'?p.dx:-p.dx),.035]} color="var(--viz-2)" width={2}/>)}</Plot>:<div style={{height:300}}/>}
 <div style={{margin:'.8rem 0'}}><Player stepper={player} label={()=>`t = ${num(t,2)}`}/></div><Legend items={[{label:'pₜ analítica',color:'var(--viz-1)',kind:'line'},{label:'Dirección de flujo',color:'var(--viz-2)',kind:'line'}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.6rem 0 0'}}>Marginal x de la mezcla 2D: pesos 0,65 y 0,35; medias −2 y 2; desviación inicial 0,35. VP con β(t) = 0,1 + 4,9t y a(t) = exp[−(0,1t + 2,45t²)/2]. Cada componente tiene media a(t)μ y varianza a(t)²·0,35² + 1 − a(t)². Las flechas usan velocidad v = −β(t)[x + ∂ₓ log pₜ(x)]/2, con longitud comprimida para mostrar dirección. En sentido inverso se invierten las flechas; no se simulan partículas.</p>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>La ecuación de Fokker-Planck se reescribe como ∂ₜp = −∂ₓ(pv): ambas evoluciones tienen la misma solución marginal bajo las hipótesis del proceso continuo, aunque las trayectorias individuales difieran. Véase <a href="https://arxiv.org/abs/2011.13456">Song y colaboradores</a>.</p>
 </Widget>;
}
