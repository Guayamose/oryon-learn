import { useState } from 'react';
import { Widget, Readout, Plot, Curve, Segment, PointMark, Draggable, Legend, num } from '@/widgets/kit';
import type { Vec2 } from '@/widgets/kit';

const dot=(a:Vec2,b:Vec2)=>a[0]*b[0]+a[1]*b[1];
const mobius=(x:Vec2,y:Vec2):Vec2=>{
  const xx=dot(x,x), yy=dot(y,y), xy=dot(x,y), den=1+2*xy+xx*yy;
  return [((1+2*xy+yy)*x[0]+(1-xx)*y[0])/den,((1+2*xy+yy)*x[1]+(1-xx)*y[1])/den];
};
const constrain=(p:Vec2):Vec2=>{const r=Math.hypot(...p); return r>0.96?[p[0]*0.96/r,p[1]*0.96/r]:p;};

/** Geodésica de la bola por traslación de Möbius e interpolación radial. */
export default function GeodesicDisk({locale='es'}:{locale?:'es'|'en'}) { const en=locale==='en';
  const [x,setX]=useState<Vec2>([-0.45,0.25]), [y,setY]=useState<Vec2>([0.5,0.35]);
  const z=mobius([-x[0],-x[1]],y), r=Math.hypot(...z);
  const dist=2*Math.atanh(Math.min(r,1-1e-14));
  const at=(t:number):Vec2=>r<1e-12?x:mobius(x,[z[0]*Math.tanh(t*Math.atanh(r))/r,z[1]*Math.tanh(t*Math.atanh(r))/r]);
  const curve=Array.from({length:101},(_,i)=>at(i/100));
  const boundary=Array.from({length:101},(_,i):Vec2=>[Math.cos(2*Math.PI*i/100),Math.sin(2*Math.PI*i/100)]);
  return <Widget locale={locale} hint={en?"Drag points. Compare the arc with the segment and move one toward the boundary.":"Arrastra los puntos. Compara el arco con el segmento y desplaza uno hacia el borde."} onReset={()=>{setX([-0.45,0.25]);setY([0.5,0.35]);}}
    readouts={<><Readout label={en?"Hyperbolic distance":"Distancia hiperbólica"} value={num(dist,3)}/><Readout label={en?"Euclidean distance":"Distancia euclídea"} value={num(Math.hypot(x[0]-y[0],x[1]-y[1]),3)}/></>}>
    <Legend items={[{label:en?'geodesic':'geodésica',color:'var(--viz-5)',kind:'line'},{label:en?'Euclidean segment':'segmento euclídeo',color:'var(--ink-2)',kind:'dash'}]}/>
    <Plot x={[-1.1,1.1]} y={[-1.1,1.1]} height={330} grid={false} axes={false} ariaLabel={en?'Poincaré disk and geodesic between two points':'Disco de Poincaré y geodésica entre dos puntos'}>
      <Curve points={boundary} color="var(--ink-2)" width={1.5}/><Segment from={x} to={y} color="var(--ink-2)" dashed/>
      <Curve points={curve} color="var(--viz-5)" width={2.5}/><PointMark at={at(0.5)} color="var(--viz-5)" r={4}/>
      <Draggable value={x} onChange={v=>setX(constrain(v))} color="var(--viz-1)" name="primer punto"/>
      <Draggable value={y} onChange={v=>setY(constrain(v))} color="var(--viz-2)" name="segundo punto"/>
    </Plot>
  </Widget>;
}
