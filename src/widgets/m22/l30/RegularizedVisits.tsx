import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,LineChart,num} from '@/widgets/kit';
const p=[.35,.25,.12,.1,.08,.05,.03,.02],q=[.1,.25,.8,.6,.7,.5,.3,0],C=1.5;
function visits(N:number){const n=Array(8).fill(0);for(let t=0;t<N;t++){let best=-Infinity,chosen=0;for(let i=0;i<8;i++){const score=q[i]+C*p[i]*Math.sqrt(1+t)/(1+n[i]);if(score>best){best=score;chosen=i}}n[chosen]++}return n;}
function optimal(lambda:number){let lo=Math.max(...q)+1e-12,hi=lo+100;for(let i=0;i<100;i++){const mid=(lo+hi)/2,sum=p.reduce((s,v,j)=>s+lambda*v/(mid-q[j]),0);if(sum>1)lo=mid;else hi=mid;}const x=p.map((v,j)=>lambda*v/(hi-q[j])),z=x.reduce((a,b)=>a+b,0);return x.map(v=>v/z)}
export default function RegularizedVisits({locale='es'}:{locale?:'es'|'en'}){const en=locale==='en';const [N,setN]=useState(50);const result=useMemo(()=>{const n=visits(N),lambda=C*Math.sqrt(1+N)/(8+N),emp=n.map(x=>(1+x)/(8+N)),exact=optimal(lambda);return {n,lambda,emp,exact,dist:emp.reduce((s,v,i)=>s+Math.abs(v-exact[i]),0)}},[N]);
 return <Widget locale={locale} hint={en?"Q and the prior are fixed in this example; one virtual visit per action is added for the analytic distribution.":"Q y prior son fijos en este ejemplo; se añade una visita ficticia por acción para la distribución analítica."}
 onReset={()=>setN(50)} controls={<Slider label={en?"Simulations":"Simulaciones"} value={N} min={2} max={1000} step={2} onChange={setN}/>}
 readouts={<><Readout label={en?"λ of this root":"λ de esta raíz"} value={num(result.lambda,3)}/><Readout label={en?"L1 distance":"Distancia L1"} value={num(result.dist,3)}/></>}>
 <LineChart series={[{name:en?"Smoothed visits":"Visitas suavizadas",points:result.emp.map((v,i)=>[i+1,v] as [number,number]),color:'var(--viz-1)'},{name:en?"KL-regularized optimum":"Óptimo con KL",points:result.exact.map((v,i)=>[i+1,v] as [number,number]),color:'var(--viz-2)',dashed:true}]} x={{label:en?"action":"acción",domain:[1,8]}} y={{label:en?"probability":"probabilidad",domain:[0,1]}} height={290}/>
 <p style={{padding:'0 16px 12px',fontSize:13,color:'var(--ink-2)'}}>{en?'Actual visits per action':'Visitas reales por acción'}: {result.n.join(' / ')}</p></Widget>;
}
