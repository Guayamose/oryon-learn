import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Readout, Legend, num, useThemeTokens, useNarrow, type Vec3 } from '@/widgets/kit';
import { Scene3D, Surface, Curve3D, Points3D } from '@/widgets/kit/Scene3D';

/** Energía candidata y trayectoria de un péndulo con y sin gravedad compensada. */
export default function LyapunovLandscape({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [e0,setE0]=useState(1),[v0,setV0]=useState(-3),[comp,setComp]=useState(true),theme=useThemeTokens(),narrow=useNarrow();
  const I=0.25,kp=4,kd=0.8,scale=0.18;
  const result=useMemo(()=>{
    let e=e0,v=v0,maxRise=0;const pts:Vec3[]=[];
    const V=(a:number,b:number)=>0.5*I*b*b+0.5*kp*a*a;
    const deriv=(a:number,b:number):[number,number]=>[b,(-kp*a-kd*b-(comp?0:4.905*Math.sin(a)))/I];
    const dt=0.01;
    for(let i=0;i<=400;i++){
      pts.push([e,v,scale*V(e,v)]);
      const k1=deriv(e,v),k2=deriv(e+dt*k1[0]/2,v+dt*k1[1]/2),k3=deriv(e+dt*k2[0]/2,v+dt*k2[1]/2),k4=deriv(e+dt*k3[0],v+dt*k3[1]);
      const en=e+dt*(k1[0]+2*k2[0]+2*k3[0]+k4[0])/6,vn=v+dt*(k1[1]+2*k2[1]+2*k3[1]+k4[1])/6;
      maxRise=Math.max(maxRise,V(en,vn)-V(e,v));e=en;v=vn;
    }
    return {pts,maxRise};
  },[e0,v0,comp]);
  return <Widget hint={english ? 'Change the initial state and remove compensation. The curve is an integrated trajectory; plotted height scales V by 0.18.' : 'Cambia el estado inicial y retira la compensación. La curva es una trayectoria integrada; la altura dibujada escala V por 0.18.'} onReset={()=>{setE0(1);setV0(-3);setComp(true)}}
    controls={<><Slider label={english ? 'Initial error (rad)' : 'Error inicial (rad)'} value={e0} min={-2} max={2} step={0.1} onChange={setE0}/><Slider label={english ? 'Initial velocity (rad/s)' : 'Velocidad inicial (rad/s)'} value={v0} min={-4} max={4} step={0.2} onChange={setV0}/><Toggle label={english ? 'Compensate gravity' : 'Compensar gravedad'} checked={comp} onChange={setComp}/></>}
    readouts={<Readout label={english ? 'Largest increase in V per step' : 'Mayor aumento de V por paso'} value={num(result.maxRise,4)}/> }>
    <Legend items={[{label:(english ? 'V surface' : 'Superficie de V'),color:'var(--seq-500)',kind:'area'},{label:(english ? 'Trajectory' : 'Trayectoria'),color:'var(--viz-5)',kind:'line'}]}/>
    <Scene3D height={360} extent={3} camera={narrow?[10,-13,10]:[7,-9,7]} grid={false} ariaLabel={english ? 'Lyapunov surface and trajectory' : 'Superficie de Lyapunov y trayectoria'}><Surface f={(e,v)=>scale*(0.5*I*v*v+0.5*kp*e*e)} x={[-2.2,2.2]} y={[-4,4]} resolution={40} opacity={0.65}/><Curve3D points={result.pts} color={theme.viz[4]} width={3}/><Points3D points={[result.pts[0]]} color={theme.viz[4]} size={0.1}/></Scene3D>
  </Widget>;
}
