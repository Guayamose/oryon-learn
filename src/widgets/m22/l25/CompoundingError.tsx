import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Slider, Select, Readout, Plot, Segment, PointMark, LineChart, Player, useStepper, num } from '@/widgets/kit';
import traces from './pendulum_traces.json';

type Coverage=keyof typeof traces;
export default function CompoundingError({ locale: localeOverride }: { locale?: Locale } = {}){
  const en = useWidgetLocale(localeOverride) === 'en';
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
  return <Widget locale={localeOverride} hint={en ? "These are prerecorded predictions from trained networks. A single model cannot measure disagreement between models." : "Son predicciones pregrabadas de redes entrenadas. Un solo modelo no mide desacuerdo entre modelos."}
    onReset={()=>{setCoverage('locales');setMembers(5);player.reset();}}
    controls={<><Select label={en ? "Training data" : "Datos de entrenamiento"} value={coverage} onChange={v=>{setCoverage(v);player.reset();}}
      options={[{value:'locales',label:(en ? "64 local points" : '64 puntos locales')}, {value:'amplios',label:(en ? "512 broadly distributed points" : '512 puntos amplios')}]} />
      <Slider label={en ? "Number of models" : "Número de modelos"} value={members} min={1} max={5} step={1} onChange={v=>{setMembers(v);player.reset();}} />
      <Player locale={localeOverride} stepper={player} label={s=>(en ? "Step " : 'Paso ')+s} /></>}
    readouts={<><Readout label={en ? "Angular error of the mean" : "Error angular de la media"} value={num(prediction-truth,3)} />
      <Readout label={en ? "Disagreement between trajectories" : "Desacuerdo entre trayectorias"} value={num(stats[step].spread,3)} />
      <Readout label={en ? "Predicted one-step standard deviation" : "Desviación predicha a un paso"} value={step===0?(en ? "No step" : 'Sin paso'):num(stats[step].local,4)} /></>}>
    <Plot x={[-2,2]} y={[-.1,1.1]} equal height={160} grid={false} axes={false} ariaLabel={en ? "Real pendulum and mean prediction" : "Péndulo real y predicción media"}>
      <Segment from={[-1,.8]} to={bob(-1,truth)} color="var(--viz-1)" width={2} />
      <PointMark at={bob(-1,truth)} color="var(--viz-1)" r={6} />
      <Segment from={[1,.8]} to={bob(1,prediction)} color="var(--viz-2)" width={2} />
      <PointMark at={bob(1,prediction)} color="var(--viz-2)" r={6} />
    </Plot>
    <LineChart series={[{name:(en ? "Real pendulum" : 'Péndulo real'),points:d.truth.map((p,i)=>[i,p[0]] as [number,number]),color:'var(--viz-1)'},
      {name:(en ? "Predicted mean" : 'Media predicha'),points:stats.map((v,i)=>[i,v.mean] as [number,number]),color:'var(--viz-2)'}]}
      x={{label:(en ? "steps" : 'pasos'),domain:[0,100]}} y={{label:(en ? "angle (rad)" : 'ángulo (rad)')}} marker={step} height={230} />
  </Widget>;
}

