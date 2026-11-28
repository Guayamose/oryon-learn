import { useMemo, useState } from 'react';
import { Widget, Slider, BarChart, Readout, num, rng } from '@/widgets/kit';

const count=(m:number)=>{let n=0;while(m){n+=m&1;m>>=1}return n};
const choose=(n:number,k:number)=>{let z=1;for(let i=1;i<=k;i++)z=z*(n-i+1)/i;return z};
const main=(j:number)=>[1,.5,-.5,.25,.2,-.2,.1][j];
const game=(mask:number,m:number)=>Array.from({length:m},(_,j)=>mask&(1<<j)?main(j):0).reduce((a,b)=>a+b,0)+((mask&3)===3?3:0)+((mask&14)===14?.75:0);
const kernel=(m:number,s:number)=>(m-1)/(choose(m,s)*s*(m-s));
function solve(a:number[][],b:number[]): number[] | null {
  const n=b.length, x=a.map((r,i)=>[...r,b[i]]);
  for(let k=0;k<n;k++){
    let p=k;for(let i=k+1;i<n;i++)if(Math.abs(x[i][k])>Math.abs(x[p][k]))p=i;
    if(Math.abs(x[p][k])<1e-10)return null;
    [x[k],x[p]]=[x[p],x[k]];const d=x[k][k];for(let j=k;j<=n;j++)x[k][j]/=d;
    for(let i=0;i<n;i++)if(i!==k){const t=x[i][k];for(let j=k;j<=n;j++)x[i][j]-=t*x[k][j];}
  }return x.map(r=>r[n]);
}
function estimate(m:number,masks:number[]) {
  const n=m-1, total=game((1<<m)-1,m), A=Array.from({length:n},()=>Array(n).fill(0)), b=Array(n).fill(0);
  for(const mask of masks){const s=count(mask),w=kernel(m,s),zlast=(mask>>(m-1))&1;
    const z=Array.from({length:n},(_,j)=>((mask>>j)&1)-zlast),y=game(mask,m)-zlast*total;
    for(let i=0;i<n;i++){b[i]+=w*z[i]*y;for(let j=0;j<n;j++)A[i][j]+=w*z[i]*z[j]}
  }
  const p=solve(A,b);return p?[...p,total-p.reduce((a,x)=>a+x,0)]:null;
}
/** Pesos y estimación restringida sobre un juego conocido, con coaliciones anidadas. */
export default function KernelWeights({locale='es'}:{locale?:'es'|'en'}){
  const en=locale==='en';
  const [m,setM]=useState(4), [n,setN]=useState(8);
  const masks=useMemo(()=>{const a=Array.from({length:(1<<m)-2},(_,i)=>i+1),r=rng(81);for(let i=a.length-1;i>0;i--){const j=Math.floor(r.uniform()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a},[m]);
  const exact=estimate(m,Array.from({length:(1<<m)-2},(_,i)=>i+1));
  const approx=estimate(m,masks.slice(0,n));
  const error=approx&&exact?Math.max(...approx.map((x,i)=>Math.abs(x-exact[i]))):null;
  return <Widget layout="bottom" hint={en?"Each bar is the weight of a coalition of that size. Increase the budget and compare maximum error on a nested sample; it need not decrease monotonically.":"Cada barra es el peso de una coalición de ese tamaño. Aumenta el presupuesto y compara el máximo error de una muestra anidada; no tiene por qué bajar monótonamente."}
    onReset={()=>{setM(4);setN(8)}} controls={<><Slider label={en?"Number of variables":"Número de variables"} value={m} min={4} max={7} step={1} onChange={v=>{setM(v);setN(Math.min(n,(1<<v)-2))}}/><Slider label={en?"Sampled coalitions":"Coaliciones muestreadas"} value={n} min={1} max={(1<<m)-2} step={1} onChange={setN}/></>}
    readouts={<><Readout label={en?"Maximum error":"Error máximo"} value={error===null?(en?'Rank-deficient system':'Sistema sin rango'):num(error,3)}/><Readout label={en?"Total available":"Total disponible"} value={String((1<<m)-2)}/></>}>
    <BarChart data={Array.from({length:m-1},(_,i)=>({label:String(i+1),value:kernel(m,i+1)}))}/>
  </Widget>;
}
