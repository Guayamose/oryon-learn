import { useState } from 'react';
import { Widget, Slider, Readout, r2 } from '@/widgets/kit';

const edges = [
  [[0,1],[1,2],[2,3],[3,4],[4,5],[5,0]],
  [[0,1],[1,2],[2,0],[3,4],[4,5],[5,3]],
];

// Refinamiento conjunto: los identificadores representan las mismas firmas en ambos grafos.
function colors(mark: number, steps: number): number[][] {
  let c: number[][] = [0, 1].map(() => Array.from({length: 6}, (_, i) => i === mark ? 1 : 0));
  for (let t=0;t<steps;t++) {
    const sig = c.map((row,g) => row.map((v,i) => {
      const n = edges[g].flatMap(([a,b]) => a === i ? [row[b]] : b === i ? [row[a]] : []).sort((a,b)=>a-b);
      return `${v}|${n.join(',')}`;
    }));
    const keys = [...new Set(sig.flat())].sort();
    c = sig.map(row => row.map(s => keys.indexOf(s)));
  }
  return c;
}

/** Un nodo marcado permite que 1-WL vea el cierre de cada ciclo. */
export default function Marcado({locale='es'}:{locale?:'es'|'en'}) { const en=locale==='en';
  const [mark,setMark] = useState(0), [steps,setSteps] = useState(1);
  const cs=colors(mark,steps);
  const hist=(row:number[])=>[...new Set(row)].sort((a,b)=>a-b).map(k=>`${k}: ${row.filter(x=>x===k).length}`).join(' · ');
  const coords=(g:number,i:number):[number,number]=>{
    if (g===0) {const a=2*Math.PI*i/6-Math.PI/2; return [r2(100+65*Math.cos(a)),r2(90+65*Math.sin(a))];}
    const a=2*Math.PI*(i%3)/3-Math.PI/2; return [r2((i<3?52:148)+31*Math.cos(a)),r2(90+31*Math.sin(a))];
  };
  return <Widget locale={locale} layout="bottom" hint={en?"Choose the marked node and number of rounds. Numeric colors are shared between graphs.":"Elige el nodo marcado y el número de rondas. Los colores numéricos son compartidos entre grafos."} onReset={()=>{setMark(0);setSteps(1);}}
    controls={<><Slider label={en?"Marked node":"Nodo marcado"} value={mark} min={0} max={5} step={1} onChange={setMark}/><Slider label={en?"Rounds":"Rondas"} value={steps} min={0} max={4} step={1} onChange={setSteps}/></>}
    readouts={<><Readout label={en?"Cycle histogram":"Histograma del ciclo"} value={hist(cs[0])}/><Readout label={en?"Triangles histogram":"Histograma de los triángulos"} value={hist(cs[1])}/></>}>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 220px),1fr))',gap:'1rem'}}>
      {[0,1].map(g=><div key={g} style={{minWidth:0,textAlign:'center'}}><strong>{g===0?(en?'Six-cycle':'Ciclo de seis'):(en?'Two triangles':'Dos triángulos')}</strong><svg viewBox="0 0 200 180" role="img" aria-label={g===0?(en?'Six-node cycle':'Ciclo de seis nodos'):(en?'Two triangles':'Dos triángulos')} style={{width:'100%',maxWidth:300}}>
        {edges[g].map(([a,b],i)=>{const p=coords(g,a),q=coords(g,b);return <line key={i} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke="var(--ink-3)" strokeWidth="2"/>;})}
        {cs[g].map((v,i)=>{const [x,y]=coords(g,i);return <g key={i}><circle cx={x} cy={y} r={14} fill={i===mark?'var(--viz-2)':'var(--viz-surface)'} stroke="var(--viz-1)" strokeWidth="2"/><text x={x} y={y+4} textAnchor="middle" fill="var(--ink)" fontSize="12">{v}</text></g>;})}
      </svg></div>)}
    </div>
  </Widget>;
}
