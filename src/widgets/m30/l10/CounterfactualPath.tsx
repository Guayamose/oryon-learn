import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Draggable, PointMark, Segment, Slider, Segmented, Readout, Legend, num, type Vec2 } from '@/widgets/kit';

/** Búsqueda exacta en una rejilla de dos variables mutables con coste y densidad explícitos. */
export default function CounterfactualPath({locale='es'}:{locale?:'es'|'en'}){
  const en=locale==='en';
  const [x,setX]=useState<Vec2>([-1,-1]),[metric,setMetric]=useState<'l1'|'l2'>('l2'),[lambda,setLambda]=useState(0);
  // Edad codificada fija a 1: score = x1+x2+0.3; umbral = 1.
  const candidate=useMemo(()=>{let best:Vec2=[2,2],score=Infinity;
    for(let i=-40;i<=40;i++)for(let j=-40;j<=40;j++){const u=i/20,v=j/20;if(u+v<.7-1e-9)continue;
      const d=metric==='l1'?Math.abs(u-x[0])+Math.abs(v-x[1]):Math.hypot(u-x[0],v-x[1]);
      const mahal=(u*u+v*v-1.4*u*v)/.51, cost=d+lambda*mahal;
      if(cost<score){score=cost;best=[u,v]}}
    return {best,score};
  },[x,metric,lambda]);
  const dist=metric==='l1'?Math.abs(candidate.best[0]-x[0])+Math.abs(candidate.best[1]-x[1]):Math.hypot(candidate.best[0]-x[0],candidate.best[1]-x[1]);
  const ellipses=[1,2].map(r=>Array.from({length:81},(_,i)=>{const t=i*Math.PI*2/80;return [r*Math.sqrt(1.7)*Math.cos(t)/Math.sqrt(2)+r*Math.sqrt(.3)*Math.sin(t)/Math.sqrt(2),r*Math.sqrt(1.7)*Math.cos(t)/Math.sqrt(2)-r*Math.sqrt(.3)*Math.sin(t)/Math.sqrt(2)] as Vec2}));
  return <Widget layout="bottom" hint={en?"Drag the point. Grid search changes only x1 and x2; age stays fixed. The ellipse is an explicit Gaussian model, not observed data.":"Arrastra el punto. La búsqueda en rejilla solo cambia x1 y x2; la edad permanece fija. La elipse es un modelo gaussiano explícito, no datos observados."}
    onReset={()=>{setX([-1,-1]);setMetric('l2');setLambda(0)}} controls={<><Segmented label={en?"Distance":"Distancia"} value={metric} onChange={setMetric} options={[{value:'l1',label:'L1'},{value:'l2',label:'L2'}]}/><Slider label={en?"Plausibility weight":"Peso de plausibilidad"} value={lambda} min={0} max={1} step={.05} onChange={setLambda}/></>}
    readouts={<><Readout label={en?"Distance":"Distancia"} value={num(dist,3)}/><Readout label={en?"Counterfactual score":"Puntuación contrafactual"} value={num(candidate.best[0]+candidate.best[1]+.3,3)}/><Readout label={en?"Features changed":"Variables modificadas"} value={String(candidate.best.filter((v,i)=>Math.abs(v-x[i])>1e-6).length)}/></>}>
    <Legend items={[{label:en?'Boundary':'Frontera',color:'var(--ink-2)',kind:'line'},{label:en?'Change':'Cambio',color:'var(--viz-2)',kind:'line'},{label:en?'Gaussian ellipses':'Elipses gaussianas',color:'var(--viz-3)',kind:'line'}]}/>
    <Plot x={[-2.2,2.2]} y={[-2.2,2.2]} height={280} equal ariaLabel={en?"Applicant and counterfactual on the boundary":"Solicitante y contrafactual sobre frontera"}>
      {ellipses.map((p,i)=><Curve key={i} points={p} color="var(--viz-3)" width={1.5}/>)}
      <Curve points={[[-1.5,2.2],[2.2,-1.5]]} color="var(--ink-2)" width={2}/>
      <Segment from={x} to={candidate.best} color="var(--viz-2)" width={2}/><PointMark at={candidate.best} color="var(--viz-2)" r={5}/>
      <Draggable value={x} onChange={setX} constrain={p=>[Math.max(-2,Math.min(2,p[0])),Math.max(-2,Math.min(2,p[1]))]} color="var(--viz-1)" name={en?"applicant":"solicitante"}/>
    </Plot>
  </Widget>;
}
