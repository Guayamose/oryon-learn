import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, LineChart, rng, num, pct } from '@/widgets/kit';

const edges=[[[0,1],[1,2],[2,3],[3,4],[4,5],[5,0]],[[0,1],[1,2],[2,0],[3,4],[4,5],[5,3]]];
function sample(g:number, random:ReturnType<typeof rng>) {
  const z=Array.from({length:6},()=>random.uniform()<0.5?-1:1);
  let h=z.slice();
  for(let k=0;k<3;k++) {const next=Array(6).fill(0); for(const [u,v] of edges[g]) {next[u]+=h[v];next[v]+=h[u];} h=next;}
  return z.reduce((s,x,i)=>s+x*h[i],0)/6;
}
/** Estimador de traza con atributos aleatorios y propagación de tres pasos. */
export default function Dados(){
  const [n,setN]=useState(64),[seed,setSeed]=useState(7);
  const rows=useMemo(()=>{const r=rng(seed);return [0,1].map(g=>Array.from({length:128},()=>sample(g,r)));},[seed]);
  const stats=rows.map(a=>{const xs=a.slice(0,n),mean=xs.reduce((s,x)=>s+x,0)/n;return {mean,sd:Math.sqrt(xs.reduce((s,x)=>s+(x-mean)**2,0)/n)};});
  const trials=useMemo(()=>{const r=rng(seed+10000);return [0,1].map(g=>Array.from({length:128},()=>Array.from({length:128},()=>sample(g,r))));},[seed]);
  const averages=trials.map(groups=>groups.map(group=>group.slice(0,n).reduce((a,b)=>a+b,0)/n));
  const v=averages[1],vmean=v.reduce((a,b)=>a+b,0)/v.length;
  const sd=Math.sqrt(v.reduce((a,b)=>a+(b-vmean)**2,0)/v.length);
  const accuracy=(averages[0].filter(x=>x<1).length+averages[1].filter(x=>x>=1).length)/256;
  const series=rows.map((a,g)=>{let s=0;return {name:g?'Dos triángulos':'Ciclo',color:g?'var(--viz-2)':'var(--viz-1)',points:a.slice(0,n).map((x,i):[number,number]=>{s+=x;return [i+1,s/(i+1)];})};});
  return <Widget layout="bottom" hint="Aumenta las muestras y cambia la semilla. Las 256 repeticiones estiman la variabilidad del promedio y la precisión de un umbral fijo." onReset={()=>{setN(64);setSeed(7);}} controls={<><Slider label="Muestras" value={n} min={1} max={128} step={1} onChange={setN}/><Slider label="Semilla" value={seed} min={1} max={30} step={1} onChange={setSeed}/></>} readouts={<><Readout label="Media del ciclo" value={num(stats[0].mean,2)}/><Readout label="Media de los triángulos" value={num(stats[1].mean,2)}/><Readout label="Desviación del promedio, triángulos" value={num(sd,2)}/><Readout label="Acierto con umbral 1" value={pct(accuracy)}/></>}>
    <LineChart series={series} x={{label:'Número de muestras',domain:[1,Math.max(2,n)]}} y={{label:'Estimación media de triángulos',domain:[-8,8]}} height={250}/>
  </Widget>;
}
