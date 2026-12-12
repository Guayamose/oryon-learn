import { useState } from 'react';
import { Widget, Slider, Readout, num, r2 } from '@/widgets/kit';

/** Compara dos particiones explícitas, sin afirmar un máximo global. */
export default function ResolutionLimit({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const en=locale==='en';
 const [count,setCount]=useState(12),[size,setSize]=useState(4),[gamma,setGamma]=useState(1);
 const internal=size*(size-1)/2,m=count*(internal+1),single=count*internal/m-gamma/count,pairs=count*(internal+.5)/m-gamma*2/count;
 const pos=Array.from({length:count},(_,i)=>{const angle=-Math.PI/2+2*Math.PI*i/count;return [r2(160+110*Math.cos(angle)),r2(145+110*Math.sin(angle))];});
 return <Widget locale={locale} layout="bottom" hint={en ? 'Each circle represents a clique, each line an inter-clique edge. Only two particular partitions are compared.' : 'Cada círculo representa un clique, cada línea una arista entre cliques. Se comparan solo dos particiones concretas, no todas las posibles.'} onReset={()=>{setCount(12);setSize(4);setGamma(1);}} controls={<><Slider label={en ? 'Number of cliques' : 'Número de cliques'} value={count} min={4} max={40} step={2} onChange={setCount}/><Slider label={en ? 'Nodes per clique' : 'Nodos por clique'} value={size} min={3} max={6} step={1} onChange={setSize}/><Slider label={en ? 'Resolution γ' : 'Resolución γ'} value={gamma} min={.1} max={3} step={.1} onChange={setGamma}/></>} readouts={<><Readout label={en ? 'Q: separate cliques' : 'Q: cliques separadas'} value={num(single,4)}/><Readout label={en ? 'Q: adjacent pairs' : 'Q: pares vecinas'} value={num(pairs,4)}/><Readout label={en ? 'Better of the two' : 'Mejor de las dos'} value={pairs>single?(en?'pairs':'pares'):pairs<single?(en?'separate':'separadas'):(en?'tie':'empate')}/></>}>
 <svg viewBox="0 0 320 300" width="100%" height="300" role="img" aria-label={en ? 'Ring of cliques represented by circles' : 'Anillo de cliques representadas por círculos'}>{pos.map(([x,y],i)=><line key={i} x1={x} y1={y} x2={pos[(i+1)%count][0]} y2={pos[(i+1)%count][1]} stroke="var(--line-strong)" strokeWidth="2"/>)}{pos.map(([x,y],i)=><g key={i}><circle cx={x} cy={y} r={count>24?5:8} fill={i%2===0?'var(--viz-1)':'var(--viz-5)'}/></g>)}<text x="160" y="145" textAnchor="middle" fill="var(--ink)" fontSize="12">{count} {en ? 'cliques of' : 'cliques de'} {size}</text></svg>
 <p style={{fontSize:'.85rem',color:'var(--ink-2)'}}>{en ? 'Alternating colors identify neighbors; the paired partition groups each even-numbered clique with the next. There are ' : 'Los colores alternos identifican vecinas; la partición por pares agrupa cada clique par con la siguiente. Hay '}{m}{en ? ' edges in total.' : ' aristas en total.'}</p>
 </Widget>;
}
