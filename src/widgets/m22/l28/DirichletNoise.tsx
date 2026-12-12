import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,LineChart,Button,num} from '@/widgets/kit';
const prior=[.3,.2,.15,.1,.1,.1,.05];
function generator(seed:number){let x=seed>>>0;return ()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return ((x>>>0)+1)/4294967297}}
function gamma(a:number,r:()=>number):number{
 if(a<1)return gamma(a+1,r)*Math.pow(r(),1/a);
 const d=a-1/3,c=1/Math.sqrt(9*d);
 while(true){let z:number,v:number;do{z=Math.sqrt(-2*Math.log(r()))*Math.cos(2*Math.PI*r());v=1+c*z}while(v<=0);v=v*v*v;const u=r();if(u<1-.0331*z**4||Math.log(u)<.5*z*z+d*(1-v+Math.log(v)))return d*v}
}
function sample(alpha:number,eps:number,seed:number){const rng=generator(seed),x=prior.map(()=>gamma(alpha,rng)),sum=x.reduce((a,b)=>a+b,0);return prior.map((p,i)=>(1-eps)*p+eps*x[i]/sum)}
const entropy=(p:number[])=>-p.reduce((s,x)=>s+(x?x*Math.log(x):0),0);
export default function DirichletNoise({locale='es'}:{locale?:'es'|'en'}){const en=locale==='en';const [alpha,setAlpha]=useState(.3),[eps,setEps]=useState(.25),[seed,setSeed]=useState(12345);
 const data=useMemo(()=>{const current=sample(alpha,eps,seed),many=Array.from({length:500},(_,i)=>sample(alpha,eps,seed+10007*(i+1))),ent=many.reduce((s,p)=>s+entropy(p),0)/many.length;return {current,ent}},[alpha,eps,seed]);
 return <Widget locale={locale} hint={en?"Noise only at the self-play root. On average, the mixture moves the prior toward uniform.":"Ruido solo en la raíz de autojuego. En promedio, la mezcla aproxima el prior a una distribución uniforme."}
 onReset={()=>{setAlpha(.3);setEps(.25);setSeed(12345)}} controls={<><Slider label={en?"Concentration α":"Concentración α"} value={alpha} min={.05} max={2} step={.05} onChange={setAlpha}/><Slider label={en?"Mix ε":"Mezcla ε"} value={eps} min={0} max={1} step={.05} onChange={setEps}/><Button onClick={()=>setSeed(seed+1)}>{en?'Another sample':'Otra muestra'}</Button></>}
 readouts={<><Readout label={en?"Prior entropy":"Entropía del prior"} value={num(entropy(prior),3)}/><Readout label={en?"Mean entropy of 500 mixtures":"Entropía media de 500 mezclas"} value={num(data.ent,3)}/></>}>
 <LineChart series={[{name:'Prior',points:prior.map((v,i)=>[i+1,v] as [number,number]),color:'var(--ink-2)'},{name:en?'Perturbed prior':'Prior perturbado',points:data.current.map((v,i)=>[i+1,v] as [number,number]),color:'var(--viz-1)'}]} x={{label:en?'column':'columna',domain:[1,7]}} y={{label:en?'probability':'probabilidad',domain:[0,1]}} height={280}/></Widget>;
}
