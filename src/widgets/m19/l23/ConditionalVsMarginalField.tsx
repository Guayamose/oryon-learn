import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Legend, Plot, Slider, Widget, num, r2, usePlot } from '@/widgets/kit';

type Pair = [number,number];
const centers:Pair[] = [[-1.4,0],[1.4,0]];
const endpoints: [Pair,Pair][] = [ [[-1.4,-.35],[1.4,.35]], [[1.4,-.35],[-1.4,.35]] ];
const sigma=.35;

function field(x:Pair,t:number) {
  const variance=(1-t)**2+(sigma*t)**2;
  const logp=centers.map(c=>-((x[0]-t*c[0])**2+(x[1]-t*c[1])**2)/(2*variance));
  const peak=Math.max(...logp), weights=logp.map(a=>Math.exp(a-peak));
  const sum=weights[0]+weights[1]; weights[0]/=sum; weights[1]/=sum;
  const k=(-(1-t)+sigma*sigma*t)/variance;
  const conditional=centers.map(c=>[c[0]+k*(x[0]-t*c[0]),c[1]+k*(x[1]-t*c[1])] as Pair);
  const marginal:Pair=[weights[0]*conditional[0][0]+weights[1]*conditional[1][0],weights[0]*conditional[0][1]+weights[1]*conditional[1][1]];
  return {weights,conditional,marginal};
}

function add(x:Pair,v:Pair,h:number):Pair { return [x[0]+h*v[0],x[1]+h*v[1]]; }
function trajectory(start:Pair) {
  const points:Pair[]=[start]; let x=start;
  for(let i=0;i<100;i++) {
    const t=i/100,h=.01;
    const k1=field(x,t).marginal;
    const k2=field(add(x,k1,h/2),t+h/2).marginal;
    const k3=field(add(x,k2,h/2),t+h/2).marginal;
    const k4=field(add(x,k3,h),t+h).marginal;
    x=[x[0]+h*(k1[0]+2*k2[0]+2*k3[0]+k4[0])/6,x[1]+h*(k1[1]+2*k2[1]+2*k3[1]+k4[1])/6];
    points.push(x);
  }
  return points;
}
const trajectories=endpoints.map(([start])=>trajectory(start));

function Drawing({t}:{t:number}) {
  const {sx,sy}=usePlot();
  const arrow=(x:Pair,v:Pair,color:string,key:string,scale=.17)=>{
    const len=Math.hypot(...v), factor=scale/(1+.2*len);
    const x1=sx(x[0]),y1=sy(x[1]),x2=sx(x[0]+factor*v[0]),y2=sy(x[1]+factor*v[1]);
    const angle=Math.atan2(y2-y1,x2-x1), size=4;
    return <g key={key} opacity=".8"><line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth="1.3"/>
      {len>1e-8 && <path d={`M ${x2} ${y2} l ${r2(-size*Math.cos(angle-.48))} ${r2(-size*Math.sin(angle-.48))} M ${x2} ${y2} l ${r2(-size*Math.cos(angle+.48))} ${r2(-size*Math.sin(angle+.48))}`} fill="none" stroke={color} strokeWidth="1.2"/>}</g>;
  };
  const anchor:Pair=[.8,0], at=field(anchor,t);
  return <>
    {Array.from({length:35},(_,i)=>{
      const x:Pair=[-2.1+(i%7)*.7,-1.5+Math.floor(i/7)*.75];
      return arrow(x,field(x,t).marginal,'var(--ink-3)',`g${i}`);
    })}
    {endpoints.map(([start,end],i)=>{
      const color=i===0?'var(--viz-1)':'var(--viz-2)';
      const current:Pair=[(1-t)*start[0]+t*end[0],(1-t)*start[1]+t*end[1]];
      return <g key={i}><line x1={sx(start[0])} y1={sy(start[1])} x2={sx(end[0])} y2={sy(end[1])} stroke={color} strokeWidth="2" strokeDasharray="5 4"/>
        <circle cx={sx(current[0])} cy={sy(current[1])} r={i===0?6:3.2} fill={color} stroke="var(--surface)" strokeWidth="1.2"/></g>;
    })}
    {trajectories.map((path,i)=><g key={`path${i}`}><polyline points={path.slice(0,Math.round(t*100)+1).map(p=>`${sx(p[0])},${sy(p[1])}`).join(' ')} fill="none" stroke="var(--ink)" strokeWidth="1.7"/>
      <circle cx={sx(path[Math.round(t*100)][0])} cy={sy(path[Math.round(t*100)][1])} r="3" fill="var(--ink)"/></g>)}
    {arrow(anchor,at.conditional[0],'var(--viz-1)','c0',.32)}
    {arrow(anchor,at.conditional[1],'var(--viz-2)','c1',.32)}
    {arrow(anchor,at.marginal,'var(--viz-3)','m',.32)}
    <circle cx={sx(anchor[0])} cy={sy(anchor[1])} r="4" fill="var(--viz-3)" stroke="var(--surface)" strokeWidth="1"/>
  </>;
}

