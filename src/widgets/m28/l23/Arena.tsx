import {useMemo,useState} from 'react';
import {Widget,Segmented,Readout,num,r2} from '@/widgets/kit';
import {random} from './random';
type Method='twap'|'vwap'|'ac'|'participa'|'agresiva'|'pasiva';
const perfil=Array.from({length:20},(_,i)=>40+30*Math.abs((i-9.5)/9.5));
function cases(){const r=random(282303);return Array.from({length:200},()=>Array.from({length:20},(_,i)=>({shock:.03*r.n(),volume:perfil[i]*(.7+.6*r.u()),sell:perfil[i]*.2*r.u()})))}
function run(rows:ReturnType<typeof cases>,method:Method){
 const sum=perfil.reduce((a,b)=>a+b,0),k=2.6,inventory=Array.from({length:21},(_,i)=>Math.sinh(k*(1-i/20))/Math.sinh(k));
 return rows.map(row=>{let mid=100,left=100,cost=0;for(let i=0;i<20;i++){
  let target=method==='twap'?5:method==='vwap'?100*perfil[i]/sum:method==='ac'?100*(inventory[i]-inventory[i+1]):method==='participa'?row[i].volume*.2:method==='agresiva'?(i<4?25:0):5;
  target=Math.min(left,target);let fill=target;
  if(method==='pasiva')fill=Math.min(target,Math.max(0,Math.floor(row[i].sell)-3));
  const price=method==='pasiva'?mid-.05:mid+.05+.001*fill;cost+=fill*(price-100);left-=fill;
  if(method!=='pasiva')mid+=.0008*fill;mid+=row[i].shock;
 }cost+=left*(mid-100);return {cost,fill:1-left/100}});
}
export default function Arena(){
 const [method,setMethod]=useState<Method>('twap');const rows=useMemo(cases,[]),result=useMemo(()=>run(rows,method),[rows,method]);
 const values=result.map(x=>x.cost).sort((a,b)=>a-b),mean=values.reduce((a,b)=>a+b)/values.length,es=values.slice(-10).reduce((a,b)=>a+b)/10,fill=result.reduce((s,v)=>s+v.fill,0)/result.length;
 const lo=Math.min(...values),hi=Math.max(...values),span=Math.max(hi-lo,.01),bins=Array(12).fill(0);for(const v of values)bins[Math.min(11,Math.floor((v-lo)/span*12))]++;
 const max=Math.max(...bins,1);
 return <Widget layout="bottom" hint="Compara reglas con las mismas 200 trayectorias y observa también la fracción ejecutada." onReset={()=>setMethod('twap')} controls={<Segmented label="Estrategia" value={method} onChange={setMethod} options={[{value:'twap',label:'TWAP'},{value:'vwap',label:'VWAP'},{value:'ac',label:'AC'},{value:'participa',label:'Participación'},{value:'agresiva',label:'Agresiva'},{value:'pasiva',label:'Pasiva'}]}/>} readouts={<><Readout label="IS medio" value={num(mean,2)}/><Readout label="ES 95 % de IS" value={num(es,2)}/><Readout label="Fracción ejecutada" value={`${num(fill*100,1)} %`}/></>}>
 <p>Compra objetivo de 100 unidades en 20 intervalos, 200 escenarios sintéticos emparejados. AC usa κT = 2.6. El precio medio tiene shocks independientes; las órdenes agresivas pagan medio spread e impacto lineal y desplazan el medio. La pasiva se sitúa detrás de tres unidades y se cancela al final de cada intervalo.</p>
 <div role="img" aria-label={`Distribución de implementation shortfall, desde ${num(lo,2)} hasta ${num(hi,2)}`} style={{display:'flex',alignItems:'end',gap:3,height:140,maxWidth:550,borderBottom:'1px solid var(--line-strong)'}}>{bins.map((n,i)=><div key={i} title={`${n} escenarios`} style={{height:`${r2(100*n/max)}%`,width:`${100/bins.length}%`,background:'var(--viz-1)',minHeight:n?2:0}} />)}</div>
 <p>IS de {num(lo,2)} a {num(hi,2)} unidades monetarias; ES es la media del 5 % de costes más altos. La cantidad no ejecutada se valora al medio final como coste de oportunidad frente al precio de decisión. El VWAP usa un perfil previsto en U, no el volumen futuro observado.</p>
 <p>La cola, el impacto y el flujo son reglas deliberadamente simples. No hay comisiones ni latencia; una estrategia con menos ejecuciones debe juzgarse también por su remanente.</p>
 </Widget>;
}
