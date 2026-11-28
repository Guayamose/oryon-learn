import type { Locale } from '@/lib/i18n';
import { useMemo,useState } from 'react';
import { Widget,Plot,Curve,PointMark,LineChart,Select,Slider,Readout,num,rng,type Vec2 } from '@/widgets/kit';
import {useWidgetLocale} from '@/widgets/kit/locale';
type Target='banana'|'ring'|'bimodal'|'correlated';
function logp(x:number,y:number,kind:Target){
 if(kind==='banana')return -.125*x*x-.5*(y-.25*(x*x-4))**2;
 if(kind==='ring')return -.5*((Math.hypot(x,y)-2)/.35)**2;
 if(kind==='correlated')return -.5*(x*x+y*y-1.9*x*y)/(1-.95**2);
 const a=-.5*((x-2)**2+y*y)/.36,b=-.5*((x+2)**2+y*y)/.36,m=Math.max(a,b);return m+Math.log(Math.exp(a-m)+Math.exp(b-m));
}
export default function RandomWalk({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [kind,setKind]=useState<Target>('banana'),[scale,setScale]=useState(.8);
 const out=useMemo(()=>{
  const rg=rng(2121),path:Vec2[]=[],n=1800;let x=kind==='ring'?2:kind==='bimodal'?-2:0,y=0,lp=logp(x,y,kind),accept=0;
  for(let i=0;i<n;i++){const u=x+scale*rg.normal(),v=y+scale*rg.normal(),next=logp(u,v,kind);if(Math.log(rg.uniform())<Math.min(0,next-lp)){x=u;y=v;lp=next;accept++;}path.push([x,y]);}
  const values=path.map(p=>p[0]),mean=values.reduce((a,b)=>a+b,0)/n,v=values.reduce((a,b)=>a+(b-mean)**2,0),acf=Array.from({length:41},(_,lag)=>[lag,values.slice(0,n-lag).reduce((s,x,i)=>s+(x-mean)*(values[i+lag]-mean),0)/v] as [number,number]);
  return {path,accept:accept/n,acf};
 },[kind,scale]);
 const trace=out.path.map((p,i)=>[i,p[0]] as [number,number]);
 return <Widget locale={localeOverride} layout="bottom" hint={en?'The plane shows the last 250 steps; trace and autocorrelation use all 1800, without discarding warmup.':'El plano muestra los últimos 250 pasos; la traza y la autocorrelación usan los 1800, sin descartar calentamiento.'} onReset={()=>{setKind('banana');setScale(.8);}}
 controls={<><Select label={en?'Target':'Objetivo'} value={kind} onChange={v=>setKind(v as Target)} options={[{value:'banana',label:en?'Banana':'Plátano'},{value:'ring',label:en?'Ring':'Rosquilla'},{value:'bimodal',label:'Bimodal'},{value:'correlated',label:en?'Correlated Gaussian':'Gaussiana correlacionada'}]}/><Slider label={en?'Proposal standard deviation':'Desviación de propuesta'} min={.1} max={3} step={.1} value={scale} onChange={setScale}/></>}
 readouts={<><Readout label={en?'Acceptance':'Aceptación'} value={num(out.accept,3)}/><Readout label={en?'Steps':'Pasos'} value="1800"/></>}>
 <Plot x={[-5,5]} y={[-5,5]} equal={false} height={260} xLabel="x" yLabel="y" ariaLabel={en?'Last 250 Metropolis steps':'Últimos 250 pasos de Metropolis'}><Curve points={out.path.slice(-250)} color="var(--viz-1)" width={1} opacity={.7}/><PointMark at={out.path[out.path.length-250]} color="var(--viz-2)" r={4}/><PointMark at={out.path[out.path.length-1]} color="var(--viz-5)" r={4}/></Plot>
 <div style={{padding:'1.4rem .6rem .4rem',fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en?'Trace of the first coordinate':'Traza de la primera coordenada'}</div><LineChart series={[{name:'x',points:trace,color:'var(--viz-1)'}]} x={{label:en?'Iteration':'Iteración'}} y={{label:'x'}} height={170}/>
 <div style={{padding:'.4rem .6rem',fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en?'Empirical autocorrelation of x':'Autocorrelación empírica de x'}</div><LineChart series={[{name:en?'Autocorrelation':'Autocorrelación',points:out.acf,color:'var(--viz-2)'}]} x={{label:en?'Lag':'Retardo'}} y={{label:en?'Autocorrelation':'Autocorrelación'}} height={170}/>
 </Widget>;
}
