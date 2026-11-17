import {useMemo,useState} from 'react';
import {Widget,Slider,LineChart,Readout,num} from '@/widgets/kit';
import source from './esn-data.json';

function solve(matrix:number[][],rhs:number[]){
 const n=rhs.length,A=matrix.map((row,i)=>[...row,rhs[i]]);
 for(let k=0;k<n;k++){let p=k;for(let i=k+1;i<n;i++)if(Math.abs(A[i][k])>Math.abs(A[p][k]))p=i;[A[k],A[p]]=[A[p],A[k]];if(Math.abs(A[k][k])<1e-14)throw Error('Sistema singular');const d=A[k][k];for(let j=k;j<=n;j++)A[k][j]/=d;for(let i=k+1;i<n;i++){const f=A[i][k];for(let j=k;j<=n;j++)A[i][j]-=f*A[k][j]}}
 const x=Array(n).fill(0);for(let i=n-1;i>=0;i--){x[i]=A[i][n];for(let j=i+1;j<n;j++)x[i]-=A[i][j]*x[j]}return x;
}
export function run(rho:number,scale:number,leak:number){
 const N=source.Win.length,data=source.data,mean=data.slice(0,1000).reduce((a,b)=>a+b,0)/1000,std=Math.sqrt(data.slice(0,1000).reduce((a,b)=>a+(b-mean)**2,0)/1000),s=data.map(x=>(x-mean)/std);
 const step=(h:number[],u:number)=>h.map((v,i)=>(1-leak)*v+leak*Math.tanh(rho*source.W[i].reduce((a,w,j)=>a+w*h[j],0)+scale*source.Win[i]*u));
 let h=Array(N).fill(0),other=[...source.initial];const A=Array.from({length:N+2},()=>Array(N+2).fill(0)),b=Array(N+2).fill(0);let echo=0;
 for(let t=0;t<1000;t++){h=step(h,s[t]);other=step(other,s[t]);echo=Math.hypot(...h.map((v,i)=>v-other[i]));if(t>=100){const f=[1,s[t],...h];for(let i=0;i<f.length;i++){b[i]+=f[i]*s[t+1];for(let j=0;j<f.length;j++)A[i][j]+=f[i]*f[j]}}}
 for(let i=0;i<N+2;i++)A[i][i]+=1e-4;const w=solve(A,b);h=Array(N).fill(0);for(let t=1000;t<1100;t++)h=step(h,s[t]);let u=s[1100];const pred:number[]=[];let diverged=false;
 for(let t=0;t<200;t++){h=step(h,u);u=[1,u,...h].reduce((v,x,i)=>v+x*w[i],0);if(!Number.isFinite(u)||Math.abs(u)>1e5){diverged=true;break}pred.push(u*std+mean)}
 const truth=data.slice(1101,1101+pred.length),rmse=pred.length?Math.sqrt(pred.reduce((a,p,i)=>a+(p-truth[i])**2,0)/pred.length):NaN;
 return {pred,truth,rmse,echo,diverged};
}
export default function EchoReservoir(){
 const [rho,setRho]=useState(.5),[scale,setScale]=useState(.5),[leak,setLeak]=useState(.5);
 const result=useMemo(()=>run(rho,scale,leak),[rho,scale,leak]);
 return <Widget layout="bottom" hint="Mackey-Glass discreto, reservorio de 40 unidades fijado y lectura ridge ajustada de nuevo al cambiar controles; 200 pasos libres de validación." onReset={()=>{setRho(.5);setScale(.5);setLeak(.5)}}
  controls={<><Slider label="Radio espectral" min={.1} max={1.5} step={.1} value={rho} onChange={setRho}/><Slider label="Escala de entrada" min={.1} max={1} step={.1} value={scale} onChange={setScale}/><Slider label="Fuga" min={.1} max={1} step={.1} value={leak} onChange={setLeak}/></>}
  readouts={<><Readout label="RMSE libre" value={result.diverged?'Divergió':num(result.rmse,4)}/><Readout label="Distancia final de estados" value={num(result.echo,6)}/></>}>
  <div style={{padding:'1rem'}}><LineChart height={220} x={{label:'paso de predicción libre'}} y={{label:'valor'}} series={[{name:'verdad',color:'var(--viz-1)',points:result.truth.map((x,i)=>[i+1,x] as [number,number])},{name:'predicción',color:'var(--viz-2)',points:result.pred.map((x,i)=>[i+1,x] as [number,number])}]}/><p>{result.diverged?'La salida excedió 100 000 unidades normalizadas; la simulación se detuvo y no se informa un RMSE de 200 pasos.':'La predicción usa su propia salida después del calentamiento; no recibe valores futuros reales.'} La distancia compara dos estados iniciales bajo las mismas 1 000 entradas. Una convergencia observada no demuestra la propiedad de eco para todas las entradas.</p></div>
 </Widget>;
}
