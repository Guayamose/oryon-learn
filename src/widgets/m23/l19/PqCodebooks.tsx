import { useState } from 'react';
import { Widget, Segmented, Readout, Plot, PointMark, Draggable, Segment, Legend, num, clamp } from '@/widgets/kit';
type V=[number,number];
const grid=(n:number):V[]=>Array.from({length:n*n},(_,i)=>[-1.5+3*(i%n)/(n-1),-1.5+3*Math.floor(i/n)/(n-1)]);
const closest=(p:V,book:V[])=>book.map((v,i)=>({i,d:(p[0]-v[0])**2+(p[1]-v[1])**2})).sort((a,b)=>a.d-b.d||a.i-b.i)[0];
/** Dos diccionarios explícitos cuantizan dos subvectores bidimensionales. */
export default function PqCodebooks({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [a,setA]=useState<V>([0.3,0.8]);const [b,setB]=useState<V>([-0.8,0.2]);const [mode,setMode]=useState('4');
  const n=Number(mode),book=grid(n),ca=closest(a,book),cb=closest(b,book);
  const panel=(p:V,set:(v:V)=>void,index:number)=><Plot x={[-2,2]} y={[-2,2]} height={320} ariaLabel={`${en ? "Subspace" : "Subespacio"} ${index+1}`}>
    {book.map((v,i)=><PointMark key={i} at={v} color="var(--ink-3)" r={4}/>)}
    <Segment from={p} to={book[closest(p,book).i]} color="var(--viz-8)" dashed/>
    <PointMark at={book[closest(p,book).i]} color="var(--viz-2)" r={7}/>
    <Draggable value={p} onChange={v=>set([clamp(v[0],-2,2),clamp(v[1],-2,2)])} color="var(--viz-1)" name={`subvector ${index+1}`}/>
  </Plot>;
  return <Widget locale={locale} layout="bottom" hint={en ? "Drag each subvector; centroids form an explicit grid, not a learned codebook." : "Arrastra cada subvector; los centroides son una rejilla explícita, no un diccionario aprendido."} onReset={()=>{setA([0.3,0.8]);setB([-0.8,0.2]);setMode('4');}} controls={<Segmented label={en ? "Centroids per subspace" : "Centroides por subespacio"} value={mode} onChange={setMode} options={[{value:'2',label:'4'},{value:'4',label:'16'}]}/>} readouts={<><Readout label={en ? "Codes (zero-based indices)" : "Códigos (índices desde 0)"} value={`${ca.i}, ${cb.i}`}/><Readout label={en ? "Total Euclidean error" : "Error euclídeo total"} value={num(Math.sqrt(ca.d+cb.d),3)}/><Readout label={en ? "Bits per vector" : "Bits por vector"} value={String(2*Math.log2(book.length))}/></>}>
    <Legend items={[{label:'Original',color:'var(--viz-1)',kind:'dot'},{label:(en ? 'Selected centroid' : 'Centroide elegido'),color:'var(--viz-2)',kind:'dot'}]}/>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 16rem),1fr))',gap:'0.5rem',minWidth:0}}><div style={{minWidth:0}}>{panel(a,setA,0)}</div><div style={{minWidth:0}}>{panel(b,setB,1)}</div></div>
  </Widget>;
}
