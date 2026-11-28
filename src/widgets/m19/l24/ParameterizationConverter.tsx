import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Legend, Plot, Segmented, Slider, Widget, num, usePlot } from '@/widgets/kit';

type Vec=[number,number];
type Mode='v'|'epsilon'|'data'|'score';
const data:Vec=[1.2,.9], noise:Vec=[-.8,-.5];
const colors={x:'var(--ink-2)',v:'var(--viz-1)',epsilon:'var(--viz-2)',data:'var(--viz-3)',score:'var(--viz-4)'};
const add=(a:Vec,b:Vec):Vec=>[a[0]+b[0],a[1]+b[1]];
const sub=(a:Vec,b:Vec):Vec=>[a[0]-b[0],a[1]-b[1]];
const mul=(a:Vec,k:number):Vec=>[a[0]*k,a[1]*k];
const vector=(a:Vec)=>`(${num(a[0],3)}; ${num(a[1],3)})`;

function Illustration({vectors}:{vectors:{name:string,v:Vec,color:string}[]}) {
  const {sx,sy}=usePlot();
  return <>{vectors.map(({name,v,color})=><g key={name}>
    <line x1={sx(0)} y1={sy(0)} x2={sx(v[0])} y2={sy(v[1])} stroke={color} strokeWidth="2"/>
    <circle cx={sx(v[0])} cy={sy(v[1])} r="3.5" fill={color}/>
  </g>)}</>;
}

export default function ParameterizationConverter({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [level,setLevel]=useState(50),[mode,setMode]=useState<Mode>('v');
  const t=level/100,s=Math.min(1,t+.1);
  const x=add(mul(data,t),mul(noise,1-t));
  const targetV=sub(data,noise), targetScore=mul(noise,-1/(1-t));
  const predicted:Record<Mode,Vec>={v:targetV,epsilon:noise,data,score:targetScore};
  let v:Vec,eps:Vec,clean:Vec;
  if(mode==='v') {v=predicted.v;eps=sub(x,mul(v,t));clean=add(x,mul(v,1-t));}
  else {
    if(mode==='data') {clean=predicted.data;eps=mul(sub(x,mul(clean,t)),1/(1-t));}
    else {eps=mode==='epsilon'?predicted.epsilon:mul(predicted.score,-(1-t));clean=mul(sub(x,mul(eps,1-t)),1/t);}
    v=sub(clean,eps);
  }
  const score=mul(eps,-1/(1-t));
  const ddim=add(mul(clean,s),mul(eps,1-s)),euler=add(x,mul(v,s-t));
  const error=Math.max(Math.abs(ddim[0]-euler[0]),Math.abs(ddim[1]-euler[1]));
  const vectors=[{name:(en ? "state xₜ" : 'estado xₜ'),v:x,color:colors.x},{name:(en ? "velocity" : 'velocidad'),v,color:colors.v},{name:(en ? "noise" : 'ruido'),v:eps,color:colors.epsilon},{name:(en ? "data" : 'dato'),v:clean,color:colors.data},{name:'score',v:score,color:colors.score}];
  const extent=Math.max(2,Math.ceil(Math.max(...vectors.flatMap(z=>z.v.map(Math.abs)))*1.15));
  return <Widget locale={locale} layout="bottom" hint={en ? "Choose the network output and check the conversions while holding the state fixed." : "Elige la salida de la red y verifica las conversiones con el mismo estado."} onReset={()=>{setLevel(50);setMode('v')}}
    controls={<><Segmented label={en ? "Network predicts" : "La red predice"} value={mode} onChange={setMode} options={[{value:'v',label:(en ? "velocity" : 'velocidad')},{value:'epsilon',label:'ε'},{value:'data',label:(en ? "data" : 'dato')},{value:'score',label:'score'}]}/>
      <Slider label={en ? "Time t × 100" : "Tiempo t × 100"} value={level} min={5} max={95} step={5} onChange={setLevel}/></>}
    readouts={<><div><span style={{color:'var(--ink-2)'}}>{en ? <>State xₜ</> : <>Estado xₜ</>}</span><br/><strong>{vector(x)}</strong></div><div><span style={{color:'var(--ink-2)'}}>{en ? <>Step t → s</> : <>Paso t → s</>}</span><br/><strong>{num(t,2)} → {num(s,2)}</strong></div>
      <div><span style={{color:'var(--ink-2)'}}>{en ? <>DDIM/Euler error</> : <>Error DDIM/Euler</>}</span><br/><strong>{error.toExponential(2)}</strong></div></>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 .5rem'}}>{en ? <>Each segment shows a vector from the origin to the marked point. The linear path equations convert the selected output into the others.</> : <>Cada segmento representa un vector desde el origen hasta el punto marcado. La salida elegida determina las demás mediante las fórmulas de la trayectoria lineal.</>}</p>
    <div style={{maxWidth:500,margin:'0 auto'}}><Plot x={[-extent,extent]} y={[-extent,extent]} equal height={310} xLabel={en ? "coordinate 1" : "coordenada 1"} yLabel={en ? "coordinate 2" : "coordenada 2"} ariaLabel={en ? "Vectors converted between parameterizations" : "Vectores convertidos entre parametrizaciones"}><Illustration vectors={vectors}/></Plot></div>
    <Legend items={vectors.map(z=>({label:z.name,color:z.color}))}/>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.7rem 0 0'}}>{en ? <>Velocity {vector(v)}, noise {vector(eps)}, data {vector(clean)}, score {vector(score)}.</> : <>Velocidad {vector(v)}; ruido {vector(eps)}; dato {vector(clean)}; score {vector(score)}.</>}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>{en ? <>Use xₜ = t·data + (1−t)·ε, velocity = data−ε and score = −ε/(1−t). This time velocity differs from the diffusion parameterization v_diff. Thus data = xₜ + (1−t)·velocity and ε = xₜ − t·velocity. Converting ε or score to data divides by t. Converting data or noise to score divides by 1−t. The control therefore excludes t = 0 and t = 1.</> : <>Convención: xₜ=t·dato+(1−t)·ε, velocidad=dato−ε y score=−ε/(1−t). Esta velocidad temporal es distinta de v_diff, la parametrización de difusión. Por tanto, dato=xₜ+(1−t)·velocidad y ε=xₜ−t·velocidad. Para convertir ε o score a dato se divide por t; para convertir dato o ruido a score se divide por 1−t. Por eso el control excluye t=0 y t=1.</>}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>{en ? <>The algebraic example uses data = (1.2, 0.9) and ε = (−0.8, −0.5). The score shown is consistent with this prediction. It equals the marginal score when ε estimates the conditional mean of the noise given xₜ. Deterministic DDIM uses s·data + (1−s)ε. Euler uses xₜ + (s−t)v with the same fixed prediction. The two updates agree for that fixed prediction, even though a network can be inaccurate or return different outputs at different evaluation times.</> : <>Ejemplo algebraico explícito: dato=(1,2; 0,9), ε=(−0,8; −0,5). El score representado es el compatible con esta predicción; coincide con el score marginal cuando ε estima la esperanza del ruido condicionada a xₜ. DDIM determinista usa s·dato+(1−s)ε y Euler usa xₜ+(s−t)v con la misma predicción fija. La equivalencia no afirma que una red entrenada sea exacta ni que dos evaluaciones en tiempos distintos produzcan el mismo campo.</>}</p>
  </Widget>;
}
