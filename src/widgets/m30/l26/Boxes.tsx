import {useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
const W=[[1,.7],[-.8,1.1],[1.2,-.9],[-.7,-.5]], b=[-.15,.12,-.2,.3],v=[.9,-.6,.55,-.4],x=[.45,.35];
function calc(e:number,n:number){
 const lo=W.map((w,i)=>w[0]*x[0]+w[1]*x[1]+b[i]-e*(Math.abs(w[0])+Math.abs(w[1]))),hi=W.map((w,i)=>w[0]*x[0]+w[1]*x[1]+b[i]+e*(Math.abs(w[0])+Math.abs(w[1])));
 let ibp=.35,c=.35,coef=[0,0];
 for(let i=0;i<n;i++){ibp+=v[i]*(v[i]>=0?Math.max(0,lo[i]):Math.max(0,hi[i])); let a=0,d=0;if(lo[i]>=0)a=1;else if(hi[i]>0){if(v[i]>=0)a=hi[i]>=-lo[i]?1:0;else {a=hi[i]/(hi[i]-lo[i]);d=-lo[i]*a;}}coef[0]+=v[i]*a*W[i][0];coef[1]+=v[i]*a*W[i][1];c+=v[i]*(a*b[i]+d);}
 return {lo,hi,ibp,crown:c+coef[0]*x[0]+coef[1]*x[1]-e*(Math.abs(coef[0])+Math.abs(coef[1]))};
}
export default function Boxes(){
 const [tick,setTick]=useState(15),[width,setWidth]=useState(4),e=tick/100,q=calc(e,width),scale=160/2.1,sx=(z:number)=>r2(48+z*scale),sy=(z:number)=>r2(185-z*scale);
 const points=Array.from({length:17*17},(_,k)=>{const a=x[0]-e+2*e*(k%17)/16,bb=x[1]-e+2*e*Math.floor(k/17)/16;return [Math.max(0,W[0][0]*a+W[0][1]*bb+b[0]),Math.max(0,W[1][0]*a+W[1][1]*bb+b[1])];});
 const l0=Math.max(0,q.lo[0]),u0=Math.max(0,q.hi[0]),l1=Math.max(0,q.lo[1]),u1=Math.max(0,q.hi[1]);
 return <Widget hint="Compara la caja propagada con puntos de la imagen real y las cotas inferiores del margen." onReset={()=>{setTick(15);setWidth(4);}} controls={<><Slider label="ε × 100" min={0} max={50} step={1} value={tick} onChange={setTick}/><label>Neuronas ocultas <select value={width} onChange={ev=>setWidth(Number(ev.target.value))}><option value={2}>2</option><option value={4}>4</option></select></label></>} readouts={<><Readout label="ε en L∞" value={num(e,2)}/><Readout label="Cota IBP del margen" value={num(q.ibp,3)}/><Readout label="Cota lineal del margen" value={num(q.crown,3)} emphasis/></>}>
 <div style={{padding:'1rem'}}><p>La caja naranja contiene la salida de las dos primeras ReLU. Los puntos azules son la imagen de una cuadrícula de entrada: no son toda la región alcanzable.</p><svg viewBox="0 0 260 220" role="img" aria-label="Caja IBP y muestras de la región alcanzable en dos neuronas" style={{width:'100%',maxWidth:430}}><line x1="48" y1="185" x2="220" y2="185" stroke="var(--ink-2)"/><line x1="48" y1="185" x2="48" y2="15" stroke="var(--ink-2)"/><rect x={sx(l0)} y={sy(u1)} width={r2((u0-l0)*scale)} height={r2((u1-l1)*scale)} fill="var(--viz-2)" fillOpacity=".12" stroke="var(--viz-2)" strokeWidth="2"/>{points.map((p,i)=><circle key={i} cx={sx(p[0])} cy={sy(p[1])} r="1.6" fill="var(--viz-1)"/>)}<text x="195" y="207" fill="var(--ink-2)" fontSize="11">ReLU 1</text><text x="7" y="16" fill="var(--ink-2)" fontSize="11">ReLU 2</text></svg><p style={{color:'var(--ink-2)'}}>Red fija de dos entradas; al cambiar anchura se añaden otras dos neuronas al margen. La cota lineal usa retrosustitución con pendientes elegidas por neurona: puede ser más o menos ajustada que IBP. Un margen inferior positivo certifica esta clase en la caja.</p></div></Widget>
}
