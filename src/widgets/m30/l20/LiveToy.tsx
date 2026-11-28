import {useState} from 'react';
import {Widget, Slider, Button, Readout, rng, num, r2} from '@/widgets/kit';

type State={w:number[][],b:number[],step:number,seed:number};
const initial=():State=>({w:[[.2,-.1,.13,.08,-.17],[.1,.19,-.14,.16,-.05]],b:[0,0,0,0,0],step:0,seed:20});
/** Descenso estocástico real en el navegador para el modelo con pesos ligados. */
export default function LiveToy({locale='es'}:{locale?:'es'|'en'}){const en=locale==='en';
 const [s,setS]=useState(.9); const [state,setState]=useState<State>(initial);
 const advance=()=>{const gen=rng(state.seed); const w=state.w.map(a=>[...a]), b=[...state.b];
  for(let step=0;step<100;step++){
   const gw=[Array(5).fill(0),Array(5).fill(0)],gb=Array(5).fill(0);
   for(let sample=0;sample<96;sample++){
    const x=Array.from({length:5},()=>gen.uniform()>s?gen.uniform():0);
    const h=[0,1].map(a=>w[a].reduce((sum,v,i)=>sum+v*x[i],0));
    const dz=x.map((v,i)=>{const z=h[0]*w[0][i]+h[1]*w[1][i]+b[i];return z>0?2*(z-v)/96:0});
    for(let i=0;i<5;i++){gb[i]+=dz[i];for(let a=0;a<2;a++) gw[a][i]+=h[a]*dz[i]+dz.reduce((sum,v,j)=>sum+v*w[a][j],0)*x[i];}
   }
   for(let i=0;i<5;i++){b[i]-=.12*gb[i];for(let a=0;a<2;a++)w[a][i]-=.12*gw[a][i];}
  }
  setState({w,b,step:state.step+100,seed:state.seed+1});
 };
 const dims=state.w[0].map((_,i)=>{const ni=state.w[0][i]**2+state.w[1][i]**2;const den=state.w[0].reduce((acc,__,j)=>acc+(state.w[0][i]*state.w[0][j]+state.w[1][i]*state.w[1][j])**2,0);return den>1e-12?ni*ni/den:0});
 return <Widget layout="bottom" hint={en?"Train in blocks, change sparsity and compare dimensions. Reset to compare from the same starting point.":"Entrena por bloques, cambia la dispersión y compara dimensiones. Restablece para comparar desde el mismo punto."} onReset={()=>{setState(initial());setS(.9)}} controls={<><Slider label={en?"Zero probability S":"Probabilidad de cero S"} min={0} max={.97} step={.01} value={s} onChange={setS}/><Button onClick={advance}>{en?"Train 100 steps":"Entrenar 100 pasos"}</Button></>} readouts={<><Readout label={en?"Steps":"Pasos"} value={String(state.step)}/><Readout label={en?"Sum of dimensionalities":"Suma de dimensionalidades"} value={num(dims.reduce((a,b)=>a+b,0),2)}/></>}>
  <div><svg viewBox="0 0 240 240" role="img" aria-label={en?"Columns of W during training":"Columnas de W durante el entrenamiento"} style={{display:'block',width:'100%',maxWidth:'320px',margin:'auto'}}><circle cx="120" cy="120" r="75" fill="none" stroke="var(--line)"/><line x1="20" x2="220" y1="120" y2="120" stroke="var(--line)"/><line x1="120" x2="120" y1="20" y2="220" stroke="var(--line)"/>{state.w[0].map((x,i)=><g key={i}><line x1="120" y1="120" x2={r2(120+75*x)} y2={r2(120-75*state.w[1][i])} stroke={`var(--viz-${i+1})`} strokeWidth="3"/><text x={r2(125+75*x)} y={r2(115-75*state.w[1][i])} fill="var(--ink)" fontSize="12">{i+1}</text></g>)}</svg><div style={{display:'flex',flexWrap:'wrap',justifyContent:'center',gap:'.75rem',padding:'0 1rem 1rem'}}>{dims.map((v,i)=><span key={i}>D{i+1}: {num(v,2)}</span>)}</div></div>
 </Widget>;
}
