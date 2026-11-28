import type { Locale } from '@/lib/i18n';
import { useMemo,useState } from 'react';
import { Widget,Plot,Curve,PointMark,LineChart,Slider,Segmented,Readout,num,rng,type Vec2 } from '@/widgets/kit';
import {useWidgetLocale} from '@/widgets/kit/locale';
function ess(x:number[]){const n=x.length,m=x.reduce((a,b)=>a+b,0)/n,v=x.reduce((a,b)=>a+(b-m)**2,0);let sum=0;for(let lag=1;lag<200;lag++){let s=0;for(let i=0;i<n-lag;i++)s+=(x[i]-m)*(x[i+lag]-m);const r=s/v;if(r<0)break;sum+=r;}return Math.min(n,n/(1+2*sum));}
export default function GibbsGaussian({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [rho,setRho]=useState(.9),[method,setMethod]=useState<'component'|'block'>('component');
 const out=useMemo(()=>{const rg=rng(222),path:Vec2[]=[],xs:number[]=[];let x=0,y=0;const sd=Math.sqrt(1-rho*rho);for(let t=0;t<2000;t++){if(method==='component'){x=rho*y+sd*rg.normal();if(t<150)path.push([x,y]);y=rho*x+sd*rg.normal();if(t<150)path.push([x,y]);}else{x=rg.normal();y=rho*x+sd*rg.normal();if(t<150)path.push([x,y]);}xs.push(x);}return {path,xs,ess:ess(xs)};},[rho,method]);
 return <Widget locale={localeOverride} layout="bottom" hint={en?'The plane shows the first 150 iterations. ESS uses 2000 x values and a truncated autocorrelation sum; block samples are independent in this particular case.':'El plano muestra las primeras 150 iteraciones. El ESS usa 2000 valores de x y una suma truncada de autocorrelaciones; las muestras en bloque son independientes en este caso concreto.'} onReset={()=>{setRho(.9);setMethod('component');}}
 controls={<><Slider label={en?'Correlation ρ':'Correlación ρ'} min={0} max={.99} step={.01} value={rho} onChange={setRho}/><Segmented label={en?'Update':'Actualización'} value={method} onChange={setMethod} options={[{value:'component',label:en?'Coordinates':'Coordenadas'},{value:'block',label:en?'Joint block':'Bloque conjunto'}]}/></>} readouts={<Readout label={en?'Approximate ESS for x':'ESS aproximado para x'} value={num(out.ess,0)}/> }>
 <Plot x={[-4,4]} y={[-4,4]} equal={false} height={270} xLabel="x" yLabel="y" ariaLabel={en?'Gibbs path':'Camino de Gibbs'}><Curve points={out.path} color="var(--viz-1)" width={1} opacity={.7}/><PointMark at={out.path[out.path.length-1]} color="var(--viz-2)" r={4}/></Plot>
 <div style={{padding:'1rem .6rem .4rem',fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en?'Trace of the first coordinate':'Traza de la primera coordenada'}</div><LineChart series={[{name:'x',points:out.xs.map((v,i)=>[i,v]),color:'var(--viz-2)'}]} x={{label:en?'Sweep':'Barrido'}} y={{label:'x'}} height={170}/>
 </Widget>;
}
