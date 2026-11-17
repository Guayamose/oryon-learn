import {useMemo,useState} from 'react';
import {Widget,Readout,Player,Button,useStepper,num} from '@/widgets/kit';
const p=[.35,.25,.12,.1,.08,.05,.03,.02],q=[.1,.25,.8,.6,.7,.5,.3,0],logits=p.map(Math.log);
function gen(seed:number){let x=seed>>>0;return ()=>{x=(x+0x6d2b79f5)>>>0;let t=Math.imul(x^(x>>>15),1|x);t^=t+Math.imul(t^(t>>>7),61|t);return (((t^(t>>>14))>>>0)+.5)/4294967296}}
function halving(seed:number){const rng=gen(seed),noise=p.map(()=>-Math.log(-Math.log(rng()))),n=Array(8).fill(0);let active=Array.from({length:8},(_,i)=>i).sort((a,b)=>logits[b]+noise[b]-logits[a]-noise[a]);let left=16;
 const frames=[{active:[...active],n:[...n],round:0}];
 while(active.length>1&&left){const each=Math.max(1,Math.floor(left/(active.length*Math.ceil(Math.log2(active.length)))));for(const a of active){for(let i=0;i<each&&left;i++){n[a]++;left--}}
  active.sort((a,b)=>(logits[b]+noise[b]+(n[b]?q[b]:0))-(logits[a]+noise[a]+(n[a]?q[a]:0)));active=active.slice(0,Math.ceil(active.length/2));frames.push({active:[...active],n:[...n],round:frames.length});}
 while(left){n[active[0]]++;left--}frames[frames.length-1]={active:[...active],n:[...n],round:frames.length-1};return {frames,action:active[0],noise};}
function puct(){const n=Array(8).fill(0),w=Array(8).fill(0);for(let t=0;t<16;t++){let best=-Infinity,a=0;for(let i=0;i<8;i++){const score=(n[i]?w[i]/n[i]:0)+1.5*p[i]*Math.sqrt(1+t)/(1+n[i]);if(score>best){best=score;a=i}}n[a]++;w[a]+=q[a]}return n.indexOf(Math.max(...n))}
export default function GumbelHalving(){const [seed,setSeed]=useState(12345),player=useStepper(4,{interval:900});const trace=useMemo(()=>halving(seed),[seed]),frame=trace.frames[player.step],baseline=p.reduce((s,v,i)=>s+v*q[i],0),fraction=useMemo(()=>Array.from({length:500},(_,i)=>halving(12345+10007*i).action).filter(a=>q[a]>baseline).length/500,[baseline]);const selected=puct();
 return <Widget hint="Bandido determinista de ocho acciones: Q es exacto al visitarlo. La fracción cuenta selecciones con Q mayor que el valor esperado del prior."
 onReset={()=>{setSeed(12345);player.reset()}} controls={<><Player stepper={player} label={i=>i?'Ronda '+i:'Candidatos'}/><Button onClick={()=>{setSeed(seed+1);player.reset()}}>Otra muestra</Button></>}
 readouts={<><Readout label="Valor esperado del prior" value={num(baseline,3)}/><Readout label="Gumbel: fracción superior" value={num(fraction,3)}/><Readout label="PUCT: fracción superior" value={q[selected]>baseline?'1':'0'}/><Readout label="PUCT: Q de acción final" value={num(q[selected],3)}/></>}>
 <div style={{padding:16,fontSize:13}}><p>Presupuesto 16; quedan {frame.active.length} candidatos. El color marca los supervivientes.</p><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(115px,1fr))',gap:8}}>{p.map((v,i)=><div key={i} style={{padding:8,border:'1px solid var(--line)',borderRadius:6,background:frame.active.includes(i)?'var(--surface-3)':'var(--surface)',opacity:frame.active.includes(i)?1:.55}}><strong>Acción {i+1}</strong><br/>prior {num(v,2)} · Q {num(q[i],2)}<br/>Gumbel {num(trace.noise[i],2)} · visitas {frame.n[i]}</div>)}</div></div></Widget>;
}
