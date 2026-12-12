import { useMemo, useState } from 'react';
import { Widget, Slider, Select, Readout, rng, r2, num } from '@/widgets/kit';
import { eigSym, laplacian, type Edge } from './lib';

type Family='path'|'cycle'|'grid'|'complete'|'star'|'regular';
export function graph(kind:Family,n:number,seed:number) {
  let size=n; const edges:Edge[]=[]; const add=(a:number,b:number)=>edges.push([a,b,1]);
  if(kind==='grid') {const side=n<=8?3:4;size=side*side;for(let i=0;i<side;i++) for(let j=0;j<side;j++){const a=i*side+j;if(i+1<side)add(a,a+side);if(j+1<side)add(a,a+1);}}
  else if(kind==='complete') {for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)add(i,j);}
  else if(kind==='star') {for(let i=1;i<n;i++)add(0,i);}
  else {
    for(let i=0;i<n-1;i++)add(i,i+1);
    if(kind==='cycle'||kind==='regular') add(n-1,0);
    if(kind==='regular') {
      const random=rng(seed); let match:number[][]|null=null;
      for(let trial=0;trial<500&&!match;trial++) {
        const perm=Array.from({length:n},(_,i)=>i);
        for(let i=n-1;i>0;i--){const j=random.int(0,i);[perm[i],perm[j]]=[perm[j],perm[i]];}
        const pairs=Array.from({length:n/2},(_,i)=>[perm[2*i],perm[2*i+1]]);
        if(pairs.every(([a,b])=>Math.abs(a-b)!==1&&Math.abs(a-b)!==n-1))match=pairs;
      }
      (match??Array.from({length:n/2},(_,i)=>[i,i+n/2])).forEach(([a,b])=>add(a,b));
    }
  }
  return {size,edges};
}

