import { useState } from 'react';
import { Widget, Slider, Toggle, Segmented, Readout, Legend, num, r2 } from '@/widgets/kit';

const u=[1,1,0,0,-1],v=[0,0,1,-1,1], harmonic=[1/3,1/3,1,-1,2/3];
const dot=(a:number[],b:number[])=>a.reduce((s,x,i)=>s+x*b[i],0);
const norm=(a:number[])=>Math.sqrt(dot(a,a));
const points=[[80,65],[220,65],[220,205],[80,205]];
const edges=[[0,1],[1,2],[2,3],[0,3],[0,2]];

/** Proyección ortogonal de un flujo sobre gradientes, caras y ciclos armónicos. */
export default function HodgeFlow({locale = 'es'}: {locale?: 'es' | 'en'} = {}){
  const en = locale === 'en';
  const [f,setF]=useState([1,1,1,-1,0]),[filled,setFilled]=useState(false);
  const [part,setPart]=useState<'total'|'grad'|'cara'|'arm'>('total');
  const fu=dot(f,u),fv=dot(f,v);
  const c=filled?u.map((x,i)=>x*(3*fu+fv)/8+v[i]*(fu+3*fv)/8):u.map(x=>x*fu/3);
  const h=filled?f.map(()=>0):harmonic.map(x=>x*dot(f,harmonic)/dot(harmonic,harmonic));
  const g=f.map((x,i)=>x-c[i]-h[i]);
  const visible=part==='total'?f:part==='grad'?g:part==='cara'?c:h;
  const setValue=(index:number,value:number)=>setF(prev=>prev.map((v,i)=>i===index?value:v));
  return <Widget locale={locale} hint={en ? 'Click an edge to increase its flow; hold Shift to decrease it. You can also use the controls and show each component.' : (en ? 'Click an edge to increase its flow; hold Shift to decrease it. You can also use the controls and show each component.' : 'Haz clic en una arista para aumentar su flujo; con Mayús lo reduces. También puedes usar los controles y mostrar cada componente.')} onReset={()=>{setF([1,1,1,-1,0]);setFilled(false);setPart('total');}}
    controls={<><Toggle label={en ? 'Fill second face' : (en ? 'Fill second face' : 'Rellenar segunda cara')} checked={filled} onChange={setFilled}/><Segmented label={en ? 'Visible component' : (en ? 'Visible component' : 'Componente visible')} value={part} onChange={setPart} options={[{value:'total',label:'Total'},{value:'grad',label:(en ? 'Gradient' : 'Gradiente')},{value:'cara',label:(en ? 'Faces' : 'Caras')},{value:'arm',label:(en ? 'Harmonic' : 'Armónica')}]}/>{f.map((value,i)=><Slider key={i} label={`${en ? "Edge flow" : "Flujo arista"} ${i+1}`} min={-2} max={2} step={0.1} value={value} onChange={v=>setValue(i,v)}/>)}</>}
    readouts={<><Readout label={en ? 'Gradient norm' : (en ? 'Gradient norm' : 'Norma gradiente')} value={num(norm(g),3)}/><Readout label={en ? 'Face norm' : (en ? 'Face norm' : 'Norma de caras')} value={num(norm(c),3)}/><Readout label={en ? 'Harmonic norm' : (en ? 'Harmonic norm' : 'Norma armónica')} value={num(norm(h),3)}/></>}>
    <Legend items={[{label:(en ? 'positive flow' : 'flujo positivo'),color:'var(--viz-1)',kind:'line'},{label:(en ? 'negative flow' : 'flujo negativo'),color:'var(--viz-8)',kind:'line'}]}/>
    <svg viewBox="0 0 300 270" style={{width:'100%',display:'block'}} role="img" aria-label={en ? 'Edge flows on two triangles with an optional face' : (en ? 'Edge flows on two triangles with an optional face' : 'Flujos de aristas sobre dos triángulos con una cara opcional')}>
      <defs><marker id="hodge-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z" fill="context-stroke"/></marker></defs>
      <polygon points="80,65 220,65 220,205" fill="var(--brand-soft)"/>
      {filled&&<polygon points="80,65 220,205 80,205" fill="var(--brand-soft)"/>}
      {edges.map(([a,b],i)=>{
        const x=(points[a][0]+points[b][0])/2,y=(points[a][1]+points[b][1])/2;
        const from=visible[i]>=0?a:b,to=visible[i]>=0?b:a;
        return <g key={i} onClick={event=>setValue(i,Math.max(-2,Math.min(2,Math.round((f[i]+(event.shiftKey?-0.5:0.5))*10)/10)))} style={{cursor:'pointer'}}>
          <line x1={points[a][0]} y1={points[a][1]} x2={points[b][0]} y2={points[b][1]} stroke="transparent" strokeWidth="18"/>
          <line x1={points[from][0]} y1={points[from][1]} x2={points[to][0]} y2={points[to][1]} markerEnd={Math.abs(visible[i])>1e-8?'url(#hodge-arrow)':undefined} stroke={visible[i]>=0?'var(--viz-1)':'var(--viz-8)'} strokeWidth={r2(1+2*Math.abs(visible[i]))}/><text x={x+5} y={y-5} fill="var(--ink)" fontSize="13">{i+1}</text></g>;
      })}
      {points.map(([x,y],i)=><circle key={i} cx={x} cy={y} r="5" fill="var(--ink-2)"/>)}
    </svg>
  </Widget>;
}
