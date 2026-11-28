import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Arrow, Curve, Draggable, Legend, Plot, PointMark, Slider, Widget, num, type Vec2 } from '@/widgets/kit';
import data from './fewstep-data.json';

const colors=['var(--viz-1)','var(--viz-2)','var(--viz-3)','var(--viz-4)'];
function rotate(p:Vec2,angle:number):Vec2 {const c=Math.cos(angle),s=Math.sin(angle);return [c*p[0]-s*p[1],s*p[0]+c*p[1]];}
function predict(x:Vec2,t:number):Vec2 {
  const [w1,b1,w2,b2,w3,b3]=data.consistency_weights as unknown as [number[][],number[],number[][],number[],number[][],number[]];
  const layer=(input:number[],weights:number[][],bias:number[])=>bias.map((b,j)=>Math.tanh(b+input.reduce((sum,v,i)=>sum+v*weights[i][j],0)));
  const h1=layer([x[0],x[1],t],w1,b1),h2=layer(h1,w2,b2);
  const output=b3.map((b,j)=>b+h2.reduce((sum,v,i)=>sum+v*w3[i][j],0));
  return [x[0]+t*output[0],x[1]+t*output[1]];
}
function group(p:Vec2){return data.centers.reduce((best,c,i)=>((p[0]-c[0])**2+(p[1]-c[1])**2 < (p[0]-data.centers[best][0])**2+(p[1]-data.centers[best][1])**2?i:best),0);}
export default function ConsistencyTrajectoryMap({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [t,setT]=useState(.5),[clean,setClean]=useState<Vec2>(()=>data.test_clean[0] as Vec2),[mounted,setMounted]=useState(false);
 useEffect(()=>setMounted(true),[]);
 const current=rotate(clean,data.omega*t*t),prediction=predict(current,t),error=Math.hypot(prediction[0]-clean[0],prediction[1]-clean[1]);
 const paths=useMemo(()=>data.centers.map((c,i)=>{const p=data.test_clean.find(v=>group(v as Vec2)===i) ?? c;return Array.from({length:61},(_,j)=>rotate(p as Vec2,data.omega*(j/60)**2));}),[]);
 const curve=data.records.map(r=>[r.t,r.mse] as Vec2),max=Math.max(...data.records.map(r=>r.mse))*1.15;
 return <Widget locale={locale} layout="bottom" hint={en ? "Change time or drag the point to compare the teacher’s exact inverse with the consistency student." : "Mueve el tiempo o arrastra el punto: compara la inversa exacta del maestro y el alumno de consistencia."} onReset={()=>{setT(.5);setClean(data.test_clean[0] as Vec2);}} controls={<Slider label={en ? "Time t" : "Tiempo t"} value={t} min={0} max={1} step={.05} onChange={setT}/>}
 readouts={<><div><span style={{color:'var(--ink-2)'}}>{en ? <>Error at the draggable point</> : <>Error del punto arrastrado</>}</span><br/><strong>{num(error,4)}</strong></div><div><span style={{color:'var(--ink-2)'}}>{en ? <>Test MSE per coordinate</> : <>MSE de test por coordenada</>}</span><br/><strong>{num(data.records[Math.round(t*20)].mse,4)}</strong></div></>}>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 .5rem'}}>{en ? <>Drag the large point. The teacher’s inverse rotation gives the exact endpoint. The student applies its trained network to the same state. The curves show four teacher trajectories.</> : <>Arrastra el punto grande: el extremo exacto se obtiene con la rotación inversa y el alumno aplica su red entrenada al mismo estado. Las curvas representan cuatro trayectorias del maestro.</>}</p>
  {mounted?<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,290px),1fr))',gap:'.75rem'}}>
   <Plot x={[-3.5,3.5]} y={[-3.5,3.5]} height={360} ariaLabel={en ? "Trajectories, draggable point and estimated endpoints" : "Trayectorias, punto arrastrable y extremos estimados"} xLabel="x₁" yLabel="x₂">
    {paths.map((p,i)=><Curve key={`path${i}`} points={p} color={colors[i]} width={1.4} opacity={.75}/>)}
    {data.test_clean.map((p,i)=><PointMark key={`test${i}`} at={rotate(p as Vec2,data.omega*t*t)} color={colors[group(p as Vec2)]} r={2.2}/>)}
    <Arrow from={current} to={clean} color="var(--ink-2)" width={1.5}/><Arrow from={current} to={prediction} color="var(--viz-5)" width={1.5}/>
    <PointMark at={clean} color="var(--ink-2)" r={5} hollow/><PointMark at={prediction} color="var(--viz-5)" r={4}/>
    <Draggable value={current} onChange={p=>setClean(rotate(p,-data.omega*t*t))} color="var(--viz-1)" name={en ? "State x_t" : "Estado x_t"} r={7}/>
   </Plot>
   <Plot x={[0,1]} y={[0,max]} height={260} equal={false} margin={{left:48,bottom:28,top:12,right:12}} xLabel="t" yLabel="MSE" ariaLabel={en ? "Test consistency error by time" : "Error de consistencia en test por tiempo"}>
    <Curve points={curve} color="var(--viz-2)" width={2.5}/><PointMark at={[t,data.records[Math.round(t*20)].mse]} color="var(--viz-2)" r={4}/>
   </Plot>
  </div>:<div style={{height:350}}/>}
  <div style={{marginTop:'.65rem'}}><Legend items={[{label:(en ? "State xₜ" : 'Estado xₜ'),color:'var(--viz-1)'},{label:(en ? "Exact endpoint" : 'Extremo exacto'),color:'var(--ink-2)'},{label:(en ? "Student" : 'Alumno'),color:'var(--viz-5)'},{label:(en ? "Held-out MSE" : 'MSE reservada'),color:'var(--viz-2)',kind:'line'}]}/></div>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.6rem 0 0'}}>{en ? <>The explicit teacher is xₜ = R({num(data.omega,2)}t²)x₀, starting at the data at t = 0 and ending at the rotated mixture at t = 1, with inverse R(−{num(data.omega,2)}t²)xₜ. The terminal distribution is the rotated mixture. Test points are colored by the closest original center. The plot shows 128 of the 1,024 held-out observations.</> : <>Maestro explícito: xₜ = R({num(data.omega,2)}t²)x₀, de t = 0 en datos a t = 1 en la mezcla rotada; la inversa es R(−{num(data.omega,2)}t²)xₜ. No se supone que la distribución terminal sea normal. Los puntos de test se colorean por el centro original más cercano; son 128 de las 1024 observaciones reservadas.</>}</p>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>{en ? <>The fitted student is f(x,t) = x + t·MLP(x,t), with layers 3 → 32 → 32 → 2 and EMA decay {num(data.ema_decay,3)}. Training used {data.updates} updates with batch size {data.batch_size}. The MSE curve uses all 1,024 test samples at 21 times with seed {data.test_seed}. The point’s error is computed live and can increase when dragged outside the training region. At t = 0, f(x,0) = x exactly. See <code>export_fewstep.py</code> and <code>fewstep-data.json</code>.</> : <>Alumno real f(x,t) = x + t·MLP(x,t), arquitectura 3 → 32 → 32 → 2 y EMA {num(data.ema_decay,3)}; entrenado {data.updates} actualizaciones con lote {data.batch_size}. El MSE de la curva usa las 1024 muestras de test en 21 tiempos, semilla {data.test_seed}; el error del punto se calcula en vivo y puede ser peor al arrastrarlo fuera del conjunto de entrenamiento. f(x,0) = x exactamente. Código y datos: <code>export_fewstep.py</code> y <code>fewstep-data.json</code>.</>}</p>
 </Widget>;
}
