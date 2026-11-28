import { useState } from 'react';
import { Widget, Slider, Readout, Legend, num, useThemeTokens, type Vec3 } from '@/widgets/kit';
import { Scene3D, Arrow3D, Curve3D, Points3D } from '@/widgets/kit/Scene3D';

/** Interpolación de un tornillo de eje vertical, comparada con traslación lineal. */
export default function ScrewMotion({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [angle,setAngle]=useState(90), [x,setX]=useState(1.5), [y,setY]=useState(1), [z,setZ]=useState(0.5), [time,setTime]=useState(0.65);
  const theme=useThemeTokens(), theta=angle*Math.PI/180;
  const A=Math.abs(theta)<1e-7 ? 1 : Math.sin(theta)/theta;
  const B=Math.abs(theta)<1e-7 ? 0 : (1-Math.cos(theta))/theta;
  const det=A*A+B*B, vx=(A*x+B*y)/det, vy=(-B*x+A*y)/det;
  const screw=(s:number):Vec3=>{
    const w=s*theta, a=Math.abs(w)<1e-7?1:Math.sin(w)/w, b=Math.abs(w)<1e-7?0:(1-Math.cos(w))/w;
    return [s*(a*vx-b*vy),s*(b*vx+a*vy),s*z];
  };
  const path:Vec3[]=Array.from({length:61},(_,i)=>screw(i/60));
  const current=screw(time), linear:Vec3=[time*x,time*y,time*z];
  const center:Vec3 | null=Math.abs(theta)<1e-7?null:[-vy/theta,vx/theta,0];
  return <Widget hint={english ? 'Compare screw interpolation with straight translation. Both use the same rotation; zero angle gives pure translation.' : 'Compara la interpolación de tornillo con la traslación recta. Ambas usan el mismo giro; con ángulo cero hay traslación pura.'} onReset={()=>{setAngle(90);setX(1.5);setY(1);setZ(0.5);setTime(0.65)}}
    controls={<><Slider label={english ? 'Final angle (degrees)' : 'Ángulo final (grados)'} value={angle} min={-150} max={150} step={5} onChange={setAngle}/><Slider label={english ? 'Final x translation' : 'Traslación final x'} value={x} min={-2} max={2} step={0.1} onChange={setX}/><Slider label={english ? 'Final y translation' : 'Traslación final y'} value={y} min={-2} max={2} step={0.1} onChange={setY}/><Slider label={english ? 'Final z translation' : 'Traslación final z'} value={z} min={-1} max={1} step={0.1} onChange={setZ}/><Slider label={english ? 'Fraction t' : 'Fracción t'} value={time} min={0} max={1} step={0.05} onChange={setTime}/></>}
    readouts={<><Readout label={english ? 'Screw position x' : 'Posición de tornillo x'} value={num(current[0],2)}/><Readout label={english ? 'Screw position y' : 'Posición de tornillo y'} value={num(current[1],2)}/><Readout label={english ? 'Axial pitch (m/rad)' : 'Paso axial (m/rad)'} value={Math.abs(theta)<1e-7?(english ? 'pure translation' : 'traslación pura'):num(z/theta,2)}/></>}>
    <Legend items={[{label:(english ? 'Exponential' : 'Exponencial'),color:'var(--viz-1)',kind:'line'},{label:(english ? 'Linear translation' : 'Traslación lineal'),color:'var(--viz-2)',kind:'line'},{label:(english ? 'Screw axis' : 'Eje de tornillo'),color:'var(--viz-7)',kind:'line'}]}/>
    <Scene3D height={330} extent={2} camera={[4,-5,4]} ariaLabel={english ? 'Screw and linear trajectories' : 'Trayectoria de tornillo y trayectoria lineal'}><Curve3D points={path} color={theme.viz[0]}/><Curve3D points={[[0,0,0],[x,y,z]]} color={theme.viz[1]}/><Points3D points={[current]} color={theme.viz[0]} size={0.1}/><Points3D points={[linear]} color={theme.viz[1]} size={0.1}/><Arrow3D from={current} to={[current[0]+0.5*Math.cos(theta*time),current[1]+0.5*Math.sin(theta*time),current[2]]} color={theme.viz[0]} width={0.025}/><Arrow3D from={linear} to={[linear[0]+0.5*Math.cos(theta*time),linear[1]+0.5*Math.sin(theta*time),linear[2]]} color={theme.viz[1]} width={0.025}/>{center && Math.hypot(center[0],center[1])<4&&<Arrow3D from={[center[0],center[1],-1]} to={[center[0],center[1],1]} color={theme.viz[6]}/>}</Scene3D>
  </Widget>;
}
