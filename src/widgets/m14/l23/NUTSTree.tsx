import type { Locale } from '@/lib/i18n';
import {useWidgetLocale} from '@/widgets/kit/locale';
import { useMemo,useState } from 'react';
import { Widget,Plot,Curve,PointMark,Button,Readout,num,rng,type Vec2 } from '@/widgets/kit';
type State={q:number,p:number};
function leap(s:State,eps:number):State{const ph=s.p-eps*s.q/2,q=s.q+eps*ph;return {q,p:ph-eps*q/2};}
function trajectory(){
 const r=rng(231),initial={q:0,p:1.2},height=(initial.q**2+initial.p**2)/2-Math.log(r.uniform());let states:State[]=[initial],left=initial,right=initial;const stages=[{states:[...states],stop:false,depth:0,selected:initial}];
 for(let depth=0;depth<5;depth++){const forward=r.uniform()<.5,newstates:State[]=[];for(let j=0;j<2**depth;j++){if(forward){right=leap(right,.25);newstates.push(right);}else{left=leap(left,-.25);newstates.unshift(left);}}states=forward?[...states,...newstates]:[...newstates,...states];const delta=right.q-left.q,stop=delta*left.p<0||delta*right.p<0;const valid=states.filter(s=>(s.q*s.q+s.p*s.p)/2<=height);const selected=valid[Math.floor(r.uniform()*valid.length)];stages.push({states:[...states],stop,depth:depth+1,selected});if(stop)break;}
 return stages;
}
export default function NUTSTree({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const all=useMemo(trajectory,[]),[step,setStep]=useState(0),s=all[step];
 return <Widget locale={localeOverride} layout="bottom" hint={en?'Demonstration of growth and candidate selection below a height. It does not implement the full recursion and balanced selection of NUTS.':'Demostración del crecimiento y selección de candidatos bajo una altura. No implementa la recursión y la selección balanceada completas de NUTS.'} onReset={()=>setStep(0)} controls={<><Button onClick={()=>setStep(Math.min(all.length-1,step+1))}>{en?'Double':'Duplicar'}</Button><Button onClick={()=>setStep(0)}>{en?'Return to start':'Volver al inicio'}</Button></>} readouts={<><Readout label={en?'Depth':'Profundidad'} value={String(s.depth)}/><Readout label={en?'States':'Estados'} value={String(s.states.length)}/><Readout label={en?'U-turn':'Giro en U'} value={s.stop?(en?'Yes':'Sí'):'No'}/><Readout label={en?'Selected position':'Posición seleccionada'} value={num(s.selected.q,3)}/></>}>
 <div style={{maxWidth:420,margin:'0 auto'}}><Plot x={[-2,2]} y={[-2,2]} equal height={280} xLabel="q" yLabel="p" ariaLabel={en?'Illustrative doubling trajectory':'Trayectoria de duplicación ilustrativa'}><Curve points={s.states.map(v=>[v.q,v.p] as Vec2)} color="var(--viz-1)"/>{s.states.map((v,i)=><PointMark key={i} at={[v.q,v.p]} color="var(--viz-2)" r={3}/>)}<PointMark at={[s.selected.q,s.selected.p]} color="var(--viz-5)" r={6}/></Plot></div>
 </Widget>;
}
