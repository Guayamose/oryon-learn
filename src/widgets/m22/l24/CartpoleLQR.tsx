import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Plot, Segment, PointMark, LineChart, Player, useStepper, num } from '@/widgets/kit';
import { backwards, diagonal, eye } from './riccati';

const dt=.02, gravity=9.8, mass=.1, total=1.1, half=.5;
const den=half*(4/3-mass/total);
const A=eye(4);
A[0][1]=dt; A[1][2]=dt*(-mass*half/total)*gravity/den;
A[2][3]=dt; A[3][2]=dt*gravity/den;
const B=[[0],[dt*(1/total+mass*half/(total*total*den))],[0],[-dt/(total*den)]];
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));

/** Carro-péndulo no lineal con LQR del modelo lineal de Euler y fuerza saturada. */
export default function CartpoleLQR({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [q,setQ]=useState(20), [r,setR]=useState(.5), [push,setPush]=useState(.15);
  const player=useStepper(401,{interval:30});
  const sim=useMemo(()=>{
    const Q=diagonal([1,.1,q,.1]);
    const K=backwards(A,B,Q,r,Q,800).ks[0];
    const states:number[][]=[[0,0,push,0]], controls:number[]=[];
    for(let i=0;i<400;i++){
      const [x,v,theta,omega]=states[i];
      const force=clamp(-K.reduce((s,k,j)=>s+k*states[i][j],0),-10,10);
      const sine=Math.sin(theta), cosine=Math.cos(theta);
      const temp=(force+mass*half*omega*omega*sine)/total;
      const accelTheta=(gravity*sine-cosine*temp)/(half*(4/3-mass*cosine*cosine/total));
      const accelX=temp-mass*half*accelTheta*cosine/total;
      states.push([x+dt*v,v+dt*accelX,theta+dt*omega,omega+dt*accelTheta]);
      controls.push(force);
    }
    controls.push(controls[controls.length-1]);
    return {states,controls,K};
  },[q,r,push]);
  const state=sim.states[player.step], x=state[0], theta=state[2];
  const pole:[number,number]=[x+Math.sin(theta),.15+Math.cos(theta)];
  return <Widget locale={localeOverride} hint={en ? "Play the response and change the weights or initial disturbance." : "Reproduce la respuesta y cambia los pesos o la perturbación inicial."}
    onReset={()=>{setQ(20);setR(.5);setPush(.15);player.reset();}}
    controls={<><Slider label={en ? "Angular weight Qθ" : "Peso angular Qθ"} value={q} min={1} max={100} step={1} onChange={v=>{setQ(v);player.reset();}} />
      <Slider label={en ? "Force weight R" : "Peso de fuerza R"} value={r} min={.1} max={5} step={.1} onChange={v=>{setR(v);player.reset();}} />
      <Slider label={en ? "Initial push (rad)" : "Empuje inicial (rad)"} value={push} min={0} max={1.4} step={.05} onChange={v=>{setPush(v);player.reset();}} />
      <Player locale={localeOverride} stepper={player} label={s=>num(s*dt,2)+' s'} /></>}
    readouts={<><Readout label={en ? "Cart position" : "Posición del carro"} value={num(x,2)} />
      <Readout label={en ? "Current angle (rad)" : "Ángulo actual (rad)"} value={num(theta,3)} />
      <Readout label={en ? "Current force" : "Fuerza actual"} value={num(sim.controls[player.step],2)} />
      <Readout label={en ? "Maximum force" : "Fuerza máxima"} value={num(Math.max(...sim.controls.map(Math.abs)),2)} /></>}>
    <Plot x={[-3,3]} y={[-1.2,1.6]} height={200} grid={false} ariaLabel={en ? "Cart with inverted pendulum" : "Carro con péndulo invertido"}>
      <Segment from={[-3,0]} to={[3,0]} color="var(--ink-3)" />
      <Segment from={[x-.25,.15]} to={[x+.25,.15]} width={8} color="var(--viz-2)" />
      <Segment from={[x,.15]} to={pole} width={3} color="var(--viz-1)" />
      <PointMark at={pole} color="var(--viz-1)" r={6} />
    </Plot>
    <LineChart series={[{name:(en ? "Angle" : 'Ángulo'),points:sim.states.map((s,i)=>[i*dt,s[2]] as [number,number]),color:'var(--viz-1)'}]}
      x={{label:(en ? "time (s)" : 'tiempo (s)'),domain:[0,8]}} y={{label:'θ (rad)'}} marker={player.step*dt} height={200} />
  </Widget>;
}

