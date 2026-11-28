import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, rng, num } from '@/widgets/kit';

const pairs=[[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]];
const truth=[1,0,0,1,0,1];
const atomTruth=[0,0,1,0]; // 0=C, 1=O; los hidrógenos son implícitos al final.
const positions=[[65,55],[245,55],[245,155],[65,155]];

/** Puente discreto exacto para un grafo conocido: enseña el posterior, no un modelo entrenado. */
export default function DiscreteReverse({locale='es'}:{locale?:'es'|'en'}) { const en=locale==='en';
  const [seed,setSeed]=useState(4),[time,setTime]=useState(7),[node,setNode]=useState(0),[edge,setEdge]=useState(0),[playing,setPlaying]=useState(false);
  useEffect(()=>{if(!playing)return;const timer=window.setInterval(()=>setTime(old=>old<=0?7:old-1),650);return ()=>window.clearInterval(timer);},[playing]);
  const frames=useMemo(()=>{
    const gen=rng(seed), alpha=0.7, T=7;
    const bridge=(target:number[])=>{
    const initial=target.map(v=>Math.pow(alpha,T)*v+(1-Math.pow(alpha,T))*0.5);
    let state=initial.map(p=>gen.uniform()<p?1:0);
    const out:{state:number[],prob:number[]}[]=Array(T+1);
    out[T]={state:[...state],prob:initial};
    for(let t=T;t>=1;t--){
      const prev=Math.pow(alpha,t-1);
      const prob=state.map((observed,k)=>{
        const prior1=prev*target[k]+(1-prev)*0.5;
        const l1=alpha*(observed===1?1:0)+(1-alpha)*0.5;
        const l0=alpha*(observed===0?1:0)+(1-alpha)*0.5;
        return prior1*l1/(prior1*l1+(1-prior1)*l0);
      });
      state=prob.map(p=>gen.uniform()<p?1:0);
      out[t-1]={state:[...state],prob};
    }
    return out;
    };
    return {edges:bridge(truth),atoms:bridge(atomTruth)};
  },[seed]);
  const f=frames.edges[time],atoms=frames.atoms[time];
  return <Widget locale={locale} hint={en?"Step backward from noise to the known molecule; choose node and bond to inspect probabilities.":"Retrocede desde el ruido hasta la molécula conocida; elige nodo y enlace para consultar sus probabilidades."} onReset={()=>{setSeed(4);setTime(7);setNode(0);setEdge(0);setPlaying(false);}}
    controls={<><Slider label={en?"Time":"Tiempo"} min={0} max={7} step={1} value={time} onChange={setTime}/><Slider label={en?"Queried node":"Nodo consultado"} min={0} max={3} step={1} value={node} onChange={setNode}/><Slider label={en?"Queried bond":"Enlace consultado"} min={0} max={5} step={1} value={edge} onChange={setEdge}/><Button onClick={()=>setPlaying(!playing)}>{playing?(en?'Pause':'Pausar'):(en?'Play':'Reproducir')}</Button><Button onClick={()=>setSeed(seed+1)}>{en?'New sample':'Nueva muestra'}</Button></>}
    readouts={<><Readout label={en?"Active edges":"Aristas activas"} value={String(f.state.reduce((a,b)=>a+b,0))}/><Readout label={`P(O), ${en?'node':'nodo'} ${node}`} value={num(atoms.prob[node],3)}/><Readout label={`P(${en?'bond':'enlace'}), ${pairs[edge].join('-')}`} value={num(f.prob[edge],3)}/></>}>
    <svg viewBox="0 0 335 220" style={{width:'100%',display:'block'}} role="img" aria-label={en?"Discrete process on four nodes and six possible bonds":"Proceso discreto sobre cuatro nodos y seis posibles enlaces"}>
      {pairs.map(([a,b],i)=>f.state[i]?<line key={i} x1={positions[a][0]} y1={positions[a][1]} x2={positions[b][0]} y2={positions[b][1]} stroke="var(--viz-1)" strokeWidth="3"/>:null)}
      {positions.map(([x,y],i)=><g key={i}><circle cx={x} cy={y} r="17" fill="var(--surface-2)" stroke="var(--ink-2)" strokeWidth="2"/><text x={x} y={y+5} textAnchor="middle" fill="var(--ink)" fontSize="14">{atoms.state[i]?'O':'C'}</text><text x={x} y={y+(y<100?-24:31)} textAnchor="middle" fill="var(--ink-2)" fontSize="11">{i}</text></g>)}
      <text x="167" y="210" textAnchor="middle" fill="var(--ink-2)" fontSize="13">{en?'Sampled atoms and bonds':'Átomos y enlaces muestreados'}</text>
    </svg>
  </Widget>;
}
