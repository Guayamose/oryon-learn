import type { Locale } from '@/lib/i18n';
import {useMemo,useState} from 'react';
import {Widget,Toggle,Readout,LineChart} from '@/widgets/kit';
import {gapData,local} from './lib';
import {useWidgetLocale} from '@/widgets/kit/locale';
const data=gapData();
export default function FilterVsSmoother({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [filter,setFilter]=useState(true),[smooth,setSmooth]=useState(true),v=useMemo(()=>local(data.obs,.1,.5),[]);
 const pts=(a:number[])=>a.map((x,i)=>[i+1,x] as [number,number]),band=(m:number[],p:number[])=>m.map((x,i)=>[i+1,x-1.96*Math.sqrt(p[i]),x+1.96*Math.sqrt(p[i])] as [number,number,number]);
 return <Widget locale={localeOverride} layout="bottom" hint={en?'Toggle filter and smoother. There are no observations in the gap between steps 26 and 45.':'Alterna filtro y suavizador. En el hueco no hay observaciones entre los pasos 26 y 45.'} onReset={()=>{setFilter(true);setSmooth(true);}} controls={<><Toggle label={en?'Show filter':'Mostrar filtro'} checked={filter} onChange={setFilter}/><Toggle label={en?'Show smoother':'Mostrar suavizador'} checked={smooth} onChange={setSmooth}/></>} readouts={<><Readout label={en?'Filtered variance at gap center':'Varianza filtrada en centro del hueco'} value={v.fp[34].toFixed(3)}/><Readout label={en?'Smoothed variance at center':'Varianza suavizada en centro'} value={v.sp[34].toFixed(3)}/></>}>
 <LineChart height={270} x={{label:en?'time':'tiempo'}} y={{label:en?'state':'estado'}} series={[{name:en?'Synthetic trajectory':'Trayectoria sintética',points:pts(data.truth),color:'var(--ink-2)'},{name:en?'Measurements before gap':'Medidas antes del hueco',points:data.obs.slice(0,25).map((x,i)=>[i+1,x!] as [number,number]),color:'var(--ink-3)',dashed:true},{name:en?'Measurements after gap':'Medidas después del hueco',points:data.obs.slice(45).map((x,i)=>[i+46,x!] as [number,number]),color:'var(--ink-3)',dashed:true},...(filter?[{name:en?'Filter ±1.96σ':'Filtro ±1.96σ',points:pts(v.fm),band:band(v.fm,v.fp),color:'var(--viz-1)'}]:[]),...(smooth?[{name:en?'Smoother ±1.96σ':'Suavizador ±1.96σ',points:pts(v.sm),band:band(v.sm,v.sp),color:'var(--viz-5)'}]:[])]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>{en?'Synthetic random walk with q=0.1, r=0.5 and seed 19; steps 26 through 45 are hidden. Measurement lines connect points within each segment. Bands are Gaussian marginals conditional on known parameters; the smoother also uses later observations.':'Paseo aleatorio sintético con q=0.1, r=0.5 y semilla 19; el intervalo 26 a 45 está oculto. Las líneas de medidas unen puntos dentro de cada tramo. Las bandas son marginales gaussianas condicionadas a parámetros conocidos; el suavizador usa también las observaciones posteriores.'}</p>
 </Widget>;
}
