import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout, num, r2 } from '@/widgets/kit';
type Method='ficticio'|'hedge'|'gradiente';
const uniform=[1/3,1/3,1/3];
function project(v:number[]){const u=[...v].sort((a,b)=>b-a);let sum=0,rho=0;for(let j=0;j<u.length;j++){sum+=u[j];if(u[j]>(sum-1)/(j+1))rho=j+1;}const threshold=(u.slice(0,rho).reduce((a,b)=>a+b,0)-1)/rho;return v.map(x=>Math.max(0,x-threshold));}
function softmax(v:number[]){const max=Math.max(...v),z=v.map(x=>Math.exp(x-max)),sum=z.reduce((a,b)=>a+b,0);return z.map(x=>x/sum);}
function solve(method:Method,T:number,eta:number,bias:number){
 const A=[[0,-bias,1],[bias,0,-1],[-1,1,0]],mul=(m:number[][],v:number[])=>m.map(row=>row.reduce((s,a,j)=>s+a*v[j],0)),AT=A[0].map((_,j)=>A.map(r=>r[j]));
 let x=[.7,.2,.1],y=[.2,.6,.2],sx=[0,0,0],sy=[0,0,0],gx=[0,0,0],gy=[0,0,0];const path:number[][]=[];
 for(let t=1;t<=T;t++){
  const u=mul(A,y),v=mul(AT,x);sx=sx.map((a,i)=>a+x[i]);sy=sy.map((a,i)=>a+y[i]);path.push(x);
  if(method==='hedge'){gx=gx.map((a,i)=>a+u[i]);gy=gy.map((a,i)=>a-v[i]);x=softmax(gx.map(q=>eta*q));y=softmax(gy.map(q=>eta*q));}
  else if(method==='ficticio'){const ux=mul(A,sy.map(q=>q/t)),uy=mul(AT,sx.map(q=>q/t));const bx=ux.indexOf(Math.max(...ux)),by=uy.indexOf(Math.min(...uy));x=uniform.map((_,i)=>Number(i===bx));y=uniform.map((_,i)=>Number(i===by));}
  else{x=project(x.map((q,i)=>q+eta*u[i]));y=project(y.map((q,i)=>q-eta*v[i]));}
 }
 const bx=sx.map(q=>q/T),by=sy.map(q=>q/T),gap=Math.max(...mul(A,by))-Math.min(...mul(AT,bx));return {x,bx,gap,path};
}
const point=(v:number[])=>[r2(60+480*(v[1]+v[2]/2)),r2(255-210*v[2])] as const;
export default function RpsDynamics({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const en = locale === 'en';
 const [method,setMethod]=useState<Method>('hedge'),[steps,setSteps]=useState(200),[eta,setEta]=useState(.1),[bias,setBias]=useState(1);const result=useMemo(()=>solve(method,steps,eta,bias),[method,steps,eta,bias]);
 const points=result.path.map(point).map(p=>p.join(',')).join(' '),last=point(result.x),average=point(result.bx);
 return <Widget hint={en ? "Change dynamics, step size and payoff; the line shows the maximizer’s strategies, the circle their average." : "Cambia dinámica, paso y pago; la línea muestra las estrategias del maximizador, el círculo su media."} onReset={()=>{setMethod('hedge');setSteps(200);setEta(.1);setBias(1)}} controls={<><Segmented label={en ? "Dynamics" : "Dinámica"} value={method} onChange={setMethod} options={[{value:'ficticio',label:(en ? "Fictitious play" : 'Ficticio')},{value:'hedge',label:'Hedge'},{value:'gradiente',label:(en ? "Gradient" : 'Gradiente')}]} /><Slider label={en ? "Iterations" : "Iteraciones"} min={1} max={1000} step={1} value={steps} onChange={setSteps} /><Slider label={en ? "Step size" : "Paso"} min={.01} max={.5} step={.01} value={eta} onChange={setEta} /><Slider label={en ? "Rock-paper pair payoff" : "Pago del par piedra-papel"} min={.2} max={2} step={.1} value={bias} onChange={setBias} /></>} readouts={<><Readout label={en ? "Average-strategy gap" : "Brecha de las medias"} value={num(result.gap,4)} /><Readout label={en ? "Next strategy" : "Siguiente estrategia"} value={result.x.map(x=>num(x,2)).join(' / ')} /><Readout label={en ? "Average strategy" : "Estrategia media"} value={result.bx.map(x=>num(x,2)).join(' / ')} /></>}>
 <svg viewBox="0 0 600 300" role="img" aria-label={en ? "Strategy trajectory in a simplex" : "Trayectoria de estrategias en un símplex"} style={{width:'100%',height:'auto'}}><polygon points="60,255 540,255 300,45" fill="var(--surface-2)" stroke="var(--line)" /><polyline points={points} fill="none" stroke="var(--viz-1)" strokeWidth="2" /><polygon points={`${last[0]},${last[1]-7} ${last[0]-7},${last[1]+6} ${last[0]+7},${last[1]+6}`} fill="var(--viz-8)" /><circle cx={average[0]} cy={average[1]} r="6" fill="var(--viz-2)" /><text x="35" y="280" fill="var(--ink)" fontSize="15">{en ? "Rock" : "Piedra"}</text><text x="505" y="280" fill="var(--ink)" fontSize="15">{en ? "Paper" : "Papel"}</text><text x="280" y="30" fill="var(--ink)" fontSize="15">{en ? "Scissors" : "Tijera"}</text></svg>
 <p style={{padding:'0 .7rem .4rem',color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en ? "Blue: trajectory; red triangle: next strategy; orange circle: average play. Step size does not change fictitious play." : "Azul: trayectoria; triángulo rojo: siguiente estrategia; círculo naranja: media de las jugadas. El paso no modifica el juego ficticio."}</p>
 </Widget>;
}
