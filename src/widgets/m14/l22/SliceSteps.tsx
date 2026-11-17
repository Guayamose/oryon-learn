import { useMemo,useState } from 'react';
import { Widget,Plot,Curve,PointMark,Slider,Button,Readout,num,rng,type Vec2 } from '@/widgets/kit';
import { grid } from '../l16/lib';
const f=(x:number)=>.5*Math.exp(-.5*(x+2)**2)+.5*Math.exp(-.5*(x-2)**2),xs=grid(-6,6,240);
type State={left:number,right:number,height:number,candidate:number|null,description:string};
function steps(x:number){
 const r=rng(226),height=f(x)*r.uniform(),w=1,first=x-r.uniform()*w;let left=first,right=first+w;const states:State[]=[{left,right,height,candidate:null,description:'Altura y primer intervalo'}];
 while(f(left)>height&&left>-12){left-=w;states.push({left,right,height,candidate:null,description:'Expandir por la izquierda'});}
 while(f(right)>height&&right<12){right+=w;states.push({left,right,height,candidate:null,description:'Expandir por la derecha'});}
 for(let i=0;i<100;i++){const candidate=left+r.uniform()*(right-left);if(f(candidate)>=height){states.push({left,right,height,candidate,description:'Aceptar'});break;}states.push({left,right,height,candidate,description:'Rechazar y contraer'});if(candidate<x)left=candidate;else right=candidate;}
 return states;
}
export default function SliceSteps(){
 const [x,setX]=useState(-2),[index,setIndex]=useState(0),all=useMemo(()=>steps(x),[x]),s=all[Math.min(index,all.length-1)];
 return <Widget layout="bottom" hint="Avanza por la expansión y las propuestas; al rechazar se contrae el lado correspondiente sin excluir el punto actual." onReset={()=>{setX(-2);setIndex(0);}}
 controls={<><Slider label="Punto inicial" min={-4} max={4} step={.2} value={x} onChange={v=>{setX(v);setIndex(0);}}/><Button onClick={()=>setIndex(Math.min(all.length-1,index+1))}>Avanzar</Button><Button onClick={()=>setIndex(0)}>Volver al inicio</Button></>}
 readouts={<><Readout label="Paso" value={`${Math.min(index+1,all.length)} / ${all.length}`}/><Readout label="Acción" value={s.description}/><Readout label="Altura" value={num(s.height,3)}/></>}>
 <Plot x={[-6,6]} y={[0,.65]} equal={false} height={280} xLabel="x" yLabel="Densidad sin normalizar" ariaLabel="Slice sampling por expansión y contracción"><Curve points={xs.map(x=>[x,f(x)] as Vec2)} color="var(--viz-1)"/><Curve points={[[Math.max(-6,s.left),s.height],[Math.min(6,s.right),s.height]]} color="var(--viz-2)" width={3}/><PointMark at={[x,f(x)]} color="var(--viz-5)" r={5}/>{s.candidate!==null&&<PointMark at={[s.candidate,s.height]} color="var(--viz-3)" r={5}/>}</Plot>
 </Widget>;
}
