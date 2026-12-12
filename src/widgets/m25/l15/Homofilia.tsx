import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, LineChart, rng, pct } from '@/widgets/kit';

type R=ReturnType<typeof rng>;
const sigmoid=(z:number)=>1/(1+Math.exp(-Math.max(-30,Math.min(30,z))));
function fit(X:number[][], y:number[], random:R){
 const d=X[0].length,h=6,w=Array.from({length:h},()=>Array.from({length:d},()=>random.normal(0,.2))),b=Array(h).fill(0),v=Array.from({length:h},()=>random.normal(0,.2));let bias=0;
 for(let ep=0;ep<150;ep++) {const gw=w.map(row=>row.map(()=>0)),gb=Array(h).fill(0),gv=Array(h).fill(0);let go=0;
  for(let i=0;i<40;i++){const a=w.map((row,k)=>Math.max(0,b[k]+row.reduce((s,t,j)=>s+t*X[i][j],0)));const delta=sigmoid(bias+a.reduce((s,t,j)=>s+t*v[j],0))-y[i];go+=delta;
   for(let k=0;k<h;k++){gv[k]+=delta*a[k];const e=a[k]>0?delta*v[k]:0;gb[k]+=e;for(let j=0;j<d;j++)gw[k][j]+=e*X[i][j];}}
  const rate=.2/40;bias-=rate*go;for(let k=0;k<h;k++){v[k]-=rate*gv[k];b[k]-=rate*gb[k];for(let j=0;j<d;j++)w[k][j]-=rate*gw[k][j];}}
 let correct=0;for(let i=40;i<60;i++){const z=bias+w.reduce((s,row,k)=>s+v[k]*Math.max(0,b[k]+row.reduce((a,t,j)=>a+t*X[i][j],0)),0);if((sigmoid(z)>=.5?1:0)===y[i])correct++;}return correct/20;
}
function experiment(seed:number){const out=[];for(let p=0;p<=10;p++){const r=rng(seed+101*p),y=Array.from({length:60},(_,i)=>i%2),x=y.map(t=>(2*t-1)*.45+r.normal()),adj=y.map(()=>[] as number[]);let same=0,total=0;
 for(let i=0;i<60;i++)for(let j=i+1;j<60;j++)if(r.uniform()<.35*(y[i]===y[j]?p/10:1-p/10)){adj[i].push(j);adj[j].push(i);total++;if(y[i]===y[j])same++;}
 const neighbor=x.map((_,i)=>adj[i].length?adj[i].reduce((a,j)=>a+x[j],0)/adj[i].length:0);
 const smooth=x.map((v,i)=>(v+adj[i].reduce((a,j)=>a+x[j],0))/(1+adj[i].length));
 const scores=[fit(x.map(v=>[v]),y,r),fit(smooth.map(v=>[v]),y,r),fit(x.map((v,i)=>[v,neighbor[i]]),y,r)];out.push({p:p/10,hom:total?same/total:0,scores});}return out;}

/** Entrena tres pequeños clasificadores en SBM reproducibles y muestra test. */
export default function Homofilia({locale='es'}:{locale?:'es'|'en'}){const en=locale==='en';const [level,setLevel]=useState(5);const data=useMemo(()=>experiment(31),[]),current=data[level];const names=en?['MLP','Diffusion + MLP','Ego + neighbors']:['MLP','Difusión + MLP','Ego + vecinos'];const series=names.map((name,i)=>({name,color:`var(--viz-${i+1})`,points:data.map((d):[number,number]=>[d.p,d.scores[i]])}));return <Widget locale={locale} layout="bottom" hint={en?"Change relative same-class edge probability. Curves come from training and testing on 11 small graphs.":"Cambia la probabilidad relativa de aristas de la misma clase. Las curvas proceden de entrenamiento y test en 11 grafos pequeños."} onReset={()=>setLevel(5)} controls={<Slider label={en?"Relative within-class edge probability":"Probabilidad relativa de aristas dentro de clase"} value={level} min={0} max={10} step={1} onChange={setLevel} format={v=>String(v/10)}/>} readouts={<><Readout label={en?"Observed homophily":"Homofilia observada"} value={pct(current.hom)}/>{names.map((name,i)=><Readout key={name} label={name} value={pct(current.scores[i])}/>)}</>}><p>{en?'Each classifier panel uses the same axes.':'Cada panel de clasificador usa los mismos ejes.'}</p><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,260px),1fr))',gap:'1rem'}}>{series.map(item=><section key={item.name} aria-label={item.name}><strong>{item.name}</strong><LineChart series={[item]} x={{label:en?"Relative within-class edge probability":"Probabilidad relativa de enlace dentro de clase",domain:[0,1]}} y={{label:en?"Test accuracy (%)":"Exactitud de test (%)",domain:[0,1],format:v=>String(Math.round(v*100))}} marker={level/10} height={220}/></section>)}</div></Widget>;}
