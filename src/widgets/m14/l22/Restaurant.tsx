import type { Locale } from '@/lib/i18n';
import { useMemo,useState } from 'react';
import { Widget,Plot,PointMark,Slider,Segmented,Readout,num,rng,type Vec2 } from '@/widgets/kit';
import {useWidgetLocale} from '@/widgets/kit/locale';
const generator=rng(224),centers:Vec2[]=[[-2,-1],[0,2],[2,-1]];
const data=Array.from({length:36},(_,i):Vec2=>{const c=centers[i%3];return [c[0]+.5*generator.normal(),c[1]+.5*generator.normal()];});
const colors=['var(--viz-1)','var(--viz-2)','var(--viz-3)','var(--viz-4)','var(--viz-5)','var(--viz-6)','var(--viz-7)'];
export default function Restaurant({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [alpha,setAlpha]=useState(1),[n,setN]=useState(50),[sweeps,setSweeps]=useState(10),[mode,setMode]=useState<'crp'|'mixture'>('crp');
 const out=useMemo(()=>{
  const r=rng(225),tables:number[]=[];for(let i=0;i<n;i++){const u=r.uniform()*(i+alpha);let v=0,chosen=tables.length;for(let k=0;k<tables.length;k++){v+=tables[k];if(u<v){chosen=k;break;}}if(chosen===tables.length)tables.push(1);else tables[chosen]++;}
  const assignment=Array(data.length).fill(0);let nextId=1;
  const normalDensity=(x:Vec2,mu:Vec2,varr:number)=>Math.exp(-((x[0]-mu[0])**2+(x[1]-mu[1])**2)/(2*varr))/(2*Math.PI*varr);
  for(let pass=0;pass<sweeps;pass++)for(let i=0;i<data.length;i++){
   const groups=Array.from(new Set(assignment.filter((_,j)=>j!==i))),weights=groups.map(id=>{const members=data.filter((_,j)=>j!==i&&assignment[j]===id),variance=1/(1/9+members.length/.25),mu:Vec2=[variance*members.reduce((s,x)=>s+x[0],0)/.25,variance*members.reduce((s,x)=>s+x[1],0)/.25];return members.length*normalDensity(data[i],mu,.25+variance);});
   weights.push(alpha*normalDensity(data[i],[0,0],9.25));const total=weights.reduce((a,b)=>a+b,0);let u=r.uniform()*total,index=weights.length-1;for(let j=0;j<weights.length;j++){u-=weights[j];if(u<=0){index=j;break;}}assignment[i]=index===groups.length?nextId++:groups[index];
  }
  return {tables,assignment,groups:Array.from(new Set(assignment)),expected:Array.from({length:n},(_,i)=>alpha/(alpha+i)).reduce((a,b)=>a+b,0)};
 },[alpha,n,sweeps]);
 return <Widget locale={localeOverride} layout="bottom" hint={en?'The restaurant simulates the prior. The mixture uses synthetic 2D data and variance 0.25; labels can be permuted and colors repeat if there are more than seven groups.':'El restaurante simula el prior. La mezcla usa datos 2D sintéticos y varianza 0.25; las etiquetas se pueden permutar y los colores se repiten si hay más de siete grupos.'} onReset={()=>{setAlpha(1);setN(50);setSweeps(10);setMode('crp');}}
 controls={<><Segmented label={en?'View':'Vista'} value={mode} onChange={setMode} options={[{value:'crp',label:en?'Restaurant':'Restaurante'},{value:'mixture',label:en?'2D mixture':'Mezcla 2D'}]}/><Slider label={en?'Concentration α':'Concentración α'} min={.2} max={5} step={.2} value={alpha} onChange={setAlpha}/>{mode==='crp'?<Slider label={en?'Customers':'Clientes'} min={5} max={200} step={5} value={n} onChange={setN}/>:<Slider label={en?'Gibbs sweeps':'Barridos de Gibbs'} min={1} max={50} step={1} value={sweeps} onChange={setSweeps}/>}</>}
 readouts={mode==='crp'?<><Readout label={en?'Observed tables':'Mesas observadas'} value={String(out.tables.length)}/><Readout label={en?'Expected tables':'Esperanza de mesas'} value={num(out.expected,2)}/></>:<Readout label={en?'Occupied groups':'Grupos ocupados'} value={String(out.groups.length)}/> }>
 {mode==='crp'?<div style={{display:'flex',gap:'.5rem',flexWrap:'wrap',padding:'1rem'}}>{out.tables.map((size,i)=><div key={i} style={{border:'1px solid var(--line)',borderRadius:'.4rem',padding:'.45rem',minWidth:'3.5rem',textAlign:'center',color:'var(--ink)'}}><strong>{i+1}</strong><br/>{size} {en?'people':'pers.'}</div>)}</div>:<Plot x={[-4,4]} y={[-3,4]} equal={false} height={280} xLabel="x₁" yLabel="x₂" ariaLabel={en?'Dirichlet mixture assignments':'Asignaciones de mezcla de Dirichlet'}>{data.map((p,i)=><PointMark key={i} at={p} color={colors[out.groups.indexOf(out.assignment[i])%colors.length]} r={5}/>)}</Plot>}
 </Widget>;
}
