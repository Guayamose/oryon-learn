import { useEffect, useMemo, useState } from 'react';
import { Histogram, Legend, Player, Plot, PointMark, Slider, Widget, num, rng, usePlot, useStepper, type Vec2 } from '@/widgets/kit';
import { alpha, beta, density1, MEANS, score2, variance, WEIGHTS } from './mixture';
const N=64, STEPS=200, SKIP=5, INITIAL_SEED=1910, NOISE_SEED=1911;
function simulate(eta:number){
 const init=rng(INITIAL_SEED),noise=rng(NOISE_SEED),a=alpha(1),sd=Math.sqrt(variance(1));
 let points:Vec2[]=Array.from({length:N},()=>{const j=init.uniform()<WEIGHTS[0]?0:1;return [a*MEANS[j][0]+sd*init.normal(),a*MEANS[j][1]+sd*init.normal()]});const frames=[points];
 for(let k=0;k<STEPS;k++){const t=1-k/STEPS,b=beta(t),h=1/STEPS;points=points.map((x):Vec2=>{const s=score2(x,t),scale=eta*Math.sqrt(b*h);return [x[0]+h*.5*b*(x[0]+(1+eta*eta)*s[0])+scale*noise.normal(),x[1]+h*.5*b*(x[1]+(1+eta*eta)*s[1])+scale*noise.normal()]});if((k+1)%SKIP===0)frames.push(points)}
 return frames;
}
function Trails({frames,index,color}:{frames:Vec2[][];index:number;color:string}){const {sx,sy}=usePlot();return <>{Array.from({length:3},(_,j)=><polyline key={j} points={frames.slice(0,index+1).map(f=>`${sx(f[j][0])},${sy(f[j][1])}`).join(' ')} fill="none" stroke={color} strokeWidth="1.2" opacity=".65"/>)}</>}
export default function SdeOdeTrajectories(){
 const [eta,setEta]=useState(1),[mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);
 const player=useStepper(STEPS/SKIP+1,{interval:120}),ode=useMemo(()=>simulate(0),[]),stochastic=useMemo(()=>simulate(eta),[eta]);
 const index=player.step,t=1-index*SKIP/STEPS,points=stochastic[index],left=points.filter(p=>p[0]<0).length;
 const draw=(frames:Vec2[][],color:string,label:string)=><div><strong style={{display:'block',fontSize:'var(--text-sm)',marginBottom:'.3rem'}}>{label}</strong><Plot x={[-4.5,4.5]} y={[-4.5,4.5]} equal height={280} xLabel="x₁" yLabel="x₂" ariaLabel={label}><Trails frames={frames} index={index} color={color}/>{frames[index].map((p,i)=><PointMark key={i} at={p} color={color} r={2.5}/>)}</Plot></div>;
 return <Widget layout="bottom" hint="Reproduce las partículas y cambia η para interpolar entre la EDO y la EDE inversa." onReset={()=>{player.reset();setEta(1)}} controls={<Slider label="Intensidad estocástica η" value={eta} min={0} max={1} step={.25} onChange={x=>{player.reset();setEta(x)}}/>} readouts={<><div><span style={{color:'var(--ink-2)'}}>Tiempo original t</span><br/><strong>{num(t,3)}</strong></div><div><span style={{color:'var(--ink-2)'}}>Muestras con x₁ &lt; 0</span><br/><strong>{left} / {N}</strong></div><div><span style={{color:'var(--ink-2)'}}>Paso de integración</span><br/><strong>1 / {STEPS}</strong></div></>}>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 .5rem'}}>Las tres líneas siguen partículas concretas; las dos simulaciones parten de exactamente los mismos puntos.</p>
 {mounted?<><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,250px),1fr))',gap:'1rem'}}>{draw(ode,'var(--viz-1)','EDO de flujo, η = 0')}{draw(stochastic,'var(--viz-2)',`Familia inversa, η = ${num(eta,2)}`)}</div><div style={{margin:'.8rem 0'}}><Player stepper={player} label={()=>`t = ${num(t,3)}`}/></div><Histogram values={points.map(p=>p[0])} bins={16} domain={[-4.5,4.5]} density color="var(--viz-2)" overlay={{f:x=>density1(x,t),name:'pₜ analítica',color:'var(--viz-1)'}} x={{label:'primera coordenada'}} name="Partículas, familia inversa" height={210}/></>:<div style={{height:540}}/>}
 <Legend items={[{label:'EDO',color:'var(--viz-1)'},{label:'Proceso seleccionado',color:'var(--viz-2)'}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.6rem 0 0'}}>Mezcla gaussiana 2D exacta: pesos 0,65 y 0,35; medias (−2, −1) y (2, 1); desviación 0,35. VP con β(t) = 0,1 + 4,9t. Los 64 puntos iniciales se muestrean de la marginal exacta p₁ de esa mezcla, no de una normal estándar; semilla {INITIAL_SEED}. Los incrementos gaussianos comparten semilla {NOISE_SEED} entre valores de η.</p>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>Con tiempo inverso s = 1 − t, cada paso usa x′ = x + [βx/2 + (1 + η²)β score/2]Δs + η√(βΔs)ξ. η = 0 es Euler para la EDO y η = 1 es Euler-Maruyama para la EDE inversa. La familia continua tiene las mismas marginales con score exacto y condición terminal correcta; con {STEPS} pasos y {N} muestras sus histogramas fluctúan y la discretización introduce error. Las líneas solo muestran cada {SKIP} pasos y el histograma omite valores fuera del intervalo dibujado.</p>
 </Widget>;
}
