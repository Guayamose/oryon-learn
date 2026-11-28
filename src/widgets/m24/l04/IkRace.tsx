import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Draggable, Slider, Readout, Legend, num, type Vec2 } from '@/widgets/kit';
import { arm, jac, gram, solve2 } from './planar';

type Method='transpose'|'pseudo'|'damped';
function iterate(target:Vec2,method:Method,lambda:number,steps:number){
  let q=[0.05,0.1,-0.15], peak=0;
  for(let n=0;n<steps;n++){
    const p=arm(q)[3],e:Vec2=[target[0]-p[0],target[1]-p[1]],J=jac(q);
    let w:Vec2=e;
    if(method!=='transpose'){const [a,b,c]=gram(J);w=solve2(a,b,c,e,method==='damped'?lambda:0);}
    const scale=method==='transpose'?0.12:0.7;
    const dq=q.map((_,j)=>scale*(J[0][j]*w[0]+J[1][j]*w[1]));
    peak=Math.max(peak,Math.hypot(...dq));q=q.map((v,j)=>v+dq[j]);
  }
  const points=arm(q),p=points[3];return {points,peak,error:Math.hypot(target[0]-p[0],target[1]-p[1])};
}
/** Tres actualizaciones de cinemática inversa sobre el mismo brazo y objetivo. */
export default function IkRace({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [target,setTarget]=useState<Vec2>([1.8,1.2]), [step,setStep]=useState(8), [lambda,setLambda]=useState(0.2);
  const results=useMemo(()=>[iterate(target,'transpose',lambda,step),iterate(target,'pseudo',lambda,step),iterate(target,'damped',lambda,step)],[target,step,lambda]);
  return <Widget hint={english ? 'Drag the target, including beyond reach. Advance the iterations and compare the peak pseudoinverse step with the damped step.' : 'Arrastra el objetivo incluso fuera del alcance. Avanza las iteraciones y compara el pico de paso de la pseudoinversa con el amortiguado.'} onReset={()=>{setTarget([1.8,1.2]);setStep(8);setLambda(0.2)}}
    controls={<><Slider label={english ? 'Iterations' : 'Iteraciones'} value={step} min={0} max={40} step={1} onChange={setStep}/><Slider label={english ? 'Damping λ' : 'Amortiguamiento λ'} value={lambda} min={0.02} max={1} step={0.02} onChange={setLambda}/></>}
    readouts={<><Readout label={english ? 'Transpose error' : 'Error transpuesta'} value={num(results[0].error,2)}/><Readout label={english ? 'Pseudoinverse error' : 'Error pseudoinversa'} value={num(results[1].error,2)}/><Readout label={english ? 'Damped error' : 'Error amortiguado'} value={num(results[2].error,2)}/><Readout label={english ? 'Peak pseudoinverse step' : 'Pico paso pseudoinversa'} value={num(results[1].peak,2)}/><Readout label={english ? 'Peak damped step' : 'Pico paso amortiguado'} value={num(results[2].peak,2)}/></>}>
    <Legend items={[{label:(english ? 'Transpose' : 'Transpuesta'),color:'var(--viz-1)',kind:'line'},{label:(english ? 'Pseudoinverse' : 'Pseudoinversa'),color:'var(--viz-2)',kind:'line'},{label:(english ? 'Damped' : 'Amortiguado'),color:'var(--viz-3)',kind:'line'},{label:(english ? 'Target' : 'Objetivo'),color:'var(--ink-2)',kind:'dot'}]}/>
    <div style={{maxWidth:420,margin:'auto'}}>
    <Plot x={[-3.5,3.5]} y={[-3.5,3.5]} height={390} ariaLabel={english ? 'Three arms and an inverse kinematics target' : 'Tres brazos y un objetivo de cinemática inversa'}>{results.map((r,i)=><Curve key={i} points={r.points} color={`var(--viz-${i+1})`} width={2.5}/>)}<Draggable value={target} onChange={setTarget} color="var(--ink-2)" name={english ? 'target' : 'objetivo'} r={7}/></Plot>
    </div>
  </Widget>;
}
