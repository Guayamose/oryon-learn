import {useEffect,useRef,useState} from 'react';
import {Widget,Plot,PointMark,Polygon,Curve,Slider,Segmented,Button,Readout,Callout,num} from '@/widgets/kit';
import {initialise,step,measure,L} from './mdSim';
export default function MolecularBox(){
 const sim=useRef(initialise()),[temp,setTemp]=useState(.7),[run,setRun]=useState<'pause'|'run'>('pause'),[tick,setTick]=useState(0),[error,setError]=useState('');
 const advance=(n:number)=>{const old={x:sim.current.x.map(p=>[...p] as [number,number]),v:sim.current.v.map(p=>[...p] as [number,number]),time:sim.current.time};try{for(let i=0;i<n;i++)step(sim.current,temp);setError('');setTick(v=>v+1);}catch(e){sim.current.x=old.x;sim.current.v=old.v;sim.current.time=old.time;setRun('pause');setError(e instanceof Error?e.message:'integración fallida');}};
 useEffect(()=>{if(run!=='run')return;const timer=setInterval(()=>advance(4),80);return()=>clearInterval(timer);},[run,temp]);
 void tick;const obs=measure(sim.current),maxRdf=Math.max(2,...obs.rdf.map(p=>p[1]))*1.1;
 return <Widget layout="bottom" hint="Inicia la dinámica o avanza 100 pasos; g(r) muestra una configuración, no un promedio equilibrado." onReset={()=>{sim.current=initialise();setTemp(.7);setRun('pause');setError('');setTick(v=>v+1)}} controls={<><Segmented label="Simulación" value={run} onChange={setRun} options={[{value:'pause',label:'Pausa'},{value:'run',label:'Ejecutar'}]}/><Button onClick={()=>advance(100)}>Avanzar 100 pasos</Button><Slider label="Temperatura del termostato" value={temp} min={.1} max={2} step={.1} onChange={setTemp}/></>} readouts={<><Readout label="Tiempo" value={num(sim.current.time,3)}/><Readout label="Temperatura cinética" value={num(obs.temp,3)}/><Readout label="Presión instantánea" value={num(obs.pressure,3)}/><Readout label="Energía instantánea" value={num(obs.energy,2)}/>{error&&<Callout tone="warn">{error}</Callout>}</>}>
 <Plot x={[0,L]} y={[0,L]} equal height={300} axes={false} grid={false} ariaLabel="Partículas en una caja periódica"><Polygon points={[[0,0],[L,0],[L,L],[0,L]]} fill="var(--viz-surface)" fillOpacity={0} stroke="var(--ink-3)"/>{sim.current.x.map((p,i)=><PointMark key={i} at={p} r={4} color="var(--viz-1)"/>)}</Plot>
 <Plot x={[0,L/2]} y={[0,maxRdf]} equal={false} height={200} margin={{left:35,right:16,bottom:28,top:12}} xLabel="r" yLabel="g(r)" ariaLabel="Distribución radial instantánea"><Curve points={obs.rdf} color="var(--viz-2)" width={2}/></Plot>
 <p>144 partículas en una retícula inicial, caja periódica de lado 15, corte 2.5 y BAOAB con paso 0.003. La temperatura y g(r) fluctúan; para identificar una fase hacen falta equilibrado, promedios y un tamaño adecuado.</p>
 </Widget>;
}