/** Compara espectros combinatorios y autovectores de familias finitas concretas. */
export default function FamilySpectra({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [kind,setKind]=useState<Family>('path'),[n,setN]=useState(8),[seed,setSeed]=useState(1),[index,setIndex]=useState(2);
  const g=useMemo(()=>graph(kind,n,seed),[kind,n,seed]);
  const eig=useMemo(()=>eigSym(laplacian(g.size,g.edges)),[g]); const chosen=Math.min(index,g.size), vector=eig.vectors[chosen-1], max=Math.max(...vector.map(Math.abs))||1;
  const maxStack=Math.max(...eig.values.map((v,i)=>eig.values.slice(0,i).filter(x=>Math.abs(x-v)<1e-7).length));
  const spectrumHeight=Math.max(55,48+7*maxStack), baseline=spectrumHeight-25;
  const side=Math.round(Math.sqrt(g.size));
  const pos=Array.from({length:g.size},(_,i)=>kind==='grid'?[55+(i%side)*210/(side-1),25+Math.floor(i/side)*140/(side-1)]:kind==='star'&&i===0?[160,95]:[160+85*Math.cos(2*Math.PI*(kind==='star'?i-1:i)/(kind==='star'?g.size-1:g.size)),95+70*Math.sin(2*Math.PI*(kind==='star'?i-1:i)/(kind==='star'?g.size-1:g.size))]);
  return <Widget locale={locale} layout="bottom" hint={en ? 'Choose a family and a mode. The basis within a repeated eigenspace is not unique.' : 'Elige una familia y un modo. La base dentro de autovalores repetidos no es única.'} onReset={()=>{setKind('path');setN(8);setSeed(1);setIndex(2);}}
    controls={<><Select label={en ? 'Family' : 'Familia'} value={kind} onChange={setKind} options={[{value:'path',label:en ? 'Path' : 'Camino'},{value:'cycle',label:en ? 'Cycle' : 'Ciclo'},{value:'grid',label:en ? 'Grid' : 'Rejilla'},{value:'complete',label:en ? 'Complete' : 'Completo'},{value:'star',label:en ? 'Star' : 'Estrella'},{value:'regular',label:en ? 'Degree-3 regular' : 'Regular de grado 3'}]}/><Slider label={en ? 'Size n' : 'Tamaño n'} value={n} min={6} max={12} step={2} onChange={setN}/>{kind==='regular'&&<Slider label={en ? 'Seed' : 'Semilla'} value={seed} min={1} max={20} step={1} onChange={setSeed}/>}<Slider label={en ? 'Ordered eigenvector' : 'Autovector ordenado'} value={chosen} min={1} max={g.size} step={1} onChange={setIndex}/></>}
    readouts={<><Readout label={en ? 'Actual nodes' : 'Nodos reales'} value={String(g.size)}/><Readout label={en ? 'Selected eigenvalue' : 'Autovalor elegido'} value={num(eig.values[chosen-1],4)}/></>}>
    <svg viewBox="0 0 320 190" width="100%" height="190" role="img" aria-label={en ? 'Graph colored by eigenvector' : 'Grafo coloreado por autovector'}>
      {g.edges.map(([u,v],i)=><line key={i} x1={r2(pos[u][0])} y1={r2(pos[u][1])} x2={r2(pos[v][0])} y2={r2(pos[v][1])} stroke="var(--line-strong)"/>)}
      {pos.map(([x,y],i)=><g key={i}><circle cx={r2(x)} cy={r2(y)} r="7" fill={vector[i]>=0?'var(--div-pos)':'var(--div-neg)'} fillOpacity={r2(0.2+0.8*Math.abs(vector[i])/max)} stroke="var(--ink-2)"/><text x={r2(x+9)} y={r2(y-7)} fontSize="9" fill="var(--ink)">{i+1}</text></g>)}
    </svg>
    <p style={{fontSize:'0.85rem',color:'var(--ink-2)'}}>{en ? 'Red: positive coordinate; blue: negative. Intensity is scaled by the largest absolute value.' : 'Rojo: coordenada positiva; azul: negativa. La intensidad se escala al máximo absoluto.'}</p>
    <p style={{fontSize:'0.85rem',color:'var(--ink-2)',overflowWrap:'anywhere'}}>{en ? 'Coordinate by node, rounded to three decimals' : 'Coordenada por nodo, redondeada a tres decimales'}: {vector.map((value,i)=>`${i+1}: ${num(value,3)}`).join(' · ')}</p>
    <svg viewBox={`0 0 320 ${spectrumHeight}`} width="100%" height={spectrumHeight} role="group" aria-label={en ? 'Ordered Laplacian eigenvalues' : 'Autovalores del Laplaciano en orden'}>
      <line x1="25" x2="305" y1={baseline} y2={baseline} stroke="var(--ink-2)"/>
      {eig.values.map((value,i)=>{const repeats=eig.values.slice(0,i).filter(x=>Math.abs(x-value)<1e-7).length, x=r2(25+280*value/g.size), y=r2(baseline-8-repeats*7);return <g key={i} role="button" tabIndex={0} aria-label={en ? `Mode ${i+1}, eigenvalue ${num(value,3)}` : `Modo ${i+1}, autovalor ${num(value,3)}`} onClick={()=>setIndex(i+1)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setIndex(i+1);}}}><circle cx={x} cy={y} r="10" fill="transparent"/><circle cx={x} cy={y} r={i===chosen-1?5:3.5} fill={i===chosen-1?'var(--viz-5)':'var(--viz-1)'} pointerEvents="none"/></g>;})}
      <text x="25" y={spectrumHeight-8} textAnchor="middle" fill="var(--ink)" fontSize="11">0</text><text x="305" y={spectrumHeight-8} textAnchor="middle" fill="var(--ink)" fontSize="11">{g.size}</text>
    </svg>
    <p style={{fontSize:'0.85rem',color:'var(--ink-2)'}}>{en ? 'The magenta point is the selected mode. The grid uses 3×3 when n ≤ 8 and 4×4 when n ≥ 10. The regular graph adds a nonduplicate perfect matching to a cycle; it is one sample from this family, not a uniform random regular graph.' : 'El punto magenta es el modo elegido. La rejilla usa 3×3 si n ≤ 8 y 4×4 si n ≥ 10. El regular se obtiene sumando al ciclo un emparejamiento perfecto sin duplicados; es una muestra de esta familia, no un regular uniforme.'}</p>
  </Widget>;
}
