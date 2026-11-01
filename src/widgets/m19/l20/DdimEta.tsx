import { useEffect, useMemo, useState } from 'react';
import { Legend, Player, Plot, PointMark, Slider, Widget, num, rng, usePlot, useStepper, type Vec2 } from '@/widgets/kit';
import model from '../l17/ddpm-short.json';

const weights=model.weights as unknown as [number[][],number[],number[][],number[],number[][],number[]];
export function predict(x:Vec2,t:number):Vec2{const [w1,b1,w2,b2,w3,b3]=weights,p=Math.PI*t/model.T,input=[x[0],x[1],Math.sin(p),Math.cos(p)];const h1=b1.map((b,j)=>Math.tanh(b+input.reduce((v,z,i)=>v+z*w1[i][j],0)));const h2=b2.map((b,j)=>Math.tanh(b+h1.reduce((v,z,i)=>v+z*w2[i][j],0)));return b3.map((b,j)=>b+h2.reduce((v,z,i)=>v+z*w3[i][j],0)) as Vec2}
const N=32, INIT_SEED=2020, NOISE_SEED=2021;
export function generate(eta:number,steps:number){
 const init=rng(INIT_SEED),noise=rng(NOISE_SEED);let x:Vec2[]=Array.from({length:N},()=>[init.normal(),init.normal()]);const frames=[x];
 const times=Array.from({length:steps+1},(_,i)=>Math.floor(model.T*(steps-i)/steps));
 for(let k=0;k<steps;k++){const t=times[k],s=times[k+1],at=model.alpha_bar[t],as=model.alpha_bar[s],std=eta*Math.sqrt((1-as)/(1-at)*(1-at/as)),direct=Math.sqrt(Math.max(0,1-as-std*std));
   x=x.map((p):Vec2=>{const eps=predict(p,t),clean:Vec2=[(p[0]-Math.sqrt(1-at)*eps[0])/Math.sqrt(at),(p[1]-Math.sqrt(1-at)*eps[1])/Math.sqrt(at)];return [Math.sqrt(as)*clean[0]+direct*eps[0]+std*noise.normal(),Math.sqrt(as)*clean[1]+direct*eps[1]+std*noise.normal()]});frames.push(x)
 }
 return {frames,times};
}
function Trails({frames,step,color}:{frames:Vec2[][];step:number;color:string}){const {sx,sy}=usePlot();return <>{Array.from({length:3},(_,j)=><polyline key={j} points={frames.slice(0,step+1).map(f=>`${sx(f[j][0])},${sy(f[j][1])}`).join(' ')} fill="none" stroke={color} strokeWidth="1.2" opacity=".65"/>)}</>}
export default function DdimEta(){
 const [eta,setEta]=useState(.5),[steps,setSteps]=useState(20),[mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);
 const player=useStepper(steps+1,{interval:300}),baseline=useMemo(()=>generate(0,steps),[steps]),selected=useMemo(()=>generate(eta,steps),[eta,steps]),index=Math.min(player.step,steps);
 const draw=(frames:Vec2[][],color:string,label:string)=><div><strong style={{display:'block',fontSize:'var(--text-sm)',marginBottom:'.3rem'}}>{label}</strong><Plot x={[-4,4]} y={[-4,4]} equal height={280} xLabel="x₁" yLabel="x₂" ariaLabel={label}>{model.reference_test_points.map((p,i)=><PointMark key={`d${i}`} at={p as Vec2} color="var(--ink-2)" r={1.8}/>)}<Trails frames={frames} step={index} color={color}/>{frames[index].map((p,i)=><PointMark key={i} at={p} color={color} r={2.5}/>)}</Plot></div>;
 return <Widget layout="bottom" hint="Reproduce la trayectoria; compara η = 0 con una generación que usa los mismos ruidos iniciales." onReset={()=>{player.reset();setEta(.5);setSteps(20)}} controls={<><Slider label="Estocasticidad η" value={eta} min={0} max={1} step={.05} onChange={x=>{player.reset();setEta(x)}}/><Slider label="Evaluaciones por partícula" value={steps} min={1} max={100} step={1} onChange={x=>{player.reset();setSteps(x)}}/></>} readouts={<><div><span style={{color:'var(--ink-2)'}}>Paso t del modelo</span><br/><strong>{selected.times[index]} / {model.T}</strong></div><div><span style={{color:'var(--ink-2)'}}>NFE por partícula</span><br/><strong>{index} / {steps}</strong></div></>}>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 .5rem'}}>Cada color muestra 32 muestras; las tres líneas unen estados de tres partículas. Los puntos grises son datos de test de la espiral.</p>
 {mounted?<><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,250px),1fr))',gap:'1rem'}}>{draw(baseline.frames,'var(--viz-1)','DDIM determinista, η = 0')}{draw(selected.frames,'var(--viz-2)',`DDIM, η = ${num(eta,2)}`)}</div><div style={{margin:'.8rem 0'}}><Player stepper={player} label={()=>`t = ${selected.times[index]}`}/></div></>:<div style={{height:320}}/>}<Legend items={[{label:'η = 0',color:'var(--viz-1)'},{label:'η elegido',color:'var(--viz-2)'},{label:'Test reservado',color:'var(--ink-2)'}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.6rem 0 0'}}>Los pesos son los del MLP entrenado en la ejecución corta de m19-l17, 1800 actualizaciones, espiral 2D; sus 100 valores de ᾱ se usan sin reentrenar. El paso es una subsecuencia uniforme entera desde 100 hasta 0. Cada evaluación de la red cuenta una NFE por partícula. El lote inicial normal usa semilla {INIT_SEED}; los incrementos gaussianos usan {NOISE_SEED} y se comparten al cambiar η. No se recorta x̂₀; los ejes pueden ocultar valores fuera de [−4, 4].</p>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>Con Aₜ = ᾱₜ y s &lt; t, se usa x̂₀ = (xₜ − √(1 − Aₜ)ε̂)/√Aₜ y desviación adicional σ = η√[(1 − Aₛ)/(1 − Aₜ) · (1 − Aₜ/Aₛ)]. Entonces xₛ = √Aₛ x̂₀ + √(1 − Aₛ − σ²)ε̂ + σξ. η = 0 es determinista; mantener la estructura visual no está garantizado para esta red pequeña. Fuente: <a href="https://arxiv.org/abs/2010.02502">Song y colaboradores, ecuaciones 12 y 16</a>.</p>
 </Widget>;
}
