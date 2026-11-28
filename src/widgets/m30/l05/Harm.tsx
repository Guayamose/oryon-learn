import {useState} from 'react';
import {Widget, Plot, PointMark, InfiniteLine, Slider, Segmented, Readout, Legend, rng, num, r2, type Vec2} from '@/widgets/kit';
type Mode='along'|'across';
const r=rng(80);
const make=()=>Array.from({length:300},()=>{const x=r2(r.normal()), y=r2(r.normal()), label=x+r2(r.normal(0,.5))>=0;return {x,y,label};});
const cal=make(), ref=make(), target=make();
const conf=(x:number)=>1/(1+Math.exp(-3*Math.abs(x)));
const calAcc=cal.filter(v=>(v.x>=0)===v.label).length/cal.length;
const sorted=cal.map(v=>conf(v.x)).sort((a,b)=>a-b);
const cutoff=sorted[Math.floor((1-calAcc)*(sorted.length-1))];
const ks=(a:number[],b:number[])=>{const xs=[...a,...b].sort((x,y)=>x-y);let i=0,j=0,d=0;const A=[...a].sort((x,y)=>x-y),B=[...b].sort((x,y)=>x-y);for(const x of xs){while(i<A.length&&A[i]<=x)i++;while(j<B.length&&B[j]<=x)j++;d=Math.max(d,Math.abs(i/A.length-j/B.length));}return d;};
/** Desplazamiento paralelo o perpendicular a una frontera y limitación de ATC. */
export default function Harm({ locale = 'es' }: { locale?: 'es' | 'en' }) {
 const en = locale === 'en';
 const [mode,setMode]=useState<Mode>('along');const [distance,setDistance]=useState(1);
 const dx=mode==='across'?distance:0,dy=mode==='along'?distance:0;
 const shifted=target.map(v=>({...v,x:r2(v.x+dx),y:r2(v.y+dy)}));
 const accuracy=shifted.filter(v=>(v.x>=0)===v.label).length/shifted.length;
 const atc=shifted.filter(v=>conf(v.x)>cutoff).length/shifted.length;
 const drift=Math.max(ks(ref.map(v=>v.x),shifted.map(v=>v.x)),ks(ref.map(v=>v.y),shifted.map(v=>v.y)));
 return <Widget locale={locale} layout="bottom" hint={en ? "The shift preserves the original label. Compare parallel and perpendicular shifts; ATC has no guarantee for this mechanism." : "El desplazamiento conserva la etiqueta original. Compara paralelo y perpendicular; ATC no tiene garantía para este mecanismo."} onReset={()=>{setMode('along');setDistance(1);}} controls={<><Segmented label={en ? "Direction" : "Dirección"} value={mode} onChange={setMode} options={[{value:'along',label:(en ? 'Parallel' : 'Paralela')},{value:'across',label:(en ? 'Perpendicular' : 'Perpendicular')}]}/><Slider label={en ? "Shift" : "Desplazamiento"} value={distance} min={0} max={2} step={.1} onChange={setDistance}/></>} readouts={<><Readout label={en ? "Maximum KS D" : "D de KS máximo"} value={num(drift,3)}/><Readout label={en ? "True accuracy" : "Exactitud real"} value={num(accuracy,3)}/><Readout label={en ? "Unlabeled ATC" : "ATC sin etiquetas"} value={num(atc,3)}/></>}>
 <Legend items={[{label:(en ? 'Reference' : 'Referencia'),color:'var(--viz-1)',kind:'dot'},{label:(en ? 'Target' : 'Destino'),color:'var(--viz-8)',kind:'dot'},{label:(en ? 'Boundary' : 'Frontera'),color:'var(--ink-2)',kind:'dash'}]}/>
 <div style={{maxWidth:480,margin:'0 auto'}}><Plot x={[-3,4]} y={[-3,4]} ariaLabel={en ? "Shift relative to a vertical boundary" : "Desplazamiento respecto a una frontera vertical"}><InfiniteLine point={[0,0]} direction={[0,1]} color="var(--ink-2)" dashed/>{ref.slice(0,80).map((v,i)=><PointMark key={'r'+i} at={[v.x,v.y] as Vec2} color="var(--viz-1)" r={3}/>)}{shifted.slice(0,80).map((v,i)=><PointMark key={'t'+i} at={[v.x,v.y] as Vec2} color="var(--viz-8)" r={3}/>)}</Plot></div>
 <p>{en ? "The cloud shows 80 of 300 examples from each set. Maximum KS is a descriptive indicator, not a p-value or calibrated sequential alarm." : "La nube muestra 80 de los 300 ejemplos de cada conjunto. El máximo de KS es un indicador descriptivo, no un p-valor ni una alarma secuencial calibrada."}</p>
 </Widget>;
}
