import { useMemo,useState } from 'react';
import { Widget,LineChart,Slider,Button,Readout,num } from '@/widgets/kit';
import { grid } from '../l16/lib';
import { fitClass } from './lib';
const xs=[-2.8,-1.6,-.8,.4,1.2,2.5],ys=[0,0,1,0,1,1],z=grid(-5,5,201);
const gauss=(x:number,m:number,v:number)=>Math.exp(-.5*(x-m)**2/v)/Math.sqrt(2*Math.PI*v);
/** Cavidad, inclinada y proyección en una actualización de EP. */
export default function EPSite(){
 const [index,setIndex]=useState(1),[sweep,setSweep]=useState(1);
 const s=useMemo(()=>fitClass(xs,ys,'ep',index-1,sweep).site!,[index,sweep]);
 const series=[{name:'Cavidad',color:'var(--viz-1)',points:z.map(x=>[x,gauss(x,s.m,s.v)] as [number,number])},{name:'Inclinada',color:'var(--viz-2)',points:z.map(x=>[x,gauss(x,s.m,s.v)/(1+Math.exp(-(2*s.y-1)*x)) / Math.max(1e-12, /* normalizador por integración */ z.reduce((a,u)=>a+gauss(u,s.m,s.v)/(1+Math.exp(-(2*s.y-1)*u))*(10/200),0))] as [number,number])},{name:'Proyección gaussiana',color:'var(--viz-5)',points:z.map(x=>[x,gauss(x,s.mt,s.vt)] as [number,number])}];
 return <Widget layout="bottom" hint="Avanza pasadas de EP y selecciona el sitio. La nueva aproximación local iguala media y varianza de la inclinada." onReset={()=>{setIndex(1);setSweep(1);}}
 controls={<><Slider label="Sitio" min={1} max={6} step={1} value={index} onChange={setIndex}/><Slider label="Pasadas" min={1} max={15} step={1} value={sweep} onChange={setSweep}/><Button onClick={()=>setSweep(Math.min(15,sweep+1))}>Avanzar pasada</Button></>}
 readouts={<><Readout label="Etiqueta" value={String(s.y)}/><Readout label="Media inclinada" value={num(s.mt,3)}/><Readout label="Varianza inclinada" value={num(s.vt,3)}/><Readout label="Precisión de sitio propuesta" value={num(1/s.vt-1/s.v,3)}/></>}>
 <LineChart series={series} x={{label:'Valor latente del sitio'}} y={{label:'Densidad'}} height={260}/>
 </Widget>;
}
