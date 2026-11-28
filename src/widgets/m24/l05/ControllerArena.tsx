import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Readout, LineChart, num } from '@/widgets/kit';
import { dynamics, pointJac, step, tip, type Pair, type State } from './model';

type Mode='pd'|'gravity'|'computed'|'impedance';
const round4=(v:number)=>Math.round(v*10000)/10000;
function desired(t:number){
  const w=0.7, s=Math.sin(w*t),c=Math.cos(w*t);
  return {q:[0.6+0.25*s,-0.5+0.15*s],v:[0.25*w*c,0.15*w*c],a:[-0.25*w*w*s,-0.15*w*w*s]};
}
function control(s:State,t:number,mode:Mode,k:number,mass:number):Pair{
  const d=desired(t),e=[d.q[0]-s[0],d.q[1]-s[1]],ev=[d.v[0]-s[2],d.v[1]-s[3]],m=dynamics(s,9.81,mass),kd=2*Math.sqrt(k);
  if(mode==='pd')return [k*e[0]+kd*ev[0],k*e[1]+kd*ev[1]];
  if(mode==='gravity')return [k*e[0]+kd*ev[0]+m.gravity[0],k*e[1]+kd*ev[1]+m.gravity[1]];
  if(mode==='computed'){
    const a=d.a.map((v,i)=>v+k*e[i]+kd*ev[i]);
    return [m.M11*a[0]+m.M12*a[1]+m.coriolis[0]+m.gravity[0],m.M12*a[0]+m.M22*a[1]+m.coriolis[1]+m.gravity[1]];
  }
  const J=pointJac(s),actual=tip(s),reference:State=[d.q[0],d.q[1],d.v[0],d.v[1]],target=tip(reference),Jd=pointJac(reference);
  const vel=[J[0][0]*s[2]+J[0][1]*s[3],J[1][0]*s[2]+J[1][1]*s[3]],vd=[Jd[0][0]*d.v[0]+Jd[0][1]*d.v[1],Jd[1][0]*d.v[0]+Jd[1][1]*d.v[1]];
  const F=[5*k*(target[0]-actual[0])+5*kd*(vd[0]-vel[0]),5*k*(target[1]-actual[1])+5*kd*(vd[1]-vel[1])];
  return [J[0][0]*F[0]+J[1][0]*F[1]+m.gravity[0],J[0][1]*F[0]+J[1][1]*F[1]+m.gravity[1]];
}
function contact(s:State,wall:boolean){
  if(!wall)return 0;
  const x=tip(s)[0],J=pointJac(s),vx=J[0][0]*s[2]+J[0][1]*s[3];
  return x>1.2?Math.max(0,100*(x-1.2)+3*vx):0;
}
/** Compara seguimiento, par y contacto en el mismo modelo explícito de dos barras. */
export default function ControllerArena({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [mode,setMode]=useState<Mode>('gravity'),[gain,setGain]=useState(20),[mass,setMass]=useState(1),[wall,setWall]=useState(true),[push,setPush]=useState(false);
  const result=useMemo(()=>{
    const dt=0.01,err:[number,number][]=[],torque:[number,number][]=[],force:[number,number][]=[];let s:State=[0.6,-0.5,0,0],maxForce=0;
    const input=(x:State,t:number):Pair=>{const u=control(x,t,mode,gain,mass),J=pointJac(x),f=contact(x,wall),p=push&&t>=2&&t<2.1?2:0;return [u[0]-J[0][0]*f+p,u[1]-J[0][1]*f];};
    for(let i=0;i<=400;i++){
      const t=i*dt,d=desired(t),ref:State=[d.q[0],d.q[1],d.v[0],d.v[1]],a=tip(s),b=tip(ref),u=control(s,t,mode,gain,mass),f=contact(s,wall);
      err.push([t,round4(Math.hypot(a[0]-b[0],a[1]-b[1]))]);torque.push([t,round4(Math.hypot(...u))]);force.push([t,round4(f)]);maxForce=Math.max(maxForce,f);
      if(i<400)s=step(s,t,dt,input,9.81,0.08,'rk4');
    }
    return {err,torque,force,maxForce};
  },[mode,gain,mass,wall,push]);
  return <Widget layout="bottom" hint={english ? 'Choose a controller and change estimated mass or wall. A push is a brief external torque; the model uses RK4.' : 'Elige controlador y cambia masa estimada o pared. Un empujón es un par externo breve; el modelo está calculado con RK4.'} onReset={()=>{setMode('gravity');setGain(20);setMass(1);setWall(true);setPush(false)}}
    controls={<><Segmented label="Control" value={mode} onChange={setMode} options={[{value:'pd',label:'PD'},{value:'gravity',label:(english ? 'PD + gravity' : 'PD + gravedad')},{value:'computed',label:(english ? 'Computed torque' : 'Par calculado')},{value:'impedance',label:(english ? 'Impedance' : 'Impedancia')}]}/><Slider label={english ? 'Gain' : 'Ganancia'} value={gain} min={5} max={40} step={5} onChange={setGain}/><Slider label={english ? 'Estimated second-link mass' : 'Masa estimada del segundo enlace'} value={mass} min={0.5} max={1.5} step={0.1} onChange={setMass}/><Toggle label={english ? 'Elastic wall' : 'Pared elástica'} checked={wall} onChange={setWall}/><Toggle label={english ? 'Push at t=2 s' : 'Empujón en t=2 s'} checked={push} onChange={setPush}/></>}
    readouts={<><Readout label={english ? 'Final tip error (m)' : 'Error final de punta (m)'} value={num(result.err[result.err.length-1][1],2)}/><Readout label={english ? 'Maximum wall force (N)' : 'Fuerza máxima de pared (N)'} value={num(result.maxForce,2)}/></>}>
    <LineChart series={[{name:(english ? 'Tip error' : 'Error de punta'),points:result.err,color:'var(--viz-1)'}]} x={{label:(english ? 'time (s)' : 'tiempo (s)')}} y={{label:'error (m)'}} height={180}/>
    <LineChart series={[{name:(english ? 'Torque norm' : 'Norma del par'),points:result.torque,color:'var(--viz-2)'}]} x={{label:(english ? 'time (s)' : 'tiempo (s)')}} y={{label:(english ? 'torque (N m)' : 'par (N m)')}} height={180}/>
    <LineChart series={[{name:(english ? 'Contact force' : 'Fuerza de contacto'),points:result.force,color:'var(--viz-5)'}]} x={{label:(english ? 'time (s)' : 'tiempo (s)')}} y={{label:(english ? 'force (N)' : 'fuerza (N)')}} height={180}/>
  </Widget>;
}
