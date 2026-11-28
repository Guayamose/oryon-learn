import { useEffect, useState } from 'react';
import { Button, Readout, Slider, Widget, num, r2 } from '@/widgets/kit';
import trace from './discrete_trace.json';

/** Una muestra guardada del desruidor categórico entrenado en QM9. */
export default function LearnedDiscrete({locale='es'}:{locale?:'es'|'en'}) { const en=locale==='en';
  const last=trace.frames.length-1;
  const [time,setTime]=useState(last),[node,setNode]=useState(0),[edge,setEdge]=useState(0),[playing,setPlaying]=useState(false);
  useEffect(()=>{if(!playing)return;const timer=window.setInterval(()=>setTime(old=>old<=0?last:old-1),550);return ()=>window.clearInterval(timer);},[playing,last]);
  const frame=trace.frames[time],positions=Array.from({length:8},(_,i)=>[r2(200+110*Math.cos(2*Math.PI*i/8-Math.PI/2)),r2(150+110*Math.sin(2*Math.PI*i/8-Math.PI/2))]);
  const pair=trace.pairs[edge],nodeProb=frame.node_p[node],edgeProb=frame.edge_p[edge];
  return <Widget locale={locale} hint={en?"Play or move time; select an atom and a pair to see the reverse distribution.":"Reproduce o mueve el tiempo; selecciona un átomo y un par para ver la distribución inversa."} onReset={()=>{setTime(last);setNode(0);setEdge(0);setPlaying(false);}}
    controls={<><Slider label={en?"Time":"Tiempo"} min={0} max={last} step={1} value={time} onChange={setTime}/>
      <Slider label={en?"Queried atom":"Átomo consultado"} min={0} max={7} step={1} value={node} onChange={setNode}/>
      <Slider label={en?"Queried pair":"Par consultado"} min={0} max={trace.pairs.length-1} step={1} value={edge} onChange={setEdge}/>
      <Button onClick={()=>setPlaying(!playing)}>{playing?(en?'Pause':'Pausar'):(en?'Play':'Reproducir')}</Button></>}
    readouts={<><Readout label={en?"Queried atom":"Átomo consultado"} value={String(node)}/><Readout label={en?"Queried pair":"Par consultado"} value={pair.join('-')}/></>}>
    <svg viewBox="0 0 400 300" style={{display:'block',width:'100%'}} role="img" aria-label={en?"Learned categorical diffusion of eight atoms and their bonds":"Difusión categórica aprendida de ocho átomos y sus enlaces"}>
      {trace.pairs.map(([a,b],i)=>{
        const x1=positions[a][0],y1=positions[a][1],x2=positions[b][0],y2=positions[b][1],order=frame.e[a][b];
        if(!order)return null;
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={i===edge?'var(--viz-2)':'var(--ink-2)'} strokeWidth={1+order*1.5}/>;
      })}
      {positions.map(([x,y],i)=><g key={i}><circle cx={x} cy={y} r="16" fill="var(--viz-surface)" stroke={i===node?'var(--viz-5)':'var(--ink-2)'} strokeWidth={i===node?3:1.5}/>
        <text x={x} y={y+5} textAnchor="middle" fill="var(--ink)" fontSize="14">{trace.symbols[frame.z[i]]}</text>
        <text x={r2(x+25*(x-200)/110)} y={r2(y+25*(y-150)/110+4)} textAnchor="middle" fill="var(--ink-2)" fontSize="11">{i}</text></g>)}
    </svg>
    <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:16,padding:'0 16px 16px',fontSize:'0.875rem',color:'var(--ink)'}}>
      <div><strong>{en?'Atom types':'Tipos de átomo'}</strong>{trace.symbols.map((label,i)=><div key={label} style={{display:'flex',justifyContent:'space-between',gap:8}}><span>{label}</span><span>{num(nodeProb[i],2)}</span></div>)}</div>
      <div><strong>{en?'Bond types':'Tipos de enlace'}</strong>{trace.bonds.map((label,i)=><div key={label} style={{display:'flex',justifyContent:'space-between',gap:8}}><span>{en?({'ausente':'absent','simple':'single','doble':'double','triple':'triple'} as Record<string,string>)[label]||label:label}</span><span>{num(edgeProb[i],2)}</span></div>)}</div>
    </div>
  </Widget>;
}
