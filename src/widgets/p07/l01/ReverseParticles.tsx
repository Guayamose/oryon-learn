import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, num, r2, rng } from '@/widgets/kit';
import { alpha, centers, exactScore, learnedScore, tMin, type Point } from './model';

type Method = 'sde' | 'ode' | 'ddpm';
type Score = 'exact' | 'learned';
const count = 2000;

function simulate(method:Method, score:Score, steps:number, progress:number): Point[] {
  const random = rng(42), a = alpha(1), dt = (1-tMin)/steps;
  const particles: Point[] = Array.from({length:count},()=>{
    const c = centers[random.int(0,3)];
    return [Math.sqrt(a)*(c[0]+random.normal(0,.3))+Math.sqrt(1-a)*random.normal(),
            Math.sqrt(a)*(c[1]+random.normal(0,.3))+Math.sqrt(1-a)*random.normal()];
  });
  const run = Math.round(steps*progress/100), field = score === 'exact' ? exactScore : learnedScore;
  for (let i=0;i<run;i++) {
    const t = 1-i*dt;
    const previous = alpha(t-dt), aNow = alpha(t), discrete = aNow/previous, b = 1-discrete;
    const noise = method === 'sde' ? Math.sqrt(8*dt) :
      method === 'ddpm' ? Math.sqrt(b*(1-previous)/(1-aNow)) : 0;
    for (const p of particles) {
      const s = field(p,t), x = p[0], y = p[1];
      if (method === 'ode') {p[0] = x+4*(x+s[0])*dt; p[1] = y+4*(y+s[1])*dt;}
      else if (method === 'sde') {p[0] = x+(4*x+8*s[0])*dt+noise*random.normal(); p[1] = y+(4*y+8*s[1])*dt+noise*random.normal();}
      else {p[0] = (x+b*s[0])/Math.sqrt(discrete)+noise*random.normal(); p[1] = (y+b*s[1])/Math.sqrt(discrete)+noise*random.normal();}
    }
  }
  return particles;
}

export default function ReverseParticles() {
  const [method,setMethod] = useState<Method>('ode');
  const [score,setScore] = useState<Score>('exact');
  const [steps,setSteps] = useState(100);
  const [progress,setProgress] = useState(100);
  const points = useMemo(()=>simulate(method,score,steps,progress),[method,score,steps,progress]);
  const completed = Math.round(steps*progress/100);
  const time = 1-completed*(1-tMin)/steps;
  const outside = points.filter(([x,y])=>Math.abs(x)>4||Math.abs(y)>4).length;
  return <Widget hint="El tiempo retrocede. Compara el oráculo y la red con el mismo método y número de pasos."
    onReset={()=>{setMethod('ode');setScore('exact');setSteps(100);setProgress(100);}}
    controls={<>
      <Segmented label="Muestreador" value={method} onChange={setMethod} options={[
        {value:'sde',label:'SDE'}, {value:'ode',label:'EDO'}, {value:'ddpm',label:'DDPM'}]} />
      <Segmented label="Score" value={score} onChange={setScore} options={[
        {value:'exact',label:'Exacto'}, {value:'learned',label:'Aprendido'}]} />
      <Slider label="Pasos de integración" value={steps} min={10} max={200} step={10} onChange={setSteps} format={v=>String(v)} />
      <Slider label="Progreso inverso (%)" value={progress} min={0} max={100} step={1} onChange={setProgress} format={v=>String(v)} />
    </>}
    readouts={<><Readout label="Tiempo actual" value={num(time,3)} emphasis /><Readout label="Pasos realizados" value={String(completed)} /><Readout label="Fuera del plano mostrado" value={String(outside)} /></>}>
    <svg viewBox="0 0 480 480" role="img" aria-label="Partículas generadas mediante difusión inversa" style={{width:'100%',maxHeight:480}}>
      <defs><clipPath id="diffusion-particles-clip"><rect x="32" y="32" width="416" height="416" /></clipPath></defs>
      <line x1="32" y1="240" x2="448" y2="240" stroke="var(--axis)" />
      <line x1="240" y1="32" x2="240" y2="448" stroke="var(--axis)" />
      <g clipPath="url(#diffusion-particles-clip)" fill="var(--viz-1)" opacity=".55">
        {points.map(([x,y],i)=><circle key={i} cx={r2(240+52*x)} cy={r2(240-52*y)} r="2.3" />)}
      </g>
      <text x="25" y="466" fill="var(--ink-2)" fontSize="14">−4</text>
      <text x="435" y="466" fill="var(--ink-2)" fontSize="14">4</text>
      <text x="446" y="232" fill="var(--ink-2)" fontSize="14">x₁</text>
      <text x="247" y="24" fill="var(--ink-2)" fontSize="14">x₂</text>
    </svg>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)',margin:'var(--space-2)'}}>2000 partículas; semilla fija. Los puntos fuera del plano no se dibujan. El generador del navegador difiere del de NumPy.</p>
  </Widget>;
}
