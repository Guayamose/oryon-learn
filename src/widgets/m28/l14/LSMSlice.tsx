import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, PointMark, Segmented, Readout, Legend, num, type Vec2 } from '@/widgets/kit';
import { rng } from '../l12/math';
type Basis='poly'|'laguerre';
function features(S:number,k:number,basis:Basis){const x=S/100;if(basis==='poly')return Array.from({length:k},(_,j)=>x**j);const v=[1,1-x,1-2*x+x*x/2,1-3*x+1.5*x*x-x*x*x/6];return v.slice(0,k);}
function fit(xs:number[],ys:number[],k:number,basis:Basis){
 const a=Array.from({length:k},()=>Array(k+1).fill(0));for(let i=0;i<xs.length;i++){const f=features(xs[i],k,basis);for(let j=0;j<k;j++){a[j][k]+=f[j]*ys[i];for(let l=0;l<k;l++)a[j][l]+=f[j]*f[l];}}
 for(let j=0;j<k;j++){let pivot=j;for(let i=j+1;i<k;i++)if(Math.abs(a[i][j])>Math.abs(a[pivot][j]))pivot=i;[a[j],a[pivot]]=[a[pivot],a[j]];if(Math.abs(a[j][j])<1e-12)return Array(k).fill(0);for(let i=j+1;i<k;i++){const q=a[i][j]/a[j][j];for(let l=j;l<=k;l++)a[i][l]-=q*a[j][l];}}
 const b=Array(k).fill(0);for(let i=k-1;i>=0;i--){let v=a[i][k];for(let j=i+1;j<k;j++)v-=a[i][j]*b[j];b[i]=v/a[i][i];}return b;
}
function paths(count:number,steps:number,seed:number){const g=rng(seed),dt=1/steps;return Array.from({length:count},()=>{const p=[100];for(let i=0;i<steps;i++)p.push(p[i]*Math.exp((.05-.5*.2**2)*dt+.2*Math.sqrt(dt)*g.normal()));return p;});}
export default function LSMSlice({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [basis,setBasis]=useState<Basis>('poly'),[size,setSize]=useState<'2'|'3'|'4'>('3');
 const result=useMemo(()=>{
  const n=24,N=6000,k=Number(size),train=paths(N,n,281401),test=paths(4000,n,281402),disc=Math.exp(-.05/n),policy:number[][]=Array.from({length:n},()=>[]);let cash=train.map(p=>Math.max(100-p[n],0));let scatter:Vec2[]=[],curve:Vec2[]=[];
  for(let i=n-1;i>=1;i--){cash=cash.map(x=>x*disc);const indices=train.map((p,j)=>p[i]<100?j:-1).filter(j=>j>=0),xs=indices.map(j=>train[j][i]),ys=indices.map(j=>cash[j]),b=fit(xs,ys,k,basis);policy[i]=b;
   const predict=(s:number)=>features(s,k,basis).reduce((a,x,j)=>a+x*b[j],0);
   if(i===12){scatter=indices.filter((_,j)=>j%Math.max(1,Math.floor(indices.length/250))===0).map(j=>[train[j][i],cash[j]] as Vec2);curve=Array.from({length:100},(_,j)=>{const s=55+j*.45;return [s,predict(s)] as Vec2;});}
   for(const j of indices)if(100-train[j][i]>predict(train[j][i]))cash[j]=100-train[j][i];
  }
  const inSample=cash.reduce((a,b)=>a+b,0)*disc/N;
  const payouts=test.map(p=>{for(let i=1;i<n;i++){const exercise=Math.max(100-p[i],0),estimate=features(p[i],k,basis).reduce((a,x,j)=>a+x*policy[i][j],0);if(exercise>0&&exercise>estimate)return Math.exp(-.05*i/n)*exercise;}return Math.exp(-.05)*Math.max(100-p[n],0);});
  const out=payouts.reduce((a,b)=>a+b,0)/payouts.length,se=Math.sqrt(payouts.reduce((a,b)=>a+(b-out)**2,0)/(payouts.length-1)/payouts.length);
  return {scatter,curve,inSample,out,se};
 },[basis,size]);
 return <Widget locale={locale} layout="bottom" hint={en ? "The regression uses in-the-money nodes and a fresh sample evaluates the fitted policy. Powers and Laguerre functions span the same polynomial space for the same number of terms. Small differences are numerical." : "La regresión usa nodos en dinero; una muestra nueva evalúa la política entrenada. Potencias y Laguerre abarcan el mismo espacio polinómico para igual número de funciones; diferencias pequeñas son numéricas."} onReset={()=>{setBasis('poly');setSize('3');}}
  controls={<><Segmented label={en ? "Basis" : "Base"} value={basis} onChange={setBasis} options={[{value:'poly',label:(en ? "Powers" : "Potencias")},{value:'laguerre',label:'Laguerre'}]}/><Segmented label={en ? "Basis functions" : "Funciones"} value={size} onChange={setSize} options={[{value:'2',label:'2'},{value:'3',label:'3'},{value:'4',label:'4'}]}/></>}
  readouts={<><Readout label={en ? "In-sample value" : "Valor en entrenamiento"} value={num(result.inSample,3)}/><Readout label={en ? "Out-of-sample policy value ± SE" : "Política fuera de muestra ± EE"} value={`${num(result.out,3)} ± ${num(result.se,3)}`}/></>}>
  <Legend items={[{label:(en ? "Realized continuation value" : "Continuación realizada"),color:'var(--viz-1)',kind:'dot'},{label:(en ? "Regression" : "Regresión"),color:'var(--viz-2)',kind:'line'},{label:(en ? "Exercise" : "Ejercicio"),color:'var(--viz-5)',kind:'line'}]}/>
  <Plot x={[50,105]} y={[-5,90]} margin={{left:44,right:12,bottom:25,top:12}} equal={false} height={280} xLabel="S" yLabel={en ? "Value" : "Valor"} ariaLabel={en ? "Longstaff–Schwartz regression at one date" : "Regresión Longstaff Schwartz en una fecha"}>{result.scatter.map((p,i)=><PointMark key={i} at={p} color="var(--viz-1)" r={2}/>)}<Curve points={result.curve} color="var(--viz-2)" width={2}/><Curve points={[[50,50],[100,0]]} color="var(--viz-5)" dashed/></Plot>
 </Widget>;
}
