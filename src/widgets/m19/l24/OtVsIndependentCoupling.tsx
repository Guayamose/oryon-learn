import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Arrow, Curve, Legend, Plot, PointMark, Segmented, Slider, Widget, num, rng, type Vec2 } from '@/widgets/kit';

type Mode='independent'|'optimal';
const N=8, TAU=.3, SOLVER_STEPS=100;
const sq=(a:Vec2,b:Vec2)=>(a[0]-b[0])**2+(a[1]-b[1])**2;
function assignment(base:Vec2[],data:Vec2[]){
  const size=1<<N, dp=Array(size).fill(Infinity),prev=Array(size).fill(-1);dp[0]=0;
  for(let mask=0;mask<size;mask++){
    const i=mask.toString(2).replace(/0/g,'').length;if(i>=N)continue;
    for(let j=0;j<N;j++)if(!(mask&(1<<j))){const next=mask|(1<<j),v=dp[mask]+sq(base[i],data[j]);if(v<dp[next]){dp[next]=v;prev[next]=j;}}
  }
  const result=Array(N).fill(0);let mask=size-1;
  for(let i=N-1;i>=0;i--){const j=prev[mask];result[i]=j;mask^=1<<j;}
  return result;
}
function makeBatch(seed:number){
  const r=rng(seed),base:Vec2[]=[],data:Vec2[]=[],noise:Vec2[]=[];
  for(let i=0;i<N;i++){base.push([r.normal(),r.normal()]);const a=Math.PI*r.uniform(),top=i%2===0;data.push([1.5*((top?Math.cos(a):1-Math.cos(a))-.5)+.08*r.normal(),1.5*((top?Math.sin(a):.5-Math.sin(a))-.25)+.08*r.normal()]);noise.push([TAU*r.normal(),TAU*r.normal()]);}
  return {base,data,noise,optimal:assignment(base,data)};
}
function field(x:Vec2,t:number,base:Vec2[],data:Vec2[],pair:number[]):Vec2{
  const logits=base.map((z,i)=>-sq(x,[(1-t)*z[0]+t*data[pair[i]][0],(1-t)*z[1]+t*data[pair[i]][1]])/(2*TAU**2)),m=Math.max(...logits),w=logits.map(v=>Math.exp(v-m)),den=w.reduce((a,b)=>a+b,0);
  return [base.reduce((v,z,i)=>v+w[i]*(data[pair[i]][0]-z[0]),0)/den,base.reduce((v,z,i)=>v+w[i]*(data[pair[i]][1]-z[1]),0)/den];
}
function compute(batch:ReturnType<typeof makeBatch>,mode:Mode){
  const {base,data,noise}=batch,pair=mode==='optimal'?batch.optimal:base.map((_,i)=>i),h=1/SOLVER_STEPS;
  const paths=base.map((z,i)=>{
    let x:Vec2=[z[0]+noise[i][0],z[1]+noise[i][1]];const path:Vec2[]=[x];
    for(let j=0;j<SOLVER_STEPS;j++){
      const t=j*h,a=field(x,t,base,data,pair),b=field([x[0]+h*a[0]/2,x[1]+h*a[1]/2],t+h/2,base,data,pair),c=field([x[0]+h*b[0]/2,x[1]+h*b[1]/2],t+h/2,base,data,pair),d=field([x[0]+h*c[0],x[1]+h*c[1]],t+h,base,data,pair);
      x=[x[0]+h*(a[0]+2*b[0]+2*c[0]+d[0])/6,x[1]+h*(a[1]+2*b[1]+2*c[1]+d[1])/6];path.push(x);
    }return path;
  });
  const discrepancy=paths.reduce((sum,p)=>{const v=field(p[0],0,base,data,pair),e:Vec2=[p[0][0]+v[0],p[0][1]+v[1]];return sum+Math.sqrt(sq(e,p[SOLVER_STEPS]));},0)/N;
  return {pair,paths,cost:base.reduce((sum,z,i)=>sum+sq(z,data[pair[i]]),0)/N,discrepancy};
}
export default function OtVsIndependentCoupling({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [mode,setMode]=useState<Mode>('independent'),[seed,setSeed]=useState(2410),[time,setTime]=useState(.5),[mounted,setMounted]=useState(false);
  useEffect(()=>setMounted(true),[]);
  const batch=useMemo(()=>makeBatch(seed),[seed]),result=useMemo(()=>compute(batch,mode),[batch,mode]);
  const index=Math.round(time*SOLVER_STEPS),arrows=useMemo(()=>Array.from({length:49},(_,i)=>{const p:Vec2=[-3+i%7,-3+Math.floor(i/7)],v=field(p,time,batch.base,batch.data,result.pair),n=Math.hypot(...v),s=n?.3*Math.tanh(n/2)/n:0;return {p,q:[p[0]+s*v[0],p[1]+s*v[1]] as Vec2};}),[batch,result.pair,time]);
  return <Widget locale={locale} layout="bottom" hint={en ? "Change the coupling and compare cost, pairwise segments, the marginal field and trajectories." : "Cambia el acoplamiento y compara coste, rectas, campo marginal y trayectorias."} onReset={()=>{setMode('independent');setSeed(2410);setTime(.5);}} controls={<>
    <Segmented label={en ? "Coupling" : "Acoplamiento"} value={mode} onChange={setMode} options={[{value:'independent',label:(en ? "Independent" : 'Independiente')},{value:'optimal',label:(en ? "Optimal assignment" : 'Asignación óptima')}]}/>
    <Slider label={en ? "Batch seed" : "Semilla del lote"} value={seed} min={2410} max={2415} step={1} onChange={setSeed}/>
    <Slider label={en ? "Field time" : "Tiempo del campo"} value={time} min={0} max={1} step={.05} onChange={setTime}/>
  </>} readouts={<>
    <div><span style={{color:'var(--ink-2)'}}>{en ? <>Mean squared cost</> : <>Coste cuadrático medio</>}</span><br/><strong>{num(result.cost,3)}</strong></div>
    <div><span style={{color:'var(--ink-2)'}}>{en ? <>Mean one-step Euler error</> : <>Error medio Euler de 1 paso</>}</span><br/><strong>{num(result.discrepancy,3)}</strong></div>
    <div><span style={{color:'var(--ink-2)'}}>{en ? <>Batch size</> : <>Tamaño del lote</>}</span><br/><strong>{N} {en ? 'pairs' : 'pares'}</strong></div>
  </>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 .5rem'}}>{en ? <>Dashed lines connect matched pairs. Curves solve the smoothed marginal field, and blue dots mark the selected time.</> : <>Las líneas discontinuas unen los pares elegidos; las curvas son soluciones del campo marginal suavizado y los puntos azules indican el tiempo seleccionado.</>}</p>
    {mounted?<div style={{maxWidth:560,margin:'0 auto'}}><Plot x={[-4,4]} y={[-4,4]} height={390} xLabel="x₁" yLabel="x₂" ariaLabel={en ? "Coupling and marginal-field trajectories" : "Acoplamiento y trayectorias del campo marginal"}>
      {batch.base.map((z,i)=><Curve key={`pair${i}`} points={[z,batch.data[result.pair[i]]]} color="var(--ink-2)" dashed width={1} opacity={.65}/>)}
      {arrows.map((a,i)=><Arrow key={`a${i}`} from={a.p} to={a.q} color="var(--viz-3)" width={1}/>)}
      {result.paths.map((path,i)=><Curve key={`path${i}`} points={path} color="var(--viz-1)" width={1.7}/>)}
      {result.paths.map((path,i)=><PointMark key={`p${i}`} at={path[index]} color="var(--viz-1)" r={2.7}/>)}
      {batch.base.map((p,i)=><PointMark key={`z${i}`} at={p} color="var(--viz-2)" r={3.3} hollow/>)}
      {batch.data.map((p,i)=><PointMark key={`d${i}`} at={p} color="var(--viz-4)" r={3.3}/>)}
    </Plot></div>:<div style={{height:390}}/>}
    <div style={{marginTop:'.65rem'}}><Legend items={[{label:(en ? "Batch noise" : 'Ruido del lote'),color:'var(--viz-2)'},{label:(en ? "Batch data" : 'Datos del lote'),color:'var(--viz-4)'},{label:(en ? "Pairs" : 'Pares'),color:'var(--ink-2)',kind:'line'},{label:(en ? "Marginal trajectories" : 'Trayectorias marginales'),color:'var(--viz-1)',kind:'line'},{label:(en ? "Marginal field" : 'Campo marginal'),color:'var(--viz-3)',kind:'line'}]}/></div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.6rem 0 0'}}>{en ? <>The noise batch has eight standard Gaussian points. The data batch has eight points from two semicircles with Gaussian noise of standard deviation 0.08. Independent pairing matches independently drawn samples by index. Optimal assignment uses dynamic programming to minimize exactly the sum of squared distances over the same two batches. Its cost is at most that of independent pairing on this batch. The optimization is over the batches shown.</> : <>Ocho puntos normales estándar y ocho puntos de dos semicírculos con ruido gaussiano 0,08. El modo independiente empareja por índice muestras generadas independientemente; la asignación óptima minimiza exactamente la suma de distancias cuadradas entre los mismos dos lotes mediante programación dinámica. Por construcción su coste no excede al independiente en este lote. No es el transporte óptimo entre las distribuciones completas.</>}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>{en ? <>To define a smooth marginal field, each segment is blurred using the same independent Gaussian noise law with standard deviation {num(TAU,1)}. The posterior over eight segments weights their constant velocities. The endpoints are Gaussian mixtures centered on the batches. RK4 integrates eight common starting conditions over {SOLVER_STEPS} steps. The one-step error is mean distance from that numerical reference. A lower assignment cost does not guarantee lower integration error or straighter paths for every batch.</> : <>Para definir un campo marginal regular, cada segmento se suaviza con el mismo ruido normal independiente de desviación {num(TAU,1)}: la posterior sobre los ocho segmentos pondera sus velocidades constantes. Sus extremos son mezclas gaussianas alrededor de los lotes, no las muestras discretas exactas. Se integran ocho condiciones iniciales comunes con RK4, {SOLVER_STEPS} pasos; el error de un paso es la distancia media a esa solución numérica de referencia, no una métrica de calidad. La asignación menor no garantiza menor error ni trayectorias rectas para cualquier lote.</>}</p>
  </Widget>;
}
