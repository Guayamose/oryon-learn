import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,rng,num} from '@/widgets/kit';

/** Muestras gaussianas normalizadas y sus cosenos entre todos los pares. */
export default function NearOrthogonal({locale='es'}:{locale?:'es'|'en'}){const en=locale==='en';
 const [n,setN]=useState(40),[d,setD]=useState(64),[eps,setEps]=useState(.3);
 const values=useMemo(()=>{const g=rng(2042); const vectors=Array.from({length:n},()=>{const v=Array.from({length:d},()=>g.normal());const norm=Math.hypot(...v);return v.map(x=>x/norm)});const cos:number[]=[];for(let i=0;i<n;i++)for(let j=0;j<i;j++)cos.push(vectors[i].reduce((a,x,k)=>a+x*vectors[j][k],0));return cos},[n,d]);
 const bins=Array(20).fill(0);for(const c of values)bins[Math.min(19,Math.floor((c+1)*10))]++;
 const max=Math.max(...bins,1), violations=values.filter(x=>Math.abs(x)>eps).length;
 return <Widget layout="bottom" hint={en?"Increase d and then n: the maximum depends on the number of pairs, not just the typical cosine.":"Aumenta d y después n: el máximo depende del número de pares, no solo del coseno típico."} onReset={()=>{setN(40);setD(64);setEps(.3)}} controls={<><Slider label={en?"Number of vectors n":"Número de vectores n"} min={2} max={100} step={1} value={n} onChange={setN}/><Slider label={en?"Dimension d":"Dimensión d"} min={2} max={256} step={1} value={d} onChange={setD}/><Slider label={en?"Tolerance ε":"Tolerancia ε"} min={.05} max={.8} step={.05} value={eps} onChange={setEps}/></>} readouts={<><Readout label={en?"Maximum |cosine|":"Máximo |coseno|"} value={num(Math.max(...values.map(Math.abs)),3)}/><Readout label={en?"Pairs outside ε":"Pares fuera de ε"} value={`${violations} / ${values.length}`}/><Readout label={en?"Typical scale 1/√d":"Escala típica 1/√d"} value={num(1/Math.sqrt(d),3)}/></>}>
 <div style={{padding:'1rem'}}><svg viewBox="0 0 440 170" role="img" aria-label={en?"Histogram of pairwise cosines":"Histograma de cosenos entre pares"} style={{width:'100%'}}>{bins.map((v,i)=><rect key={i} x={30+i*19} y={140-120*v/max} width="17" height={120*v/max} fill="var(--viz-1)"/>)}<line x1="30" x2="410" y1="140" y2="140" stroke="var(--ink)"/><text x="30" y="162" fill="var(--ink)">−1</text><text x="215" y="162" fill="var(--ink)">0</text><text x="395" y="162" fill="var(--ink)">1</text></svg></div>
 </Widget>;
}
