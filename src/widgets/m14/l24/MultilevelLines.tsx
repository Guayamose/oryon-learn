import { useMemo,useState } from 'react';
import { Widget,Plot,Curve,PointMark,Slider,Segmented,Readout,Legend,num,rng,type Vec2 } from '@/widgets/kit';
const r=rng(2424),sizes=[3,5,12,35],beta=sizes.map(()=>[.7*r.normal(),1+.7*r.normal()] as Vec2),groups=sizes.map((n,i)=>Array.from({length:n},():Vec2=>{const x=3.6*r.uniform()-1.8;return [x,beta[i][0]+beta[i][1]*x+.4*r.normal()];}));
function fit(data:Vec2[],prior?:Vec2):Vec2{let a=prior?1/.49:0,b=0,c=prior?1/.49:0,u=prior?prior[0]/.49:0,v=prior?prior[1]/.49:0;for(const [x,y] of data){a+=1/.16;b+=x/.16;c+=x*x/.16;u+=y/.16;v+=x*y/.16;}const d=a*c-b*b;return [(c*u-b*v)/d,(a*v-b*u)/d];}
const global=fit(groups.flat()),individual=groups.map(g=>fit(g)),partial=groups.map(g=>fit(g,global)),colors=['var(--viz-1)','var(--viz-2)','var(--viz-3)','var(--viz-5)'];
export default function MultilevelLines(){
 const [mode,setMode]=useState<'pooled'|'unpooled'|'partial'>('partial'),[group,setGroup]=useState(1);
 const lines=useMemo(()=>mode==='pooled'?sizes.map(()=>global):mode==='unpooled'?individual:partial,[mode]);
 const yrange=Math.max(4,...groups.flat().map(p=>Math.abs(p[1])))+.5;
 return <Widget layout="bottom" hint="Datos sintéticos con tamaños 3, 5, 12 y 35. La agrupación parcial usa una normal centrada en la recta agrupada y escala fija 0.7; no estima hiperparámetros completos." onReset={()=>{setMode('partial');setGroup(1);}} controls={<><Segmented label="Modelo" value={mode} onChange={setMode} options={[{value:'pooled',label:'Completa'},{value:'unpooled',label:'Nula'},{value:'partial',label:'Parcial'}]}/><Slider label="Grupo mostrado" min={1} max={4} step={1} value={group} onChange={setGroup}/></>} readouts={<><Readout label="Datos del grupo" value={String(sizes[group-1])}/><Readout label="Intercepto mostrado" value={num(lines[group-1][0],2)}/><Readout label="Pendiente mostrada" value={num(lines[group-1][1],2)}/></>}>
 <Legend items={colors.map((color,i)=>({label:`Grupo ${i+1}`,color,kind:'line' as const}))}/><Plot x={[-2,2]} y={[-yrange,yrange]} equal={false} height={280} xLabel="Predictor" yLabel="Respuesta" ariaLabel="Rectas de cuatro grupos">{lines.map((b,i)=><Curve key={i} points={[[-2,b[0]-2*b[1]],[2,b[0]+2*b[1]]]} color={colors[i]} width={i===group-1?3:1.4} opacity={i===group-1?1:.55}/>)}{groups[group-1].map((p,i)=><PointMark key={i} at={p} color={colors[group-1]} r={3}/>)}</Plot>
 </Widget>;
}
