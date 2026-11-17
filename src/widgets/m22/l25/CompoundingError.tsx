import { useMemo, useState } from 'react';
import { Widget, Slider, Select, Readout, Plot, Segment, PointMark, LineChart, Player, useStepper, num } from '@/widgets/kit';
import traces from './pendulum_traces.json';

type Coverage=keyof typeof traces;
export default function CompoundingError(){
  const [coverage,setCoverage]=useState<Coverage>('locales'),[members,setMembers]=useState(5);
  const player=useStepper(101,{interval:80});
  const d=traces[coverage];
  const stats=useMemo(()=>Array.from({length:101},(_,t)=>{
    const values=d.predictions.slice(0,members).map(path=>path[t][0]);
    const mean=values.reduce((a,b)=>a+b,0)/members;
    const variance=values.reduce((s,v)=>s+(v-mean)**2,0)/members;
    const local=t===0?0:d.one_step_variances.slice(0,members).reduce((s,v)=>s+v[t-1][0],0)/members;
    return {mean,spread:Math.sqrt(variance),local:Math.sqrt(local)};
  }),[d,members]);
  const step=player.step,truth=d.truth[step][0],prediction=stats[step].mean;
  const bob=(cx:number,a:number):[number,number]=>[cx+.65*Math.sin(a),.8-.65*Math.cos(a)];
  return <Widget hint="Son predicciones pregrabadas de redes entrenadas. Un solo modelo no mide desacuerdo entre modelos."
    onReset={()=>{setCoverage('locales');setMembers(5);player.reset();}}
    controls={<><Select label="Datos de entrenamiento" value={coverage} onChange={v=>{setCoverage(v);player.reset();}}
      options={[{value:'locales',label:'64 puntos locales'}, {value:'amplios',label:'512 puntos amplios'}]} />
      <Slider label="Número de modelos" value={members} min={1} max={5} step={1} onChange={v=>{setMembers(v);player.reset();}} />
      <Player stepper={player} label={s=>'Paso '+s} /></>}
    readouts={<><Readout label="Error angular de la media" value={num(prediction-truth,3)} />
      <Readout label="Desacuerdo entre trayectorias" value={num(stats[step].spread,3)} />
      <Readout label="Desviación predicha a un paso" value={step===0?'Sin paso':num(stats[step].local,4)} /></>}>
    <Plot x={[-2,2]} y={[-.1,1.1]} equal height={160} grid={false} axes={false} ariaLabel="Péndulo real y predicción media">
      <Segment from={[-1,.8]} to={bob(-1,truth)} color="var(--viz-1)" width={2} />
      <PointMark at={bob(-1,truth)} color="var(--viz-1)" r={6} />
      <Segment from={[1,.8]} to={bob(1,prediction)} color="var(--viz-2)" width={2} />
      <PointMark at={bob(1,prediction)} color="var(--viz-2)" r={6} />
    </Plot>
    <LineChart series={[{name:'Péndulo real',points:d.truth.map((p,i)=>[i,p[0]] as [number,number]),color:'var(--viz-1)'},
      {name:'Media predicha',points:stats.map((v,i)=>[i,v.mean] as [number,number]),color:'var(--viz-2)'}]}
      x={{label:'pasos',domain:[0,100]}} y={{label:'ángulo (rad)'}} marker={step} height={230} />
  </Widget>;
}

