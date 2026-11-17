import { useMemo,useState } from 'react';
import { Widget,Slider,Readout,rng,num,useNarrow } from '@/widgets/kit';
const L=10,N=100;
const truth=Array.from({length:N},(_,i)=>{const x=i%L,y=Math.floor(i/L);return x===4||y===5||(x>=6&&x<=8&&y>=2&&y<=4)?1:-1;});
const initial=rng(51),obs=truth.map(v=>initial.uniform()<.2?-v:v);
function neighbor(a:number[],i:number){const x=i%L,y=Math.floor(i/L);return (x>0?a[i-1]:0)+(x<L-1?a[i+1]:0)+(y>0?a[i-L]:0)+(y<L-1?a[i+L]:0);}
export default function GibbsImage(){
 const [J,setJ]=useState(.7),[samples,setSamples]=useState(50),narrow=useNarrow();
 const result=useMemo(()=>{const eta=.5*Math.log(4),r=rng(223),x=obs.slice(),mode=obs.slice(),mean=Array(N).fill(0);for(let t=0;t<20;t++)for(let i=0;i<N;i++){const h=J*neighbor(mode,i)+eta*obs[i];if(h!==0)mode[i]=h>0?1:-1;}for(let t=0;t<50+samples;t++){for(let i=0;i<N;i++){const h=J*neighbor(x,i)+eta*obs[i];x[i]=r.uniform()<1/(1+Math.exp(-2*h))?1:-1;}if(t>=50)for(let i=0;i<N;i++)mean[i]+=(x[i]>0?1:0)/samples;}return {mean,mode};},[J,samples]);
 const acc=(a:number[])=>a.reduce((s,v,i)=>s+((v>.5?1:-1)===truth[i]?1:0),0)/N;
 const panels=[{title:'Observada',v:obs.map(x=>(x+1)/2)},{title:'ICM puntual',v:result.mode.map(x=>(x+1)/2)},{title:'Media posterior',v:result.mean}];
 return <Widget layout="bottom" hint="Mismo dibujo y corrupción de m14-l03: ruido 0.2 y semilla 51. Gibbs descarta 50 barridos; estas muestras correlacionadas no garantizan equilibrio." onReset={()=>{setJ(.7);setSamples(50);}} controls={<><Slider label="Acoplamiento J" min={0} max={1.5} step={.1} value={J} onChange={setJ}/><Slider label="Barridos acumulados" min={10} max={200} step={10} value={samples} onChange={setSamples}/></>} readouts={<><Readout label="Acierto ICM" value={num(acc(panels[1].v)*100,0)+' %'}/><Readout label="Acierto umbral media" value={num(acc(result.mean)*100,0)+' %'}/></>}>
 <div style={{display:'grid',gridTemplateColumns:narrow?'1fr':'repeat(3,minmax(0,1fr))',gap:'.6rem'}}>{panels.map(p=><div key={p.title} style={{maxWidth:300,width:'100%',margin:'auto'}}><p style={{textAlign:'center',fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{p.title}</p><div aria-label={p.title} style={{display:'grid',gridTemplateColumns:'repeat(10,1fr)',gap:1}}>{p.v.map((v,i)=><div key={i} style={{aspectRatio:'1',background:`color-mix(in srgb, var(--viz-1) ${Math.round(100*v)}%, var(--surface-3))`}}/>)}</div></div>)}</div>
 <div style={{padding:'.5rem',fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>En la media posterior el color indica probabilidad estimada de espín +1. El dibujo verdadero es conocido solo en esta simulación.</div>
 </Widget>;
}
