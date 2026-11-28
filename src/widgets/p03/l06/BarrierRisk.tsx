import { useMemo,useState } from 'react';
import { Widget,Slider,Readout,Plot,Curve,PointMark,Segment,Legend,num,type Vec2 } from '@/widgets/kit';
import { paths } from './paths';
import type {Locale} from '@/lib/i18n';

// Precios y errores de la ejecución documentada, 500000 trayectorias y semilla 26.
const data=[
 {B:110,h:.3267057836,l:.2229629308,se:.002253928},
 {B:115,h:1.1533073187,l:.9077714682,se:.004948402},
 {B:120,h:2.4863855839,l:2.1682014465,se:.007741572},
 {B:125,h:4.0002140999,l:3.6946649551,se:.009822533},
 {B:130,h:5.3147625923,l:5.1050405502,se:.010927024},
 {B:135,h:6.2638249397,l:6.1486310959,se:.011329637},
 {B:140,h:6.8582301140,l:6.7995920181,se:.011327217},
];
/** Compara los pagos discretos del experimento y cuatro trayectorias de cada modelo. */
export default function BarrierRisk({locale='es'}:{locale?:Locale}){
 const english=locale==='en';
 const [B,setB]=useState(120);const row=data.find(x=>x.B===B)!;
 const lines=useMemo(()=>({h:paths.heston.map(v=>v.map((y,i)=>[i/32,y] as Vec2)),l:paths.local.map(v=>v.map((y,i)=>[i/32,y] as Vec2))}),[]);
 return <Widget layout="bottom" hint={english?'Change B. Prices use all 256 discrete observations; plotted paths show only one point every eight steps and may hide crossings.':'Cambia B. Los precios usan todos los 256 controles discretos; las trayectorias dibujan solo un punto cada ocho pasos, por lo que pueden ocultar cruces.'} onReset={()=>setB(120)}
  controls={<Slider label={english?'Barrier B':'Barrera B'} min={110} max={140} step={5} value={B} onChange={setB} format={v=>num(v,0)}/>}
  readouts={<><Readout label="Heston" value={num(row.h,4)}/><Readout label="Local" value={num(row.l,4)}/><Readout label={english?'Paired difference':'Diferencia pareada'} value={num(row.h-row.l,4)}/><Readout label={english?'Difference SE':'SE de diferencia'} value={num(row.se,4)}/></>}>
  <Legend items={[{label:'Heston QE-M',color:'var(--viz-1)',kind:'line'},{label:'Local',color:'var(--viz-2)',kind:'line'},{label:english?'Barrier B':'Barrera B',color:'var(--ink-2)',kind:'line'}]}/>
  <strong>{english?'Up-and-out call price':'Precio de la up-and-out call'}</strong>
  <Plot x={[108,142]} y={[0,8]} equal={false} height={200} margin={{left:45,bottom:30}} xLabel="B" yLabel={english?'price':'precio'} ariaLabel={english?'Barrier price in both models':'Precio de la barrera en ambos modelos'}>
   <Curve points={data.map(r=>[r.B,r.h] as Vec2)} color="var(--viz-1)"/><Curve points={data.map(r=>[r.B,r.l] as Vec2)} color="var(--viz-2)"/>
   <PointMark at={[B,row.h]} color="var(--viz-1)"/><PointMark at={[B,row.l]} color="var(--viz-2)"/>
  </Plot>
  <div style={{marginTop:'1.2rem'}}><strong>{english?'Four Heston paths':'Cuatro trayectorias Heston'}</strong></div>
  <Plot x={[0,1]} y={[45,150]} equal={false} height={200} margin={{left:45,bottom:30}} xLabel="T" yLabel="S" ariaLabel={english?'Sampled Heston paths':'Trayectorias Heston muestreadas'}>
   <Segment from={[0,B]} to={[1,B]} color="var(--ink-2)" dashed/>{lines.h.map((v,i)=><Curve key={i} points={v} color="var(--viz-1)" opacity={.65}/>)}
  </Plot>
  <div style={{marginTop:'1.2rem'}}><strong>{english?'Four local paths':'Cuatro trayectorias locales'}</strong></div>
  <Plot x={[0,1]} y={[45,150]} equal={false} height={200} margin={{left:45,bottom:30}} xLabel="T" yLabel="S" ariaLabel={english?'Sampled local paths':'Trayectorias locales muestreadas'}>
   <Segment from={[0,B]} to={[1,B]} color="var(--ink-2)" dashed/>{lines.l.map((v,i)=><Curve key={i} points={v} color="var(--viz-2)" opacity={.65}/>)}
  </Plot>
 </Widget>;
}
