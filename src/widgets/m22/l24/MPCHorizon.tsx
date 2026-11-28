import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Plot, Curve, Parametric, PointMark, Player, useStepper, num, rng } from '@/widgets/kit';

type Point=[number,number];
const target:Point=[5,0], obstacle:Point=[2.5,0], radius=.55, dx=.18;
const actions=Array.from({length:25},(_,i)=>-.18+.36*i/24);
const clip=(v:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,v));
function circleGap(p:Point){ return Math.hypot(p[0]-obstacle[0],p[1]-obstacle[1])-radius; }

/** MPC por búsqueda de acciones constantes en un vehículo cinemático de juguete. */
export default function MPCHorizon({ locale: localeOverride }: { locale?: Locale } = {}){
  const en = useWidgetLocale(localeOverride) === 'en';
  const [horizon,setHorizon]=useState(10),[error,setError]=useState(0),[noise,setNoise]=useState(.3);
  const player=useStepper(30,{interval:120});
  const run=useMemo(()=>{
    const random=rng(240); const disturbances=Array.from({length:30},()=>random.normal());
    const actual:Point[]=[[0,0]], plans:Point[][]=[], controls:number[]=[];
    for(let t=0;t<29;t++){
      const now=actual[t]; let best=Infinity, bestU=0; let bestPlan:Point[]=[];
      for(const u of actions){
        let p:Point=[...now],cost=0; const candidate:Point[]=[p];
        for(let k=0;k<horizon;k++){
          p=[Math.min(target[0],p[0]+dx),clip(p[1]+u,-2,2)];
          candidate.push(p);
          const gap=circleGap(p);
          cost+=.08*u*u+(gap<0 ? 200+100*gap*gap : 0);
        }
        cost+=3*((p[0]-target[0])**2+(p[1]-target[1])**2);
        if(cost<best){best=cost;bestU=u;bestPlan=candidate;}
      }
      plans.push(bestPlan); controls.push(bestU);
      actual.push([Math.min(target[0],now[0]+dx),clip(now[1]+(1+error)*bestU+noise*.03*disturbances[t],-2,2)]);
    }
    plans.push(plans[plans.length-1]); controls.push(controls[controls.length-1]);
    return {actual,plans,controls};
  },[horizon,error,noise]);
  const p=run.actual[player.step];
  const path=run.actual.slice(0,player.step+1);
  const collided=path.some(v=>circleGap(v)<0);
  return <Widget locale={localeOverride} hint={en ? "Blue: vehicle and path. Green: goal. Orange: plan. The penalty does not guarantee safety." : "Azul: vehículo y recorrido. Verde: meta. Naranja: plan. La penalización no garantiza seguridad."}
    onReset={()=>{setHorizon(10);setError(0);setNoise(.3);player.reset();}}
    controls={<><Slider label={en ? "Horizon (steps)" : "Horizonte (pasos)"} value={horizon} min={3} max={20} step={1} onChange={v=>{setHorizon(v);player.reset();}} />
      <Slider label={en ? "Response error" : "Error de respuesta"} value={error} min={-.5} max={.5} step={.05} onChange={v=>{setError(v);player.reset();}} />
      <Slider label={en ? "Displacement noise" : "Ruido de desplazamiento"} value={noise} min={0} max={1} step={.1} onChange={v=>{setNoise(v);player.reset();}} />
      <Player locale={localeOverride} stepper={player} label={s=>(en ? "Step " : 'Paso ')+s} /></>}
    readouts={<><Readout label={en ? "Distance to goal" : "Distancia a objetivo"} value={num(Math.hypot(p[0]-5,p[1]),2)} />
      <Readout label={en ? "Collision at sampled states" : "Colisión en estados muestreados"} value={collided?(en ? "Yes" : 'Sí'):'No'} />
      <Readout label={en ? "Next control" : "Control siguiente"} value={player.step<29?num(run.controls[player.step],2):(en ? "End" : 'Fin')} /></>}>
    <Plot x={[-.3,5.4]} y={[-2.2,2.2]} equal={true} height={340} xLabel={en ? "x position" : "posición x"} yLabel={en ? "y position" : "posición y"} ariaLabel={en ? "Actual trajectory and MPC plan" : "Trayectoria real y plan de MPC"}>
      <Parametric f={a=>[obstacle[0]+radius*Math.cos(a),obstacle[1]+radius*Math.sin(a)]} closed color="var(--danger-ink)" />
      <Curve points={run.plans[player.step]} dashed color="var(--viz-2)" width={2} />
      <Curve points={path} color="var(--viz-1)" width={3} />
      <PointMark at={target} color="var(--success-ink)" r={5} />
      <PointMark at={p} color="var(--viz-1)" r={6} />
    </Plot>
  </Widget>;
}

