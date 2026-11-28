import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Curve, FunctionGraph, Legend, Plot, PointMark, Segmented, Slider, Widget, num, rng, type Vec2 } from '@/widgets/kit';

type Family='lineal'|'coseno'|'vp';
const END=.98, STEPS=100, DATA_STD=.35;
const centers:Vec2[]=[[-1.4,0],[1.4,0]];
function coefficients(family:Family,t:number){
  if(family==='lineal') return {a:t,s:1-t,da:1,ds:-1};
  if(family==='coseno'){const q=Math.PI*t/2;return {a:Math.sin(q),s:Math.cos(q),da:Math.PI/2*Math.cos(q),ds:-Math.PI/2*Math.sin(q)};}
  const u=1-t,b=.1*u+4.95*u*u,a=Math.exp(-b/2),s=Math.sqrt(1-a*a),da=a*(.1+9.9*u)/2;
  return {a,s,da,ds:-a*da/s};
}
function densityX(x:number,t:number,family:Family){const {a,s}=coefficients(family,t),v=s*s+(DATA_STD*a)**2;return centers.reduce((sum,p)=>sum+Math.exp(-((x-a*p[0])**2)/(2*v))/(2*Math.sqrt(2*Math.PI*v)),0);}
function velocity(p:Vec2,t:number,family:Family):Vec2 {
  const {a,s,da,ds}=coefficients(family,t),v=s*s+(DATA_STD*a)**2,k=(s*ds+DATA_STD**2*a*da)/v;
  const e=centers.map(c=>-((p[0]-a*c[0])**2+(p[1]-a*c[1])**2)/(2*v)), max=Math.max(...e), w=e.map(x=>Math.exp(x-max)),sum=w[0]+w[1];
  const mu=(w[0]*centers[0][0]+w[1]*centers[1][0])/sum;
  return [da*mu+k*(p[0]-a*mu), k*p[1]];
}
function rk4(p:Vec2,t:number,h:number,f:Family):Vec2{
  const a=velocity(p,t,f), b=velocity([p[0]+h*a[0]/2,p[1]+h*a[1]/2],t+h/2,f), c=velocity([p[0]+h*b[0]/2,p[1]+h*b[1]/2],t+h/2,f),d=velocity([p[0]+h*c[0],p[1]+h*c[1]],t+h,f);
  return [p[0]+h*(a[0]+2*b[0]+2*c[0]+d[0])/6,p[1]+h*(a[1]+2*b[1]+2*c[1]+d[1])/6];
}
function trajectories(family:Family){
  const random=rng(2320), coefficients0=coefficients(family,0), conditional:Vec2[][]=[], marginal:Vec2[][]=[];
  for(let i=0;i<6;i++){
    const z:Vec2=[random.normal(),random.normal()],center=centers[random.uniform()<.5?0:1],data:Vec2=[center[0]+DATA_STD*random.normal(),DATA_STD*random.normal()];
    const cp=Array.from({length:STEPS+1},(_,j)=>{const {a,s}=coefficients(family,END*j/STEPS);return [a*data[0]+s*z[0],a*data[1]+s*z[1]] as Vec2;});
    let x:Vec2=[coefficients0.a*data[0]+coefficients0.s*z[0],coefficients0.a*data[1]+coefficients0.s*z[1]];const mp:Vec2[]=[x];
    for(let j=0;j<STEPS;j++){x=rk4(x,j*END/STEPS,END/STEPS,family);mp.push(x);}
    conditional.push(cp);marginal.push(mp);
  }
  return {conditional,marginal};
}
function turning(path:Vec2[]){let sum=0;for(let i=1;i<path.length-1;i++){const a=[path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]],b=[path[i+1][0]-path[i][0],path[i+1][1]-path[i][1]];if(Math.hypot(...a)>1e-8&&Math.hypot(...b)>1e-8)sum+=Math.abs(Math.atan2(a[0]*b[1]-a[1]*b[0],a[0]*b[0]+a[1]*b[1]));}return sum;}
export default function PathFamilyExplorer({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [family,setFamily]=useState<Family>('lineal'),[time,setTime]=useState(.5),[mounted,setMounted]=useState(false);
  useEffect(()=>setMounted(true),[]);
  const paths=useMemo(()=>trajectories(family),[family]);
  const i=Math.min(STEPS,Math.round(time/END*STEPS)),actual=END*i/STEPS,coeff=coefficients(family,actual);
  const densMax=Math.max(...Array.from({length:301},(_,j)=>densityX(-4+8*j/300,actual,family)))*1.12;
  return <Widget locale={locale} layout="bottom" hint={en ? "Compare path families and change time to see how the conditional and marginal trajectories differ." : "Compara familias y mueve el tiempo: curvas condicionales y trayectorias del campo marginal no son lo mismo."} onReset={()=>{setFamily('lineal');setTime(.5);}} controls={<>
    <Segmented label={en ? "Path family" : "Familia"} value={family} onChange={setFamily} options={[{value:'lineal',label:(en ? "Linear" : 'Lineal')},{value:'coseno',label:(en ? "Cosine" : 'Coseno')},{value:'vp',label:(en ? "Reverse VP" : 'VP inversa')}]}/>
    <Slider label={en ? "Time t" : "Tiempo t"} value={time} min={0} max={END} step={.02} onChange={setTime}/>
  </>} readouts={<>
    <div><span style={{color:'var(--ink-2)'}}>{en ? "Displayed time" : "Tiempo representado"}</span><br/><strong>{num(actual,3)}</strong></div>
    <div><span style={{color:'var(--ink-2)'}}>α / σ</span><br/><strong>{num(coeff.a,3)} / {num(coeff.s,3)}</strong></div>
    <div><span style={{color:'var(--ink-2)'}}>{en ? "Marginal turning angle, curve 1" : "Giro marginal, curva 1"}</span><br/><strong>{num(turning(paths.marginal[0])*180/Math.PI,1)}°</strong></div>
  </>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 .5rem'}}>{en ? "Both curves in each pair start at the same point. One interpolates a noise–data pair, and the other integrates the exact marginal velocity. Dots mark the selected time." : "Cada par de curvas parte del mismo punto inicial: una interpola un par ruido-dato, la otra integra la velocidad marginal exacta. Los puntos marcan el tiempo elegido."}</p>
    {mounted?<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,290px),1fr))',gap:'.75rem'}}>
      <Plot x={[-4,4]} y={[-4,4]} height={360} xLabel="x₁" yLabel="x₂" ariaLabel={en ? "Conditional and marginal trajectories" : "Trayectorias condicionales y marginales"}>
        {paths.conditional.map((p,j)=><Curve key={`c${j}`} points={p} color="var(--viz-2)" width={1.2} opacity={.7} dashed/>)}
        {paths.marginal.map((p,j)=><Curve key={`m${j}`} points={p} color="var(--viz-1)" width={1.6}/>)}
        {paths.conditional.map((p,j)=><PointMark key={`cp${j}`} at={p[i]} color="var(--viz-2)" r={2.5}/>)}
        {paths.marginal.map((p,j)=><PointMark key={`mp${j}`} at={p[i]} color="var(--viz-1)" r={3}/>)}
      </Plot>
      <Plot x={[-4,4]} y={[0,densMax]} height={250} equal={false} margin={{left:45,bottom:28,top:12,right:12}} xLabel="x₁" yLabel={en ? "density" : "densidad"} ariaLabel={en ? "Exact marginal density of the first coordinate" : "Densidad marginal exacta de la primera coordenada"}>
        <FunctionGraph f={x=>densityX(x,actual,family)} color="var(--viz-3)" width={2.5}/>
      </Plot>
    </div>:<div style={{height:350}}/>}
    <div style={{marginTop:'.65rem'}}><Legend items={[{label:(en ? "Conditional interpolation" : 'Interpolación condicional'),color:'var(--viz-2)',kind:'line'},{label:(en ? "Marginal ODE" : 'EDO marginal'),color:'var(--viz-1)',kind:'line'},{label:(en ? "Exact density of x₁" : 'Densidad exacta de x₁'),color:'var(--viz-3)',kind:'line'}]}/></div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.6rem 0 0'}}>{en ? <>Noise z is N(0,I) and the data come from two equally weighted Gaussians with means (±1.4, 0) and standard deviation 0.35. The path xₜ = α(t)x₁ + σ(t)z uses α = t and σ = 1 − t for the linear family, or α = sin(πt/2) and σ = cos(πt/2) for the cosine family. Reverse VP uses α = exp(−B(1 − t)/2), σ = √(1 − α²), and B(u) = 0.1u + 4.95u². Its starting state has a small residual signal at t = 0.</> : <>Modelo explícito: z ~ N(0,I), datos de dos gaussianas equiprobables con medias (±1,4; 0) y desviación 0,35. Se usa xₜ = α(t)x₁ + σ(t)z, con α = t y σ = 1 − t, o α = sen(πt/2) y σ = cos(πt/2). En VP inversa, α = exp(−B(1 − t)/2), σ = √(1 − α²), B(u) = 0,1u + 4,95u²: aquí t = 0 contiene una pequeña señal residual, no es ruido puro.</>}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>{en ? <>The density is the exact mixture projected onto x₁. The field uses the posterior probabilities of both components. Six trajectories use RK4 over {STEPS} intervals up to t = {num(END,2)} and seed 2320. Stopping short avoids the singular derivative of σ at the VP endpoint. The turning angle sums absolute changes of direction between consecutive segments on the first marginal trajectory. It is a discrete diagnostic and cannot determine how easy sampling will be.</> : <>La densidad mostrada es la proyección en x₁ de la mezcla exacta; el campo usa las probabilidades posteriores de sus dos componentes. Se integran seis trayectorias con RK4 en {STEPS} intervalos hasta t = {num(END,2)}, semilla 2320; se evita el extremo singular de la derivada de σ en VP. El giro es la suma de cambios absolutos de dirección en segmentos de la primera trayectoria marginal, un diagnóstico discretizado, no una curvatura universal ni garantía de facilidad de muestreo.</>}</p>
  </Widget>;
}
