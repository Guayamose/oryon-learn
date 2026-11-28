import { useMemo, useState } from 'react';
import { Widget, LineChart, Slider, Readout, num } from '@/widgets/kit';

type State = [number,number,number,number];
type Mode = 'reduced'|'baumgarte'|'projected';

/** Compara deriva en una reducción de índice y proyección geométrica del péndulo. */
function simulate(mode:Mode, alpha:number) {
  const dt=.02, steps=800, g=1;
  let s:State=[Math.sin(.8),-Math.cos(.8),0,0];
  const points: [number,number][]=[[0,1e-15]];
  for(let k=1;k<=steps;k++) {
    const [x,y,vx,vy]=s, radius=x*x+y*y;
    const drift=mode==='baumgarte' ? 2*alpha*(x*vx+y*vy)+alpha*alpha*(radius-1)/2 : 0;
    const lambda=(vx*vx+vy*vy-g*y+drift)/radius;
    let nx=x+dt*vx, ny=y+dt*vy, nvx=vx-dt*lambda*x, nvy=vy+dt*(-g-lambda*y);
    if(mode==='projected') {
      const norm=Math.hypot(nx,ny); nx/=norm; ny/=norm;
      const radial=nx*nvx+ny*nvy; nvx-=radial*nx; nvy-=radial*ny;
    }
    s=[nx,ny,nvx,nvy];
    const error=Math.abs(nx*nx+ny*ny-1);
    if(!Number.isFinite(error) || error>1e4) break;
    if(k%4===0) points.push([k*dt,Math.max(error,1e-15)]);
  }
  return points;
}
export default function PendulumDAE({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [alpha,setAlpha]=useState(1);
  const curves=useMemo(()=>[
    {name:en ? 'Acceleration reduction' : 'Reducción a aceleración',points:simulate('reduced',alpha),color:'var(--viz-1)'},
    {name:'Baumgarte',points:simulate('baumgarte',alpha),color:'var(--viz-2)'},
    {name:en ? 'Constraint projection' : 'Proyección de restricciones',points:simulate('projected',alpha),color:'var(--viz-3)'},
  ],[alpha,en]);
  const last=curves[1].points.at(-1)?.[1] ?? 0;
  return <Widget layout="bottom" hint={en ? 'Adjust stabilization. Compare constraint drift with position and velocity projection.' : 'Ajusta la estabilización. Compara la deriva de la restricción con la proyección de posición y velocidad.'} onReset={()=>setAlpha(1)}
    controls={<Slider label={en ? 'Stabilization $a$' : 'Estabilización $a$'} value={alpha} min={.1} max={3} step={.1} onChange={setAlpha}/>}
    readouts={<Readout label={en ? 'Last Baumgarte error' : 'Último error de Baumgarte'} value={num(last,4)}/> }>
    <LineChart series={curves} x={{label:en ? 'time' : 'tiempo'}} y={{label:'error',log:true}} height={280}/>
    <p>{en ? 'Explicit Euler, step 0.02, unit length and gravity. The projected curve imposes both constraints after each step; the 10⁻¹⁵ floor allows display on a logarithmic scale.' : 'Euler explícito, paso 0.02, longitud y gravedad iguales a 1. La curva proyectada impone ambas restricciones tras cada paso; el suelo 10⁻¹⁵ permite representarla en escala logarítmica.'}</p>
  </Widget>;
}
