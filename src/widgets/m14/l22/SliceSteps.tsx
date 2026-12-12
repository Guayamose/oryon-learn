import type { Locale } from '@/lib/i18n';
import { useMemo,useState } from 'react';
import { Widget,Plot,Curve,PointMark,Slider,Button,Readout,num,rng,type Vec2 } from '@/widgets/kit';
import { grid } from '../l16/lib';
import {useWidgetLocale} from '@/widgets/kit/locale';
const f=(x:number)=>.5*Math.exp(-.5*(x+2)**2)+.5*Math.exp(-.5*(x-2)**2),xs=grid(-6,6,240);
type State={left:number,right:number,height:number,candidate:number|null,description:string};
function steps(x:number){
 const r=rng(226),height=f(x)*r.uniform(),w=1,first=x-r.uniform()*w;let left=first,right=first+w;const states:State[]=[{left,right,height,candidate:null,description:'Altura y primer intervalo'}];
 while(f(left)>height&&left>-12){left-=w;states.push({left,right,height,candidate:null,description:'Expandir por la izquierda'});}
 while(f(right)>height&&right<12){right+=w;states.push({left,right,height,candidate:null,description:'Expandir por la derecha'});}
 for(let i=0;i<100;i++){const candidate=left+r.uniform()*(right-left);if(f(candidate)>=height){states.push({left,right,height,candidate,description:'Aceptar'});break;}states.push({left,right,height,candidate,description:'Rechazar y contraer'});if(candidate<x)left=candidate;else right=candidate;}
 return states;
}
export default function SliceSteps({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [x,setX]=useState(-2),[index,setIndex]=useState(0),all=useMemo(()=>steps(x),[x]),s=all[Math.min(index,all.length-1)];
 return <Widget locale={localeOverride} layout="bottom" hint={en?'Advance through expansion and proposals; rejection shrinks the corresponding side without excluding the current point.':'Avanza por la expansión y las propuestas; al rechazar se contrae el lado correspondiente sin excluir el punto actual.'} onReset={()=>{setX(-2);setIndex(0);}}
 controls={<><Slider label={en?'Initial point':'Punto inicial'} min={-4} max={4} step={.2} value={x} onChange={v=>{setX(v);setIndex(0);}}/><Button onClick={()=>setIndex(Math.min(all.length-1,index+1))}>{en?'Advance':'Avanzar'}</Button><Button onClick={()=>setIndex(0)}>{en?'Return to start':'Volver al inicio'}</Button></>}
 readouts={<><Readout label={en?'Step':'Paso'} value={`${Math.min(index+1,all.length)} / ${all.length}`}/><Readout label={en?'Action':'Acción'} value={en?({'Altura y primer intervalo':'Height and first interval','Expandir por la izquierda':'Expand left','Expandir por la derecha':'Expand right','Aceptar':'Accept','Rechazar y contraer':'Reject and shrink'} as Record<string,string>)[s.description]:s.description}/><Readout label={en?'Height':'Altura'} value={num(s.height,3)}/></>}>
 <Plot x={[-6,6]} y={[0,.65]} equal={false} height={280} xLabel="x" yLabel={en?'Unnormalized density':'Densidad sin normalizar'} ariaLabel={en?'Slice sampling by expansion and shrinkage':'Slice sampling por expansión y contracción'}><Curve points={xs.map(x=>[x,f(x)] as Vec2)} color="var(--viz-1)"/><Curve points={[[Math.max(-6,s.left),s.height],[Math.min(6,s.right),s.height]]} color="var(--viz-2)" width={3}/><PointMark at={[x,f(x)]} color="var(--viz-5)" r={5} label={en?'initial':'inicial'}/>{s.candidate!==null&&<PointMark at={[s.candidate,s.height]} color="var(--viz-3)" r={6} hollow label={en?'proposal':'propuesta'}/>}</Plot>
 </Widget>;
}
