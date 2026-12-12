import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Legend, Plot, Slider, Widget, num, r2, usePlot } from '@/widgets/kit';

type Vec=[number,number];
const omega=1.25;
function position(t:number):Vec {const a=omega*t*t;return [1.5*Math.cos(a),1.5*Math.sin(a)];}
function velocity(t:number):Vec {const [x,y]=position(t);return [-2*omega*t*y,2*omega*t*x];}

function Geometry({r,t}:{r:number,t:number}){
  const {sx,sy}=usePlot();
  const start=position(t),end=position(r),v=velocity(t);
  const euler:Vec=[start[0]-(t-r)*v[0],start[1]-(t-r)*v[1]];
  const arrow=(to:Vec,color:string,dashed:boolean)=>{
    const x=sx(to[0]),y=sy(to[1]),angle=Math.atan2(y-sy(start[1]),x-sx(start[0]));
    const p1=[r2(x-7*Math.cos(angle-.45)),r2(y-7*Math.sin(angle-.45))];
    const p2=[r2(x-7*Math.cos(angle+.45)),r2(y-7*Math.sin(angle+.45))];
    return <g><line x1={sx(start[0])} y1={sy(start[1])} x2={x} y2={y} stroke={color} strokeWidth="2" strokeDasharray={dashed?'5 4':undefined}/>
      <polyline points={`${p1[0]},${p1[1]} ${x},${y} ${p2[0]},${p2[1]}`} fill="none" stroke={color} strokeWidth="2"/></g>;
  };
  return <>
    <polyline points={Array.from({length:101},(_,i)=>position(i/100)).map(p=>`${sx(p[0])},${sy(p[1])}`).join(' ')} fill="none" stroke="var(--ink-3)" strokeWidth="1.7"/>
    {arrow(euler,'var(--viz-2)',true)}{arrow(end,'var(--viz-1)',false)}
    <circle cx={sx(start[0])} cy={sy(start[1])} r="5" fill="var(--ink)"/>
    <circle cx={sx(end[0])} cy={sy(end[1])} r="4" fill="var(--viz-1)"/>
    <circle cx={sx(euler[0])} cy={sy(euler[1])} r="4" fill="var(--viz-2)"/>
  </>;
}

export default function MeanVsInstantVelocity({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [rStep,setRStep]=useState(20),[tStep,setTStep]=useState(80);
  const r=rStep/100,t=tStep/100,start=position(t),end=position(r),v=velocity(t);
  const mean:Vec=[(start[0]-end[0])/(t-r),(start[1]-end[1])/(t-r)];
  const euler:Vec=[start[0]-(t-r)*v[0],start[1]-(t-r)*v[1]];
  const error=Math.hypot(euler[0]-end[0],euler[1]-end[1]);
  const extent=Math.max(2,Math.ceil(1.1*Math.max(...start.map(Math.abs),...end.map(Math.abs),...euler.map(Math.abs))));
  return <Widget locale={locale} layout="bottom" hint={en ? "Change r and t to compare the mean-velocity step with extrapolation using instantaneous velocity." : "Mueve r y t: compara el salto medio con una extrapolación instantánea."} onReset={()=>{setRStep(20);setTStep(80)}}
    controls={<><Slider label={en ? "Start r × 100" : "Inicio r × 100"} value={rStep} min={0} max={95} step={5} onChange={v=>{setRStep(v);if(v>=tStep)setTStep(v+5)}}/>
      <Slider label={en ? "End t × 100" : "Final t × 100"} value={tStep} min={5} max={100} step={5} onChange={v=>{setTStep(v);if(v<=rStep)setRStep(v-5)}}/></>}
    readouts={<><div><span style={{color:'var(--ink-2)'}}>{en ? <>Interval</> : <>Intervalo</>}</span><br/><strong>{num(r,2)} → {num(t,2)}</strong></div>
      <div><span style={{color:'var(--ink-2)'}}>{en ? <>Euler error</> : <>Error de Euler</>}</span><br/><strong>{num(error,4)}</strong></div>
      <div><span style={{color:'var(--ink-2)'}}>{en ? <>Mean-velocity step error</> : <>Error del salto medio</>}</span><br/><strong>0</strong></div></>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 .5rem'}}>{en ? <>Step backward from zₜ to r. The blue chord uses mean velocity, and the dashed line uses instantaneous velocity at t.</> : <>Desde zₜ retrocedemos hasta r. La cuerda azul usa la velocidad media; la línea discontinua usa la velocidad instantánea en t.</>}</p>
    <div style={{maxWidth:520,margin:'0 auto'}}><Plot x={[-extent,extent]} y={[-extent,extent]} height={330} equal xLabel="x₁" yLabel="x₂" ariaLabel={en ? "Curved trajectory and steps using mean and instantaneous velocity" : "Trayectoria curva y saltos con velocidad media e instantánea"}><Geometry r={r} t={t}/></Plot></div>
    <Legend items={[{label:(en ? "Exact trajectory" : 'Trayectoria exacta'),color:'var(--ink-3)'},{label:(en ? "Mean-velocity step" : 'Salto con velocidad media'),color:'var(--viz-1)'},{label:(en ? "Euler with instantaneous velocity" : 'Euler instantáneo'),color:'var(--viz-2)',kind:'dash'},{label:(en ? "State zₜ" : 'Estado zₜ'),color:'var(--ink)'}]}/>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.7rem 0 0'}}>{en ? <>Mean velocity = ({num(mean[0],3)}, {num(mean[1],3)}). Instantaneous velocity = ({num(v[0],3)}, {num(v[1],3)}). By definition, the mean-velocity step gives zₜ−(t−r)u(zₜ,r,t)=zᵣ. Euler uses v(zₜ,t) in place of u.</> : <>Velocidad media = ({num(mean[0],3)}; {num(mean[1],3)}); instantánea = ({num(v[0],3)}; {num(v[1],3)}). El salto medio es zₜ−(t−r)u(zₜ,r,t)=zᵣ por definición; Euler sustituye u por v(zₜ,t).</>}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>{en ? <>The lab uses zₜ=R(1.25·t²)(1.5, 0), with rotation R. The trajectory, derivative and both endpoints are obtained directly. The controls keep r&lt;t so the quotient is defined.</> : <>Modelo explícito del laboratorio: zₜ=R(1,25·t²)(1,5; 0), con R una rotación. La trayectoria, la derivada y ambos extremos se calculan directamente; el ejemplo ilustra la identidad sin usar una red entrenada. Los controles mantienen r&lt;t, de modo que el cociente está definido.</>}</p>
  </Widget>;
}