export default function ConditionalVsMarginalField({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [step,setStep]=useState(50),t=step/100;
  const at=field([.8,0],t);
  return <Widget locale={locale} layout="bottom" hint={en ? "Move the time slider and compare two crossing pairs with the averaged field." : "Mueve el tiempo y compara el cruce de dos pares con el campo promedio."} onReset={()=>setStep(50)}
    controls={<Slider label={en ? "Time t × 100" : "Tiempo t × 100"} value={step} min={0} max={100} step={5} onChange={setStep}/>}
    readouts={<><div><span style={{color:'var(--ink-2)'}}>{en ? "Time t" : "Tiempo t"}</span><br/><strong>{num(t,2)}</strong></div>
      <div><span style={{color:'var(--ink-2)'}}>{en ? "Left component posterior" : "Posterior centro izquierdo"}</span><br/><strong>{num(at.weights[0],3)}</strong></div>
      <div><span style={{color:'var(--ink-2)'}}>{en ? "Right component posterior" : "Posterior centro derecho"}</span><br/><strong>{num(at.weights[1],3)}</strong></div></>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 .5rem'}}>{en ? "Two particular pairs follow straight lines that meet at t = 0.5. Gray arrows show the marginal field, which assigns one velocity to each position and time." : "Dos pares concretos siguen rectas que coinciden en t=0,5. Las flechas grises muestran el campo marginal, con una sola velocidad en cada posición y tiempo."}</p>
    <div style={{maxWidth:520,margin:'0 auto'}}><Plot x={[-2.7,2.7]} y={[-2,2]} equal height={330} xLabel="x₁" yLabel="x₂" ariaLabel={en ? "Conditional paths and the marginal field" : "Rectas de pares condicionales y campo marginal"}><Drawing t={t}/></Plot></div>
    <Legend items={[{label:(en ? "Pair moving right" : 'Par hacia la derecha'),color:'var(--viz-1)'},{label:(en ? "Pair moving left" : 'Par hacia la izquierda'),color:'var(--viz-2)'},{label:(en ? "Marginal trajectories" : 'Trayectorias marginales'),color:'var(--ink)'},{label:(en ? "Average at the marked point" : 'Promedio en el punto marcado'),color:'var(--viz-3)'},{label:(en ? "Marginal field" : 'Campo marginal'),color:'var(--ink-3)'}]}/>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.7rem 0 0'}}>{en ? <>At the marked point, two colored arrows show the mean velocities conditional on each mixture component. The third averages them with the displayed posterior probabilities. The two straight lines follow the individual pairs. Arrow lengths are compressed for readability while preserving direction.</> : <>En el punto marcado, las dos flechas de color son velocidades medias condicionadas por cada componente de la mezcla; la tercera es su media con las probabilidades posteriores indicadas. Las dos rectas corresponden a pares concretos, no a esas medias condicionales. Las longitudes de todas las flechas se comprimen para facilitar la lectura; conservan su dirección.</>}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>{en ? <>The source x₀ is standard normal. The target x₁ is an equal-weight mixture of two Gaussians centered at (−1.4, 0) and (1.4, 0), with standard deviation 0.35. Within each component, xₜ has variance (1−t)²+0.35²t². The field and probabilities use exact Gaussian conditioning. The two example pairs were selected to cross. The marginal paths start at the same positions and use RK4 with 100 steps.</> : <>Modelo comprobable: x₀ es normal estándar y x₁ procede con igual probabilidad de dos gaussianas con centros (−1,4; 0) y (1,4; 0), desviación 0,35. Para cada componente, la varianza de xₜ es (1−t)²+0,35²t²; el campo y las probabilidades proceden de la condicional gaussiana exacta. Los dos pares dibujados se eligieron explícitamente para mostrar el cruce. Las trayectorias marginales parten de los mismos puntos y se integran con RK4 y 100 pasos.</>}</p>
  </Widget>;
}
