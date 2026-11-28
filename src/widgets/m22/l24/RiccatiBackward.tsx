import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Plot, Curve, LineChart, Player, useStepper, num } from '@/widgets/kit';
import { backwards, diagonal } from './riccati';

const A=[[1,.1],[0,1]], B=[[.005],[.1]], Q=diagonal([1,.2]), Qf=diagonal([1,1]);
const T=60;

/** Elipses xᵀPₜx=1 y ganancias en la recursión de un doble integrador. */
export default function RiccatiBackward({ locale: localeOverride }: { locale?: Locale } = {}){
  const en = useWidgetLocale(localeOverride) === 'en';
  const [r,setR]=useState(.5);
  const player=useStepper(T+1,{interval:80});
  const data=useMemo(()=>{
    const run=backwards(A,B,Q,r,Qf,T);
    const fixed=backwards(A,B,Q,r,Qf,1200);
    return {run,fixed:fixed.ks[0]};
  },[r]);
  const remaining=player.step, P=data.run.ps[T-remaining];
  const ellipse=Array.from({length:121},(_,i):[number,number]=>{
    const a=2*Math.PI*i/120, c=Math.cos(a),s=Math.sin(a);
    const radius=1/Math.sqrt(P[0][0]*c*c+2*P[0][1]*c*s+P[1][1]*s*s);
    return [radius*c,radius*s];
  });
  const gains=data.run.ks.slice().reverse();
  const selected=remaining>0 ? gains[remaining-1] : null;
  return <Widget locale={localeOverride} hint={en ? "Step backward from terminal cost and compare the gains with their steady-state limit." : "Avanza hacia atrás desde el coste terminal y compara las ganancias con su límite estacionario."}
    onReset={()=>{setR(.5);player.reset();}}
    controls={<><Slider label={en ? "Control weight R" : "Peso del control R"} value={r} min={.1} max={3} step={.1} onChange={v=>{setR(v);player.reset();}} />
      <Player locale={localeOverride} stepper={player} label={s=>(en ? "Steps to the end: " : 'Pasos hasta el final: ')+s} /></>}
    readouts={<><Readout label={en ? "Position gain" : "Ganancia de posición"} value={selected?num(selected[0],3):(en ? "No terminal action" : 'Sin acción terminal')} />
      <Readout label={en ? "Steady-state position gain" : "Ganancia estacionaria posición"} value={num(data.fixed[0],3)} />
      <Readout label={en ? "Steps ahead" : "Pasos por delante"} value={String(remaining)} /></>}>
    <Plot x={[-1.2,1.2]} y={[-1.2,1.2]} equal={true} height={260} xLabel={en ? "position" : "posición"} yLabel={en ? "velocity" : "velocidad"} ariaLabel={en ? "Level ellipse of quadratic value" : "Elipse de nivel del valor cuadrático"}>
      <Curve points={ellipse} closed color="var(--viz-1)" width={2} />
    </Plot>
    <LineChart series={[{name:(en ? "K position" : 'K posición'),points:gains.map((k,i)=>[i+1,k[0]] as [number,number]),color:'var(--viz-1)'},
      {name:(en ? "K velocity" : 'K velocidad'),points:gains.map((k,i)=>[i+1,k[1]] as [number,number]),color:'var(--viz-2)'}]}
      x={{label:(en ? "steps remaining" : 'pasos restantes'),domain:[0,T]}} y={{label:(en ? "gain" : 'ganancia')}} marker={remaining} height={210} />
  </Widget>;
}

