import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, rng, useWidth, r2, num } from '@/widgets/kit';

type Kind = 'er' | 'ws' | 'ba';
function makeGraph(kind: Kind, n: number, p: number, k: number, beta: number, m: number, seed: number) {
  const random = rng(seed);
  const a = Array.from({ length: n }, () => new Set<number>());
  const add = (u: number, v: number) => { if (u !== v) { a[u].add(v); a[v].add(u); } };
  const remove = (u: number, v: number) => { a[u].delete(v); a[v].delete(u); };
  if (kind === 'er') {
    for (let u=0; u<n; u++) for (let v=u+1; v<n; v++) if (random.uniform() < p) add(u,v);
  } else if (kind === 'ws') {
    for (let u=0; u<n; u++) for (let d=1; d<=k/2; d++) add(u,(u+d)%n);
    for (let u=0; u<n; u++) for (let d=1; d<=k/2; d++) {
      const v=(u+d)%n;
      if (random.uniform()<beta && a[u].has(v)) {
        const candidates=Array.from({length:n},(_,i)=>i).filter(i=>i!==u && !a[u].has(i));
        if (candidates.length) { remove(u,v); add(u,candidates[random.int(0,candidates.length-1)]); }
      }
    }
  } else {
    for (let u=0;u<=m;u++) for (let v=u+1;v<=m;v++) add(u,v);
    for (let u=m+1;u<n;u++) {
      const chosen = new Set<number>();
      while (chosen.size<m) {
        const total = Array.from({length:u},(_,v)=>chosen.has(v)?0:a[v].size).reduce((x,y)=>x+y,0);
        let r=random.uniform()*total;
        for (let v=0;v<u;v++) if (!chosen.has(v)) { r-=a[v].size; if (r<=0) { chosen.add(v); break; } }
      }
      chosen.forEach(v=>add(u,v));
    }
  }
  return a;
}
function stats(a: Set<number>[]) {
  let cl=0, sum=0, pairs=0, largest=0;
  for (let s=0;s<a.length;s++) {
    const ns=[...a[s]], d=ns.length;
    if (d>=2) { let links=0; for (let i=0;i<d;i++) for(let j=i+1;j<d;j++) if(a[ns[i]].has(ns[j])) links++; cl+=2*links/(d*(d-1)); }
    const dist=Array(a.length).fill(-1); dist[s]=0; const q=[s];
    for (let i=0;i<q.length;i++) for(const v of a[q[i]]) if(dist[v]<0) { dist[v]=dist[q[i]]+1; q.push(v); }
    largest=Math.max(largest,q.length);
    for (let v=s+1;v<a.length;v++) if(dist[v]>=0) { sum+=dist[v]; pairs++; }
  }
  return { cl:cl/a.length, mean:pairs?sum/pairs:NaN, largest };
}

