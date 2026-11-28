import { useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Toggle, Readout, fmt, type Vec2 } from '@/widgets/kit';

const labels=['A','B','C','D']; const xs: Vec2[]=[[1,0],[0,1],[-1,.4],[.3,-.8]];
function attention(order:number[], position:boolean) {
  const x=order.map((id,i)=>[xs[id][0]+(position ? .25*i : 0),xs[id][1]+(position ? .15*i*i : 0)]);
  return x.map(q=>{const scores=x.map(k=>(q[0]*k[0]+q[1]*k[1])/Math.sqrt(2)); const m=Math.max(...scores); const e=scores.map(z=>Math.exp(z-m)), z=e.reduce((a,b)=>a+b,0); return [0,1].map(j=>e.reduce((s,w,k)=>s+w*x[k][j]/z,0));});
}
/** Permutar entradas sin posiciones permuta exactamente sus salidas. */
export default function PermutationDemo({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [order,setOrder]=useState([0,1,2,3]); const [pos,setPos]=useState(false); const [drag,setDrag]=useState<number|null>(null); const [pick,setPick]=useState<number|null>(null);
  const base=attention([0,1,2,3],pos), out=attention(order,pos);
  const diff=Math.max(...out.map((v,i)=>Math.hypot(v[0]-base[order[i]][0],v[1]-base[order[i]][1])));
  const swap=(i:number,j:number)=>setOrder(o=>{const copy=[...o]; [copy[i],copy[j]]=[copy[j],copy[i]]; return copy;});
  return <Widget
    hint={en ? 'Drag one token onto another, or select two tokens to swap them. Enable positions and compare the difference.' : 'Arrastra un token sobre otro, o pulsa dos para intercambiarlos. Activa posiciones y compara la diferencia.'}
    onReset={()=>{setOrder([0,1,2,3]);setPos(false);setPick(null);}}
    controls={<Toggle label={en ? 'Add position by slot' : 'Añadir posición por casilla'} checked={pos} onChange={setPos} />}
    readouts={<Readout label={en ? 'Maximum difference from each token’s original output' : 'Máxima diferencia frente a la salida original asociada al token'} value={fmt(diff,4)} emphasis />}>
    <div style={{display:'grid',gridTemplateColumns:'repeat(4,minmax(0,1fr))',gap:'.4rem',padding:'1rem'}}>
      {order.map((id,i)=><button key={id} type="button" draggable onDragStart={()=>setDrag(i)} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(drag!==null)swap(drag,i);setDrag(null);}} onClick={()=>{if(pick===null)setPick(i);else {swap(pick,i);setPick(null);}}} style={{minWidth:0,padding:'.6rem .2rem',border:'1px solid var(--line-strong)',borderRadius:'.4rem',background:pick===i?'var(--brand-soft)':'var(--surface)',color:'var(--ink)'}}><strong>{labels[id]}</strong><br/><span style={{fontSize:'.75rem'}}>{fmt(out[i][0],2)}, {fmt(out[i][1],2)}</span></button>)}
    </div>
    <p style={{padding:'0 1rem',fontSize:'.8rem',color:'var(--ink-2)'}}>
      {en ? 'Each tile shows its two-dimensional output. The tile order is the input order.' : 'Cada ficha muestra su salida bidimensional; el orden de las fichas es el orden de entrada.'}
    </p>
  </Widget>;
}
