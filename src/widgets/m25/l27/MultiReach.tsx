import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, r2 } from '@/widgets/kit';
import meshes from '../l26/modes.json';

/** Alcance exacto de BFS en una malla refinada con o sin aristas gruesas. */
export default function MultiReach({locale='es'}:{locale?:'es'|'en'}) { const en=locale==='en';
  const [source,setSource]=useState(0);
  const [steps,setSteps]=useState(2);
  const [mode,setMode]=useState<'fina'|'multi'>('multi');
  const [view,setView]=useState(-0.8);
  const [edges, coarse] = useMemo(()=>{
    const collect=(faces:number[][])=>new Set(faces.flatMap(f=>[[f[0],f[1]],[f[1],f[2]],[f[2],f[0]]].map(e=>e.sort((a,b)=>a-b).join(','))));
    const fine=collect(meshes[2].F);
    const all=new Set([...collect(meshes[0].F),...collect(meshes[1].F)]);
    return [[...fine].map(k=>k.split(',').map(Number)),[...all].filter(k=>!fine.has(k)).map(k=>k.split(',').map(Number))];
  },[]);
  const active=mode==='multi' ? edges.concat(coarse) : edges;
  const reach=new Set([source]);
  for(let i=0;i<steps;i++) {
    const next=new Set(reach);
    for(const [a,b] of active){if(reach.has(a)) next.add(b); if(reach.has(b)) next.add(a);}
    for(const v of next) reach.add(v);
  }
  const project=([x,y,z]:number[])=>{
    const h=-Math.sin(view)*x+Math.cos(view)*y, d=Math.cos(view)*x+Math.sin(view)*y;
    return [r2(200+130*h),r2(160-130*(0.8*z-0.6*d)),0.8*d+0.6*z];
  };
  const p=meshes[2].V.map(project);
  return <Widget locale={locale} hint={en?"Change node and step count; compare fine mesh and multimesh.":"Cambia el nodo y el número de pasos; compara malla fina y multimalla."} onReset={()=>{setSource(0);setSteps(2);setMode('multi');setView(-0.8);}}
    controls={<><Segmented label={en?"Connectivity":"Conectividad"} value={mode} onChange={setMode} options={[{value:'fina',label:en?'Fine':'Fina'},{value:'multi',label:en?'Multimesh':'Multimalla'}]}/>
      <Slider label={en?"Starting node":"Nodo inicial"} min={0} max={11} step={1} value={source} onChange={setSource}/>
      <Slider label={en?"Message steps":"Pasos de mensajes"} min={0} max={8} step={1} value={steps} onChange={setSteps}/>
      <Slider label={en?"Camera rotation":"Giro de cámara"} min={-3.1} max={3.1} step={0.05} value={view} onChange={setView}/></>}
    readouts={<><Readout label={en?"Nodes reached":"Nodos alcanzados"} value={`${reach.size} / ${p.length}`}/><Readout label={en?"Edges":"Aristas"} value={String(active.length)}/></>}>
    <Legend items={[{label:en?'reached':'alcanzado',color:'var(--viz-1)',kind:'dot'},{label:en?'coarse edge':'arista gruesa',color:'var(--viz-2)',kind:'line'}]}/>
    <svg viewBox="0 0 400 320" style={{width:'100%',display:'block'}} role="img" aria-label={en?"Message reach on a triangulated sphere":"Alcance de mensajes en una esfera triangulada"}>
      {edges.map(([a,b],i)=><line key={`f${i}`} x1={p[a][0]} y1={p[a][1]} x2={p[b][0]} y2={p[b][1]} stroke="var(--line)" strokeWidth="0.7" />)}
      {mode==='multi' && coarse.map(([a,b],i)=><line key={`c${i}`} x1={p[a][0]} y1={p[a][1]} x2={p[b][0]} y2={p[b][1]} stroke="var(--viz-2)" opacity="0.5" strokeWidth="1.2" />)}
      {p.map(([x,y,d],i)=><circle key={i} cx={x} cy={y} r={i===source?5:reach.has(i)?3:1.8} fill={i===source?'var(--viz-5)':reach.has(i)?'var(--viz-1)':'var(--ink-3)'} opacity={d<0?0.4:1}/>)}
    </svg>
  </Widget>;
}