/** Simula tres modelos y calcula métricas sobre la misma realización mostrada. */
export default function GraphZoo({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [kind,setKind]=useState<Kind>('er'); const [n,setN]=useState(30); const [p,setP]=useState(0.04); const [beta,setBeta]=useState(0.1); const [k,setK]=useState(4); const [m,setM]=useState(2); const [seed,setSeed]=useState(1);
  const [ref,w]=useWidth<HTMLDivElement>(500,240);
  const a=useMemo(()=>makeGraph(kind,n,p,k,beta,m,seed),[kind,n,p,k,beta,m,seed]);
  const s=useMemo(()=>stats(a),[a]); const height=260; const radius=Math.min(w*0.38,110);
  const pos=Array.from({length:n},(_,i)=>[r2(w/2+radius*Math.cos(2*Math.PI*i/n)),r2(height/2+radius*Math.sin(2*Math.PI*i/n))]);
  const counts=Array(n).fill(0); a.forEach(ns=>counts[ns.size]++);
  return <Widget locale={locale} layout="bottom" hint={en ? 'Change parameters and seed: a single realization does not characterize the model.' : 'Cambia parámetros y semilla: una sola realización no caracteriza el modelo.'} onReset={()=>{setKind('er');setN(30);setP(0.04);setBeta(0.1);setK(4);setM(2);setSeed(1);}}
    controls={<><Segmented label={en ? 'Model' : 'Modelo'} value={kind} onChange={setKind} options={[{value:'er',label:'Erdős-Rényi'},{value:'ws',label:'Watts-Strogatz'},{value:'ba',label:'Barabási-Albert'}]} /><Slider label={en ? 'Nodes n' : 'Nodos n'} value={n} min={20} max={50} step={5} onChange={setN}/><Slider label={en ? 'Seed' : 'Semilla'} value={seed} min={1} max={20} step={1} onChange={setSeed}/>{kind==='er'?<Slider label={en ? 'Probability p' : 'Probabilidad p'} value={p} min={0} max={0.25} step={0.01} onChange={setP}/>:kind==='ws'?<><Slider label={en ? 'Initial degree k' : 'Grado inicial k'} value={k} min={2} max={8} step={2} onChange={setK}/><Slider label={en ? 'Rewiring β' : 'Recableado β'} value={beta} min={0} max={1} step={0.05} onChange={setBeta}/></>:<Slider label={en ? 'New edges m' : 'Aristas nuevas m'} value={m} min={1} max={5} step={1} onChange={setM}/>}</>}
    readouts={<><Readout label={en ? 'Largest component' : 'Componente mayor'} value={`${s.largest} / ${n}`} /><Readout label={en ? 'Mean clustering' : 'Clustering medio'} value={num(s.cl,3)} /><Readout label={en ? 'Mean finite distance' : 'Distancia media finita'} value={Number.isFinite(s.mean)?num(s.mean,2):(en ? 'no pairs' : 'sin pares')} /></>}>
    <div ref={ref} style={{minWidth:0}}><svg width={w} height={height} role="img" aria-label={en ? 'Graph realization, nodes arranged in a circle' : 'Realización del grafo, nodos en círculo'}>{a.flatMap((ns,u)=>[...ns].filter(v=>v>u).map(v=><line key={`${u}-${v}`} x1={pos[u][0]} y1={pos[u][1]} x2={pos[v][0]} y2={pos[v][1]} stroke="var(--viz-1)" strokeOpacity="0.35"/>))}{pos.map(([x,y],i)=><circle key={i} cx={x} cy={y} r="4" fill="var(--viz-1)" stroke="var(--surface)" strokeWidth="1"/>)}</svg></div>
    <div style={{color:'var(--ink-2)',fontSize:'0.85rem'}}>{en ? 'Degree histogram, logarithmic scales on both axes (degree 0 is shown separately)' : 'Histograma de grados, escala logarítmica en ambos ejes (el grado 0 se indica aparte)'}: {counts[0]} {en ? 'isolated nodes' : 'nodos aislados'}.</div>
    <svg viewBox="0 0 320 145" width="100%" height="145" role="img" aria-label={en ? 'Frequency of positive degrees on a logarithmic scale' : 'Frecuencia de grados positivos en escala logarítmica'}>
      <line x1="40" y1="115" x2="300" y2="115" stroke="var(--viz-axis)"/><line x1="40" y1="15" x2="40" y2="115" stroke="var(--viz-axis)"/>
      {counts.map((c,d)=>d>0&&c>0?<circle key={d} cx={r2(40+250*Math.log(d)/Math.log(n-1))} cy={r2(115-90*Math.log(c)/Math.log(n))} r="4" fill="var(--viz-1)"/>:null)}
      <text x="40" y="135" textAnchor="middle" fill="var(--ink)" fontSize="11">1</text><text x="290" y="135" textAnchor="middle" fill="var(--ink)" fontSize="11">{n-1}</text>
      <text x="30" y="118" textAnchor="end" fill="var(--ink)" fontSize="11">1</text><text x="30" y="28" textAnchor="end" fill="var(--ink)" fontSize="11">{n}</text>
      <text x="170" y="145" textAnchor="middle" fill="var(--ink)" fontSize="11">{en ? 'degree' : 'grado'}</text>
    </svg>
  </Widget>;
}
