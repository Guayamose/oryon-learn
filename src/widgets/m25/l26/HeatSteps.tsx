import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, num, r2 } from '@/widgets/kit';
import data from './heat.json';

/** Tres etapas del método del calor, precalculadas con las celdas de la lección. */
export default function HeatSteps({locale='es'}:{locale?:'es'|'en'}) { const en=locale==='en';
  const [source,setSource] = useState(0);
  const [time,setTime] = useState('1');
  const [stage,setStage] = useState<'calor'|'campo'|'distancia'>('calor');
  const [view,setView] = useState(-0.8);
  const result = data.results[source][Number(time)];
  const maxHeat=Math.max(...result.u,1e-15);
  const project = ([x,y,z]: number[]) => {
    const h = -Math.sin(view)*x + Math.cos(view)*y;
    const depth = Math.cos(view)*x + Math.sin(view)*y;
    return [r2(200+125*h),r2(160-125*(0.8*z-0.6*depth)),0.6*z+0.8*depth];
  };
  const triangles = data.F.map((face,index) => {
    const verts = face.map(i=>data.V[i]);
    const points = verts.map(project);
    const center = [0,1,2].map(k=>verts.reduce((s,v)=>s+v[k],0)/3);
    const p = project(center);
    const end = project(center.map((v,k)=>v+0.15*result.field[index][k]));
    const value = face.reduce((s,i)=>s+(stage === 'distancia' ? result.distance[i]/Math.PI : result.u[i]/maxHeat),0)/3;
    return {index,points:points.map(x=>`${x[0]},${x[1]}`).join(' '), depth:p[2], p, end, value};
  }).sort((a,b)=>a.depth-b.depth);
  const isolines = stage === 'distancia' ? data.F.flatMap((face,index) => {
    const center = [0,1,2].map(k=>face.reduce((s,i)=>s+data.V[i][k],0)/3);
    if (project(center)[2] <= 0) return [];
    return [0.5,1,1.5,2,2.5].flatMap(level => {
      const points:number[][]=[];
      for(let k=0;k<3;k++) {
        const i=face[k],j=face[(k+1)%3],a=result.distance[i],b=result.distance[j];
        if ((a<level && b>=level)||(b<level && a>=level)) {
          const t=(level-a)/(b-a);
          points.push(project(data.V[i].map((x,d)=>x+t*(data.V[j][d]-x))));
        }
      }
      return points.length===2 ? [{key:`${index}-${level}`,points}] : [];
    });
  }) : [];
  const src = project(data.V[source]);
  return <Widget locale={locale} hint={en?"Select source, time and stage. Compare mean error with edge traversal.":"Selecciona origen, tiempo y etapa. Compara el error medio con el recorrido sobre aristas."} onReset={()=>{setSource(0);setTime('1');setStage('calor');setView(-0.8);}}
    controls={<><Slider label={en?"Source vertex":"Vértice fuente"} min={0} max={11} step={1} value={source} onChange={setSource}/>
      <Segmented label={en?"Time / h²":"Tiempo / h²"} value={time} onChange={setTime} options={[{value:'0',label:'0.25'},{value:'1',label:'1'},{value:'2',label:'4'}]}/>
      <Segmented label={en?"Stage":"Etapa"} value={stage} onChange={setStage} options={[{value:'calor',label:en?'Heat':'Calor'},{value:'campo',label:en?'Field':'Campo'},{value:'distancia',label:en?'Distance':'Distancia'}]}/>
      <Slider label={en?"Camera rotation":"Giro de cámara"} min={-3.1} max={3.1} step={0.05} value={view} onChange={setView}/></>}
    readouts={<><Readout label={en?"Time t":"Tiempo t"} value={num(result.t,3)}/><Readout label={en?"Heat mean error":"Error medio calor"} value={num(result.mae,3)}/><Readout label={en?"Edge mean error":"Error medio aristas"} value={num(result.edge_mae,3)}/></>}>
    <svg viewBox="0 0 400 320" style={{display:'block',width:'100%'}} role="img" aria-label={en?"Heat method stages on a triangulated sphere":"Etapas del método del calor sobre una esfera triangulada"}>
      {triangles.map(f=><polygon key={f.index} points={f.points} fill={`color-mix(in srgb, var(--viz-1) ${r2(100*Math.max(0.08,Math.min(0.9,0.1+0.8*f.value)))}%, var(--viz-surface))`} stroke="var(--line-strong)" strokeWidth="0.5"/>)}
      {stage === 'campo' && triangles.filter(f=>f.depth>0).map(f=><line key={f.index} x1={f.p[0]} y1={f.p[1]} x2={f.end[0]} y2={f.end[1]} stroke="var(--viz-5)" strokeWidth="2" />)}
      {isolines.map(line=><line key={line.key} x1={line.points[0][0]} y1={line.points[0][1]} x2={line.points[1][0]} y2={line.points[1][1]} stroke="var(--ink)" strokeWidth="1.5"/>)}
      <circle cx={src[0]} cy={src[1]} r="5" fill="var(--viz-2)" stroke="var(--surface)" strokeWidth="2"/>
    </svg>
  </Widget>;
}
