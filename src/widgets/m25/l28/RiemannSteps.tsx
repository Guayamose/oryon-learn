import { useMemo, useState } from 'react';
import { Widget, Slider, Plot, Curve, Segment, PointMark, Readout, Legend, num } from '@/widgets/kit';
import type { Vec2 } from '@/widgets/kit';

type State=Vec2[];
const start:State=[[0.55,0.05],[0.68,-0.25],[0.48,0.38]];
const sq=(v:Vec2)=>v[0]*v[0]+v[1]*v[1];
function distanceGrad(x:Vec2,y:Vec2){
  const a=1-sq(x),b=1-sq(y),dx=x[0]-y[0],dy=x[1]-y[1],u=dx*dx+dy*dy;
  const z=1+2*u/(a*b),d=Math.acosh(Math.max(1,z));
  const factor=d<1e-8?2:2*d/Math.sqrt(z*z-1);
  const grad:Vec2=[factor*(4*dx/(a*b)+4*u*x[0]/(a*a*b)),factor*(4*dy/(a*b)+4*u*x[1]/(a*a*b))];
  return {d,grad};
}
export function lossGrad(state:State){
  const gradient:State=state.map(()=>[0,0]);let loss=0;
  for(const [i,j,target,negative] of [[0,1,0.8,0],[0,2,0.8,0],[1,2,1.5,1]]){
    const p=distanceGrad(state[i],state[j]),q=distanceGrad(state[j],state[i]);
    const difference=negative?Math.min(0,p.d-target):p.d-target;
    loss+=difference*difference;
    const factor=p.d>1e-8?difference/p.d:0;
    for(let k=0;k<2;k++){gradient[i][k]+=factor*p.grad[k];gradient[j][k]+=factor*q.grad[k];}
  }
  return {loss,gradient};
}
export function trajectory(eta:number,riemann:boolean){
  const values:State[]=[start.map(v=>[...v] as Vec2)];let invalid=false;
  for(let i=0;i<20;i++){
    const previous=values[values.length-1],gradient=lossGrad(previous).gradient;
    const next:State=previous.map((x,j)=>{
      const factor=riemann?(1-sq(x))**2/4:1;
      const p:Vec2=[x[0]-eta*factor*gradient[j][0],x[1]-eta*factor*gradient[j][1]];
      const r=Math.hypot(...p);
      if(riemann&&r>=0.999)return [p[0]*0.999/r,p[1]*0.999/r];
      if(!riemann&&r>=1)invalid=true;
      return p;
    });
    if(invalid)break;
    values.push(next);
  }
  return {values,invalid};
}

/** Tres embeddings: raíz y dos hijos con un contraste entre hermanos. */
export default function RiemannSteps({locale='es'}:{locale?:'es'|'en'}) { const en=locale==='en';
  const [eta,setEta]=useState(0.12),[step,setStep]=useState(5);
  const results=useMemo(()=>[trajectory(eta,false),trajectory(eta,true)],[eta]);
  const a=results[0].values[Math.min(step,results[0].values.length-1)],b=results[1].values[step];
  const boundary=Array.from({length:101},(_,i):Vec2=>[Math.cos(2*Math.PI*i/100),Math.sin(2*Math.PI*i/100)]);
  return <Widget locale={locale} hint={en?"Train one root and two children; increase the rate and observe when a trajectory leaves the ball.":"Entrena una raíz y dos hijos; sube la tasa y observa cuándo una trayectoria sale de la bola."} onReset={()=>{setEta(0.12);setStep(5);}}
    controls={<><Slider label={en?"Step size":"Tasa de paso"} min={0.01} max={0.3} step={0.01} value={eta} onChange={setEta}/><Slider label={en?"Step":"Paso"} min={0} max={20} step={1} value={step} onChange={setStep}/></>}
    readouts={<><Readout label={en?"Riemannian loss":"Pérdida riemanniana"} value={num(lossGrad(b).loss,3)}/><Readout label={en?"Ordinary SGD":"SGD ordinario"} value={results[0].invalid&&step>=results[0].values.length?(en?'left the ball':'salió de la bola'):num(lossGrad(a).loss,3)}/></>}>
    <Legend items={[{label:en?'ordinary SGD':'SGD ordinario',color:'var(--viz-2)',kind:'line'},{label:en?'Riemannian SGD':'SGD riemanniano',color:'var(--viz-5)',kind:'line'}]}/>
    <Plot x={[-1.1,1.1]} y={[-1.1,1.1]} height={310} grid={false} axes={false} ariaLabel={en?'Optimizing a root and two children in the Poincaré disk':'Optimización de una raíz y dos hijos en el disco de Poincaré'}>
      <Curve points={boundary} color="var(--ink-2)"/>
      {[a,b].map((state,i)=><g key={i}><Segment from={state[0]} to={state[1]} color={i?'var(--viz-5)':'var(--viz-2)'}/><Segment from={state[0]} to={state[2]} color={i?'var(--viz-5)':'var(--viz-2)'}/>{state.map((p,j)=><PointMark key={j} at={p} color={i?'var(--viz-5)':'var(--viz-2)'} r={j===0?6:4}/>)}</g>)}
    </Plot>
  </Widget>;
}
