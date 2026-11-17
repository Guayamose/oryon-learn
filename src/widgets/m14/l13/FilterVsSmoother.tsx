import {useMemo,useState} from 'react';
import {Widget,Toggle,Readout,LineChart} from '@/widgets/kit';
import {gapData,local} from './lib';
const data=gapData();
export default function FilterVsSmoother(){
 const [filter,setFilter]=useState(true),[smooth,setSmooth]=useState(true),v=useMemo(()=>local(data.obs,.1,.5),[]);
 const pts=(a:number[])=>a.map((x,i)=>[i+1,x] as [number,number]),band=(m:number[],p:number[])=>m.map((x,i)=>[i+1,x-1.96*Math.sqrt(p[i]),x+1.96*Math.sqrt(p[i])] as [number,number,number]);
 return <Widget layout="bottom" hint="Alterna filtro y suavizador. En el hueco no hay observaciones entre los pasos 26 y 45." onReset={()=>{setFilter(true);setSmooth(true);}} controls={<><Toggle label="Mostrar filtro" checked={filter} onChange={setFilter}/><Toggle label="Mostrar suavizador" checked={smooth} onChange={setSmooth}/></>} readouts={<><Readout label="Varianza filtrada en centro del hueco" value={v.fp[34].toFixed(3)}/><Readout label="Varianza suavizada en centro" value={v.sp[34].toFixed(3)}/></>}>
 <LineChart height={270} x={{label:'tiempo'}} y={{label:'estado'}} series={[{name:'Trayectoria sintética',points:pts(data.truth),color:'var(--ink-2)'},{name:'Medidas antes del hueco',points:data.obs.slice(0,25).map((x,i)=>[i+1,x!] as [number,number]),color:'var(--ink-3)',dashed:true},{name:'Medidas después del hueco',points:data.obs.slice(45).map((x,i)=>[i+46,x!] as [number,number]),color:'var(--ink-3)',dashed:true},...(filter?[{name:'Filtro ±1.96σ',points:pts(v.fm),band:band(v.fm,v.fp),color:'var(--viz-1)'}]:[]),...(smooth?[{name:'Suavizador ±1.96σ',points:pts(v.sm),band:band(v.sm,v.sp),color:'var(--viz-5)'}]:[])]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>Paseo aleatorio sintético con q=0.1, r=0.5 y semilla 19; el intervalo 26 a 45 está oculto. Las líneas de medidas unen puntos dentro de cada tramo. Las bandas son marginales gaussianas condicionadas a parámetros conocidos; el suavizador usa también las observaciones posteriores.</p>
 </Widget>;
}
