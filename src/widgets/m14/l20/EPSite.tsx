import type { Locale } from '@/lib/i18n';
import { useMemo,useState } from 'react';
import { Widget,LineChart,Slider,Button,Readout,num } from '@/widgets/kit';
import { grid } from '../l16/lib';
import { fitClass } from './lib';
import {useWidgetLocale} from '@/widgets/kit/locale';
const xs=[-2.8,-1.6,-.8,.4,1.2,2.5],ys=[0,0,1,0,1,1],z=grid(-5,5,201);
const gauss=(x:number,m:number,v:number)=>Math.exp(-.5*(x-m)**2/v)/Math.sqrt(2*Math.PI*v);
/** Cavidad, inclinada y proyección en una actualización de EP. */
export default function EPSite({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [index,setIndex]=useState(1),[sweep,setSweep]=useState(1);
 const s=useMemo(()=>fitClass(xs,ys,'ep',index-1,sweep).site!,[index,sweep]);
 const series=[{name:en?'Cavity':'Cavidad',color:'var(--viz-1)',points:z.map(x=>[x,gauss(x,s.m,s.v)] as [number,number])},{name:en?'Tilted':'Inclinada',color:'var(--viz-2)',points:z.map(x=>[x,gauss(x,s.m,s.v)/(1+Math.exp(-(2*s.y-1)*x)) / Math.max(1e-12, /* normalizador por integración */ z.reduce((a,u)=>a+gauss(u,s.m,s.v)/(1+Math.exp(-(2*s.y-1)*u))*(10/200),0))] as [number,number])},{name:en?'Gaussian projection':'Proyección gaussiana',color:'var(--viz-5)',points:z.map(x=>[x,gauss(x,s.mt,s.vt)] as [number,number])}];
 return <Widget locale={localeOverride} layout="bottom" hint={en?'Advance EP sweeps and select a site. The new local approximation matches the tilted mean and variance.':'Avanza pasadas de EP y selecciona el sitio. La nueva aproximación local iguala media y varianza de la inclinada.'} onReset={()=>{setIndex(1);setSweep(1);}}
 controls={<><Slider label={en?'Site':'Sitio'} min={1} max={6} step={1} value={index} onChange={setIndex}/><Slider label={en?'Sweeps':'Pasadas'} min={1} max={15} step={1} value={sweep} onChange={setSweep}/><Button onClick={()=>setSweep(Math.min(15,sweep+1))}>{en?'Advance sweep':'Avanzar pasada'}</Button></>}
 readouts={<><Readout label={en?'Label':'Etiqueta'} value={String(s.y)}/><Readout label={en?'Tilted mean':'Media inclinada'} value={num(s.mt,3)}/><Readout label={en?'Tilted variance':'Varianza inclinada'} value={num(s.vt,3)}/><Readout label={en?'Proposed site precision':'Precisión de sitio propuesta'} value={num(1/s.vt-1/s.v,3)}/></>}>
 <LineChart series={series} x={{label:en?'Site latent value':'Valor latente del sitio'}} y={{label:en?'Density':'Densidad'}} height={260}/>
 </Widget>;
}
