import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, PointMark, Slider, Segmented, Readout, LineChart, Legend, num, type Vec2 } from '@/widgets/kit';
import { energy, step, tip, type State } from './model';

/** Integra dos barras y contrasta la energía con Euler explícito y RK4. */
export default function EnergyDance(){
  const [method,setMethod]=useState<'euler'|'rk4'>('rk4'),[grav,setGrav]=useState<'on'|'off'>('on'),[friction,setFriction]=useState(0),[time,setTime]=useState(3);
  const simulation=useMemo(()=>{
    const dt=0.02,g=grav==='on'?9.81:0;let s:State=[1.2,-0.4,0,0];
    const states=[s],kinetic:[number,number][]=[],potential:[number,number][]=[],total:[number,number][]=[];
    for(let i=0;i<=250;i++){
      const E=energy(s,g);kinetic.push([i*dt,E.kinetic]);potential.push([i*dt,E.potential]);total.push([i*dt,E.total]);
      if(i<250){s=step(s,i*dt,dt,()=>[0,0],g,friction,method);states.push(s);}
    }
    return {states,kinetic,potential,total};
  },[method,grav,friction]);
  const i=Math.round(time/0.02),s=simulation.states[i], elbow:Vec2=[Math.sin(s[0]),-Math.cos(s[0])],end=tip(s),e=simulation.total[i][1]-simulation.total[0][1];
  return <Widget layout="bottom" hint="Compara RK4 con Euler y añade fricción. Las curvas se calculan integrando el modelo explícito de dos barras, paso 0.02 s." onReset={()=>{setMethod('rk4');setGrav('on');setFriction(0);setTime(3)}}
    controls={<><Segmented label="Integrador" value={method} onChange={setMethod} options={[{value:'rk4',label:'RK4'},{value:'euler',label:'Euler explícito'}]}/><Segmented label="Gravedad" value={grav} onChange={setGrav} options={[{value:'on',label:'Activa'},{value:'off',label:'Nula'}]}/><Slider label="Fricción viscosa" value={friction} min={0} max={1} step={0.1} onChange={setFriction}/><Slider label="Tiempo (s)" value={time} min={0} max={5} step={0.02} onChange={setTime}/></>}
    readouts={<Readout label="Cambio de energía total" value={num(e,3)}/> }>
    <Legend items={[{label:'Brazo',color:'var(--viz-1)',kind:'line'}]}/>
    <div style={{maxWidth:280,margin:'auto'}}><Plot x={[-2.3,2.3]} y={[-2.3,2.3]} height={280} ariaLabel="Brazo de dos eslabones"><Curve points={[[0,0],elbow,end]} color="var(--viz-1)" width={3}/><PointMark at={elbow} color="var(--viz-1)"/><PointMark at={end} color="var(--viz-1)"/></Plot></div>
    <LineChart series={[{name:'Cinética',points:simulation.kinetic,color:'var(--viz-1)'},{name:'Potencial',points:simulation.potential,color:'var(--viz-2)'},{name:'Total',points:simulation.total,color:'var(--viz-5)'}]} x={{label:'tiempo (s)'}} y={{label:'energía (J)'}} marker={time} height={220}/>
  </Widget>;
}
