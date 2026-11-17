import { useState } from 'react';
import { Widget, Slider, Select, Readout } from '@/widgets/kit';
import data from './results.json';

const pos=[[100,60],[340,60],[220,170],[220,290]];
export default function PCStepper(){
 const [n,setN]=useState('300'),[alpha,setAlpha]=useState('0.05'),[step,setStep]=useState(0);
 const row=data.stepper.find(r=>r.n===Number(n)&&r.alpha===Number(alpha))!;
 const final=step>=row.trace.length;const stage=final?null:row.trace[step];
 const graph=final?row.oriented:stage!.adj;
 const edges=[];for(let i=0;i<4;i++)for(let j=i+1;j<4;j++)if(graph[i][j]||graph[j][i])edges.push([i,j] as const);
 return <Widget layout="bottom" hint="Datos gaussianos simulados y estandarizados, semilla 950. Se muestran primero eliminaciones PC estables por tamaño de conjunto condicionante y después las orientaciones; SHD compara el resultado final con el CPDAG verdadero." onReset={()=>{setN('300');setAlpha('0.05');setStep(0);}} controls={<><Select label="Observaciones" value={n} options={[{value:'100',label:'100'},{value:'300',label:'300'},{value:'1000',label:'1000'}]} onChange={v=>{setN(v);setStep(0);}}/><Select label="Nivel del test" value={alpha} options={[{value:'0.01',label:'0.01'},{value:'0.05',label:'0.05'},{value:'0.1',label:'0.10'}]} onChange={v=>{setAlpha(v);setStep(0);}}/><Slider label="Paso" value={step} min={0} max={row.trace.length} step={1} onChange={setStep}/></>} readouts={<><Readout label="Aristas actuales" value={String(edges.length)}/><Readout label="SHD final al CPDAG real" value={String(row.shd)}/><Readout label="Etapa" value={final?'Orientación':stage!.depth<0?'Grafo completo':`Condicionantes: ${stage!.depth}`}/></>}>
 <svg viewBox="0 0 440 360" role="img" aria-label="Grafo PC con cuatro variables: líneas sin flecha indican orientación indeterminada" style={{width:'100%',height:'auto',maxHeight:360}}>
  <defs><marker id="pc-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 Z" fill="var(--ink)"/></marker></defs>
  {edges.map(([i,j])=>{let a=i,b=j;if(graph[j][i]&&!graph[i][j]){a=j;b=i;}const [x1,y1]=pos[a],[x2,y2]=pos[b],dx=x2-x1,dy=y2-y1,length=Math.hypot(dx,dy),sx=x1+dx/length*24,sy=y1+dy/length*24,ex=x2-dx/length*25,ey=y2-dy/length*25;return <line key={`${i}-${j}`} x1={sx.toFixed(2)} y1={sy.toFixed(2)} x2={ex.toFixed(2)} y2={ey.toFixed(2)} stroke="var(--ink)" strokeWidth="2.5" markerEnd={graph[a][b]&&!graph[b][a]?'url(#pc-arrow)':undefined}/>;})}
  {pos.map(([x,y],i)=><g key={i}><circle cx={x} cy={y} r="23" fill="var(--surface)" stroke="var(--viz-1)" strokeWidth="3"/><text x={x} y={y+7} textAnchor="middle" fill="var(--ink)" fontSize="21">X{i+1}</text></g>)}
 </svg><p>{final?'Flechas: orientaciones inferidas; una línea sin flecha representa una orientación no identificada.':stage!.depth<0?'El algoritmo empieza con todas las parejas conectadas.':`Aristas eliminadas en esta etapa: ${stage!.removed.length}.`}</p>
 <p>El DAG generador tiene X1→X3, X2→X3, X3→X4 y X1→X4. El SHD usa su clase de equivalencia, no exige orientar aristas que los datos no identifican.</p>
 </Widget>;
}
