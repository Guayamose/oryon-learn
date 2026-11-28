import type { Locale } from '@/lib/i18n';
import {useMemo,useState} from 'react';
import {Widget,Slider,Toggle,Readout,Plot,Curve,PointMark,Legend} from '@/widgets/kit';
import {ellipse,track2} from './lib';
import {useWidgetLocale} from '@/widgets/kit/locale';
export default function Ellipses2D({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [t,setT]=useState(30),[hidden,setHidden]=useState(true),runs=useMemo(()=>[track2(false),track2(true)],[ ]),v=runs[hidden?1:0][t],x=v.truth[0],y=v.truth[1];
 const prior=ellipse(v.pred[0],v.pred[1],v.prior),post=ellipse(v.mean[0],v.mean[1],v.post);
 const all=runs.flatMap(run=>{const s=run[t];return [...ellipse(s.pred[0],s.pred[1],s.prior),...ellipse(s.mean[0],s.mean[1],s.post)];});
 const rx=Math.max(5,...all.map(p=>Math.abs(p[0]-x)))*1.1,ry=Math.max(4,...all.map(p=>Math.abs(p[1]-y)))*1.1;
 return <Widget locale={localeOverride} layout="bottom" hint={en?'Move through time. When covered, the sensor stops observing between steps 20 and 40.':'Desplázate en el tiempo. El sensor deja de observar entre los pasos 20 y 40 cuando está tapado.'} onReset={()=>{setT(30);setHidden(true);}} controls={<><Slider label={en?'Time':'Tiempo'} min={0} max={60} step={1} value={t} onChange={setT}/><Toggle label={en?'Cover sensor between 20 and 40':'Tapar sensor entre 20 y 40'} checked={hidden} onChange={setHidden}/></>} readouts={<><Readout label={en?'Measurement available':'Medida disponible'} value={v.missing?'no':en?'yes':'sí'}/><Readout label={en?'Prior position trace':'Traza posición previa'} value={(v.prior[0][0]+v.prior[1][1]).toFixed(3)}/><Readout label={en?'Posterior position trace':'Traza posición posterior'} value={(v.post[0][0]+v.post[1][1]).toFixed(3)}/></>}>
 <Plot x={[x-rx,x+rx]} y={[y-ry,y+ry]} height={260} grid axes xLabel={en?'position x':'posición x'} yLabel={en?'position y':'posición y'} ariaLabel={en?'Prior and posterior position covariance ellipses':'Elipses de covarianza previa y posterior de posición'}><Curve points={prior} color="var(--viz-2)" dashed width={2}/><Curve points={post} color="var(--viz-1)" width={3}/><PointMark at={[x,y]} color="var(--viz-3)" r={5}/><PointMark at={[v.mean[0],v.mean[1]]} color="var(--viz-1)" r={4}/></Plot>
 <Legend items={[{label:en?'prediction 95 %':'predicción 95 %',color:'var(--viz-2)',kind:'dash'},{label:'posterior 95 %',color:'var(--viz-1)',kind:'line'},{label:en?'true position':'posición verdadera',color:'var(--viz-3)',kind:'dot'}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>{en?'Synthetic straight trajectory with velocity (1, 0.4), position measurements of standard deviation 0.8 and seed 42. The filter uses greater acceleration noise along the motion; without measurement, both ellipses coincide and accumulated uncertainty grows. The frame adapts to time, but stays the same when covering or uncovering the sensor at that time.':'Trayectoria recta sintética con velocidad (1, 0.4), medidas de posición con desviación 0.8 y semilla 42. El filtro usa ruido de aceleración mayor en la dirección del movimiento; sin medida, ambas elipses coinciden y la incertidumbre acumulada crece. El encuadre se adapta al tiempo, pero permanece igual al tapar o destapar el sensor en ese tiempo.'}</p>
 </Widget>;
}
