import { useEffect, useState } from 'react';
import { Widget, Slider, Button, Readout, rng } from '@/widgets/kit';
const L=12, N=L*L;
const initial=()=>{const r=rng(17);return Array.from({length:N},()=>r.uniform()<.5?-1:1);};
function neighbours(a:number[], i:number){const x=i%L,y=Math.floor(i/L);return a[y*L+(x+1)%L]+a[y*L+(x+L-1)%L]+a[((y+1)%L)*L+x]+a[((y+L-1)%L)*L+x];}
/** Dinámica de Gibbs de Ising en una rejilla finita con fronteras periódicas. */
export default function IsingTemperature(){
  const [spins,setSpins]=useState(initial),[t,setT]=useState(2.4),[j,setJ]=useState(1),[h,setH]=useState(0),[sweep,setSweep]=useState(0),[running,setRunning]=useState(false),[selected,setSelected]=useState(65);
  useEffect(()=>{if(!running)return;const id=window.setInterval(()=>setSweep(x=>x+1),180);return()=>window.clearInterval(id);},[running]);
  useEffect(()=>{if(!sweep)return;setSpins(old=>{const a=[...old],r=rng(17000+sweep);for(let k=0;k<N;k++){const i=r.int(0,N-1),p=1/(1+Math.exp(-2*(j*neighbours(a,i)+h)/t));a[i]=r.uniform()<p?1:-1;}return a;});},[sweep]);
  const local=1/(1+Math.exp(-2*(j*neighbours(spins,selected)+h)/t)), mag=spins.reduce((a,b)=>a+b,0)/N;
  return <Widget layout="bottom" hint="Inicia la dinámica o avanza un barrido. Selecciona un espín: su probabilidad condicional depende solo de sus cuatro vecinos periódicos." onReset={()=>{setRunning(false);setSpins(initial());setSweep(0);setT(2.4);setJ(1);setH(0);setSelected(65);}} controls={<><Slider label="Temperatura T" value={t} min={.5} max={5} step={.1} onChange={setT}/><Slider label="Acoplamiento J" value={j} min={0} max={2} step={.1} onChange={setJ}/><Slider label="Campo h" value={h} min={-1} max={1} step={.1} onChange={setH}/><Button onClick={()=>setRunning(!running)}>{running?'Pausar':'Iniciar'}</Button><Button onClick={()=>setSweep(x=>x+1)}>Un barrido</Button></>} readouts={<><Readout label="Magnetización" value={mag.toFixed(3)}/><Readout label="Suma de vecinos" value={String(neighbours(spins,selected))}/><Readout label="P(espín + | vecinos)" value={local.toFixed(3)}/><Readout label="Barridos" value={String(sweep)}/></>}>
    <div role="grid" aria-label="Espines, selecciona una celda" style={{display:'grid',gridTemplateColumns:'repeat(12,minmax(0,1fr))',maxWidth:480,margin:'0 auto',gap:2}}>{spins.map((s,i)=><button key={i} role="gridcell" aria-label={'Espín '+(i+1)+': '+(s>0?'positivo':'negativo')} onClick={()=>setSelected(i)} style={{aspectRatio:'1',minWidth:0,border:i===selected?'2px solid var(--ink)':'1px solid var(--line)',background:s>0?'var(--viz-1)':'var(--viz-8)',cursor:'pointer'}}/>)}</div>
    <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>Azul: +1; rojo: −1. Rejilla finita, no una demostración de una transición de fase infinita.</p>
  </Widget>;
}
