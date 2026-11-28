import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,Plot,Curve,PointMark,Legend} from '@/widgets/kit';
import {windowFit} from './lorenz63';
export default function WindowFit({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [steps,setSteps]=useState(80),[iteration,setIteration]=useState(0);
 const data=useMemo(()=>windowFit(steps),[steps]),trajectory=data.path(data.states[iteration]);
 const pts=(a:number[])=>a.map((v,i)=>[i*.01,v] as [number,number]);
 const values=[...data.truth.map(x=>x[0]),...trajectory.map(x=>x[0]),...data.obs],lo=Math.min(...values)-2,hi=Math.max(...values)+2;
 return <Widget layout="bottom" hint={en?'Advance through iterations; change window length and compare fit and cost.':'Avanza por las iteraciones; cambia la longitud de ventana y compara el ajuste y el coste.'} onReset={()=>{setSteps(80);setIteration(0);}} controls={<><Slider label={en?'Window length (steps)':'Longitud de ventana (pasos)'} min={40} max={180} step={20} value={steps} onChange={v=>{setSteps(v);setIteration(0);}}/><Slider label={en?'Optimizer iteration':'Iteración del optimizador'} min={0} max={24} step={1} value={iteration} onChange={setIteration}/></>} readouts={<><Readout label={en?'Cost':'Coste'} value={data.costs[iteration].toFixed(3)}/><Readout label={en?'Initial state x':'Estado inicial x'} value={data.states[iteration][0].toFixed(3)}/></>}>
 <Plot x={[-.03,steps*.01+.03]} y={[lo,hi]} equal={false} height={260} margin={{left:35,right:14}} grid="major" axes xLabel={en?'time':'tiempo'} yLabel="x" ariaLabel={en?'Lorenz-63 trajectories and observations':'Trayectorias y observaciones de Lorenz-63'}><Curve points={pts(data.truth.map(x=>x[0]))} color="var(--ink-2)" dashed/><Curve points={pts(trajectory.map(x=>x[0]))} color="var(--viz-1)" width={3}/>{data.times.map((t,i)=><PointMark key={t} at={[t*.01,data.obs[i]]} color="var(--viz-2)" r={5}/>)}</Plot>
 <Legend items={[{label:en?'truth':'verdad',color:'var(--ink-2)',kind:'dash'},{label:en?'fitted trajectory':'trayectoria ajustada',color:'var(--viz-1)',kind:'line'},{label:en?'exact observations':'observaciones exactas',color:'var(--viz-2)',kind:'dot'}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>{en?'Lorenz-63, RK4 with step 0.01, exact synthetic observations of x at five times. Descent uses central differences and line search with a background penalty; the counter shows real iterations. A long window may yield a nonconvex objective and the result depends on initialization.':'Lorenz-63, RK4 con paso 0.01, observaciones sintéticas exactas de x en cinco instantes. El descenso usa diferencias centrales y búsqueda de paso, con penalización de fondo; el contador muestra iteraciones reales. Una ventana larga puede producir un objetivo no convexo y el resultado depende de la inicialización.'}</p>
 </Widget>;
}
