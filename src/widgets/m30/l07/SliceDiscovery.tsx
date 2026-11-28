import {useMemo,useState} from 'react';
import {Widget,Plot,PointMark,Slider,Readout,Legend,rng,r2,num,type Vec2} from '@/widgets/kit';
type Sample={p:Vec2;error:boolean};
const random=rng(67);
const generate=(n:number):Sample[]=>Array.from({length:n},()=>{const rare=random.uniform()<.2;const x=r2(random.normal(rare?1.5:-.4,.65));const y=r2(random.normal(rare?1.2:-.3,.65));return {p:[x,y],error:random.uniform()<(rare?.45:.08)};});
const discovery=generate(400),test=generate(500);
const nearest=(p:Vec2,centers:Vec2[])=>centers.reduce((best,c,i)=>((p[0]-c[0])**2+(p[1]-c[1])**2)<((p[0]-centers[best][0])**2+(p[1]-centers[best][1])**2)?i:best,0);
const wilson=(success:number,n:number)=>{if(!n)return [NaN,NaN];const z=1.96,p=success/n,d=1+z*z/n,mid=(p+z*z/(2*n))/d,rad=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/d;return [mid-rad,mid+rad];};
/** Agrupa errores en descubrimiento y confirma el grupo seleccionado en una muestra independiente. */
export default function SliceDiscovery({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [k,setK]=useState(3);
 const result=useMemo(()=>{
  const errors=discovery.filter(v=>v.error).map(v=>v.p).sort((a,b)=>a[0]-b[0]);
  let centers=Array.from({length:k},(_,i)=>errors[Math.floor((i+.5)*errors.length/k)]);
  for(let step=0;step<12;step++){
   const groups=Array.from({length:k},()=>[] as Vec2[]);errors.forEach(p=>groups[nearest(p,centers)].push(p));
   centers=centers.map((c,i)=>groups[i].length?[r2(groups[i].reduce((s,p)=>s+p[0],0)/groups[i].length),r2(groups[i].reduce((s,p)=>s+p[1],0)/groups[i].length)] as Vec2:c);
  }
  const stats=centers.map((_,i)=>{const g=discovery.filter(v=>nearest(v.p,centers)===i);return {n:g.length,e:g.filter(v=>v.error).length};});
  const selected=stats.reduce((best,v,i)=>v.n&&v.e/v.n>stats[best].e/stats[best].n?i:best,0);
  const hold=test.filter(v=>nearest(v.p,centers)===selected);const correct=hold.filter(v=>!v.error).length;
  return {centers,selected,train:stats[selected],n:hold.length,accuracy:correct/hold.length,interval:wilson(correct,hold.length)};
 },[k]);
 return <Widget layout="bottom" hint={en?"Increase the number of groups. We select the highest discovery error and evaluate the fixed group on another 500 cases.":"Aumenta el número de grupos. Seleccionamos el mayor error en descubrimiento y evaluamos el grupo fijado en otros 500 casos."} onReset={()=>setK(3)} controls={<Slider label={en?"Number of clusters":"Número de clústeres"} min={1} max={8} step={1} value={k} onChange={setK}/>} readouts={<><Readout label={en?"Discovery error":"Error en descubrimiento"} value={num(result.train.e/result.train.n,3)}/><Readout label={en?"Confirmation size":"Tamaño de confirmación"} value={String(result.n)}/><Readout label={en?"Confirmed accuracy":"Exactitud confirmada"} value={num(result.accuracy,3)}/><Readout label={en?"95% Wilson interval":"Intervalo Wilson 95 %"} value={`${num(result.interval[0],3)} ${en?'to':'a'} ${num(result.interval[1],3)}`}/></>}>
 <Legend items={[{label:en?'Correct':'Acierto',color:'var(--viz-1)',kind:'dot'},{label:'Error',color:'var(--viz-8)',kind:'dot'},{label:en?'Selected group center':'Centro del grupo seleccionado',color:'var(--viz-5)',kind:'dot'}]}/>
 <div style={{maxWidth:480,margin:'0 auto'}}><Plot x={[-3,3.5]} y={[-3,3.5]} ariaLabel={en?"Simulated discovery embeddings":"Embeddings simulados de descubrimiento"}>{discovery.map((v,i)=><PointMark key={i} at={v.p} color={v.error?'var(--viz-8)':'var(--viz-1)'} r={3}/>)}<PointMark at={result.centers[result.selected]} color="var(--viz-5)" r={8}/></Plot></div>
 <p>{en?"Explicit simulation: a minority has a higher error probability. Centers are fitted only to errors; the group contains all cases assigned to its center. The interval describes the confirmation sample and does not protect a selection made using it.":"Simulación explícita: una minoría tiene mayor probabilidad de error. Los centros se ajustan solo a errores; el grupo comprende todos los casos asignados a su centro. El intervalo describe la muestra de confirmación, no protege una selección hecha con ella."}</p>
 </Widget>;
}
