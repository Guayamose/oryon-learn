import {useMemo,useState} from 'react';
import {Widget,Slider,Toggle,Readout,Plot,Curve,PointMark,Legend} from '@/widgets/kit';
import {ellipse,track2} from './lib';
export default function Ellipses2D(){
 const [t,setT]=useState(30),[hidden,setHidden]=useState(true),runs=useMemo(()=>[track2(false),track2(true)],[ ]),v=runs[hidden?1:0][t],x=v.truth[0],y=v.truth[1];
 const prior=ellipse(v.pred[0],v.pred[1],v.prior),post=ellipse(v.mean[0],v.mean[1],v.post);
 const all=runs.flatMap(run=>{const s=run[t];return [...ellipse(s.pred[0],s.pred[1],s.prior),...ellipse(s.mean[0],s.mean[1],s.post)];});
 const rx=Math.max(5,...all.map(p=>Math.abs(p[0]-x)))*1.1,ry=Math.max(4,...all.map(p=>Math.abs(p[1]-y)))*1.1;
 return <Widget layout="bottom" hint="Desplázate en el tiempo. El sensor deja de observar entre los pasos 20 y 40 cuando está tapado." onReset={()=>{setT(30);setHidden(true);}} controls={<><Slider label="Tiempo" min={0} max={60} step={1} value={t} onChange={setT}/><Toggle label="Tapar sensor entre 20 y 40" checked={hidden} onChange={setHidden}/></>} readouts={<><Readout label="Medida disponible" value={v.missing?'no':'sí'}/><Readout label="Traza posición previa" value={(v.prior[0][0]+v.prior[1][1]).toFixed(3)}/><Readout label="Traza posición posterior" value={(v.post[0][0]+v.post[1][1]).toFixed(3)}/></>}>
 <Plot x={[x-rx,x+rx]} y={[y-ry,y+ry]} height={260} grid axes xLabel="posición x" yLabel="posición y" ariaLabel="Elipses de covarianza previa y posterior de posición"><Curve points={prior} color="var(--viz-2)" dashed width={2}/><Curve points={post} color="var(--viz-1)" width={3}/><PointMark at={[x,y]} color="var(--viz-3)" r={5}/><PointMark at={[v.mean[0],v.mean[1]]} color="var(--viz-1)" r={4}/></Plot>
 <Legend items={[{label:'predicción 95 %',color:'var(--viz-2)',kind:'dash'},{label:'posterior 95 %',color:'var(--viz-1)',kind:'line'},{label:'posición verdadera',color:'var(--viz-3)',kind:'dot'}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>Trayectoria recta sintética con velocidad (1, 0.4), medidas de posición con desviación 0.8 y semilla 42. El filtro usa ruido de aceleración mayor en la dirección del movimiento; sin medida, ambas elipses coinciden y la incertidumbre acumulada crece. El encuadre se adapta al tiempo, pero permanece igual al tapar o destapar el sensor en ese tiempo.</p>
 </Widget>;
}
