import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Plot, Curve, Parametric, PointMark, Player, useStepper, num, rng } from '@/widgets/kit';

type Point=[number,number];
const horizon=10, rounds=6, goal:Point=[5,0], obstacle:Point=[2.5,0], radius=.7;
const clamp=(x:number)=>Math.max(-.65,Math.min(.65,x));
function rollout(actions:number[][]){
  const path:Point[]=[[0,0]];let cost=0;
  for(const u of actions){
    const [x,y]=path[path.length-1];const next:Point=[x+u[0],y+u[1]];
    const d=Math.hypot(next[0]-obstacle[0],next[1]-obstacle[1]);
    cost+=.03*(u[0]*u[0]+u[1]*u[1])+(d<radius?50:0);
    path.push(next);
  }
  const p=path[path.length-1];cost+=5*((p[0]-goal[0])**2+(p[1]-goal[1])**2);
  return {path,cost};
}

/** CEM real en un modelo cinemático de juguete con semilla fija. */
export default function CEMPlanner({ locale: localeOverride }: { locale?: Locale } = {}){
  const en = useWidgetLocale(localeOverride) === 'en';
  const [population,setPopulation]=useState(60),[eliteCount,setEliteCount]=useState(6);
  const player=useStepper(rounds,{interval:600});
  const data=useMemo(()=>{
    const random=rng(250);let mean=Array.from({length:horizon},()=>[.45,0]),std=Array.from({length:horizon},()=>[.5,.5]);
    const result=[];
    for(let iter=0;iter<rounds;iter++){
      const batch=Array.from({length:population},()=>{
        const actions=mean.map((m,t)=>m.map((v,j)=>clamp(v+std[t][j]*random.normal())));
        return {...rollout(actions),actions};
      });
      batch.sort((a,b)=>a.cost-b.cost);
      const elite=batch.slice(0,Math.min(eliteCount,population));
      mean=mean.map((_,t)=>[0,1].map(j=>elite.reduce((s,e)=>s+e.actions[t][j],0)/elite.length));
      std=std.map((_,t)=>[0,1].map(j=>Math.max(.05,Math.sqrt(elite.reduce((s,e)=>s+(e.actions[t][j]-mean[t][j])**2,0)/elite.length))));
      result.push({batch,elite,best:batch[0].cost,spread:std[0][0],nominal:rollout(mean).path});
    }
    return result;
  },[population,eliteCount]);
  const row=data[player.step];
  return <Widget locale={localeOverride} hint={en ? "Gray: samples; orange: elites; blue: mean plan. Obstacles are checked at discrete states." : "Gris: muestras; naranja: élites; azul: plan de la media. Los obstáculos se comprueban en estados discretos."}
    onReset={()=>{setPopulation(60);setEliteCount(6);player.reset();}}
    controls={<><Slider label={en ? "Population" : "Población"} value={population} min={30} max={100} step={10} onChange={v=>{setPopulation(v);player.reset();}} />
      <Slider label={en ? "Number of elites" : "Número de élites"} value={eliteCount} min={2} max={20} step={1} onChange={v=>{setEliteCount(v);player.reset();}} />
      <Player locale={localeOverride} stepper={player} label={s=>(en ? "Iteration " : 'Iteración ')+(s+1)} /></>}
    readouts={<><Readout label={en ? "Best batch cost" : "Mejor coste del lote"} value={num(row.best,2)} />
      <Readout label={en ? "Standard deviation of first x control" : "Desviación del primer control x"} value={num(row.spread,3)} />
      <Readout label={en ? "Samples per iteration" : "Muestras por iteración"} value={String(population)} /></>}>
    <Plot x={[-.5,5.5]} y={[-3,3]} equal height={350} xLabel="x" yLabel="y" ariaLabel={en ? "Sampled sequences and CEM elites" : "Secuencias muestreadas y élites de CEM"}>
      <Parametric f={a=>[obstacle[0]+radius*Math.cos(a),obstacle[1]+radius*Math.sin(a)]} closed color="var(--danger-ink)" />
      {row.batch.map((v,i)=><Curve key={'sample'+i} points={v.path} color="var(--ink-3)" opacity={.28} width={1} />)}
      {row.elite.map((v,i)=><Curve key={'elite'+i} points={v.path} color="var(--viz-2)" opacity={.65} width={1.5} />)}
      <Curve points={row.nominal} color="var(--viz-1)" width={3} />
      <PointMark at={goal} color="var(--success-ink)" r={5} />
    </Plot>
  </Widget>;
}

