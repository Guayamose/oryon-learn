import type { Locale } from '@/lib/i18n';
import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,num,r2,useWidth} from '@/widgets/kit';
import {normal,solve} from './math';
export default function IPCA({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [matrixRef,matrixWidth]=useWidth<HTMLDivElement>(500,260);
 const cellWidth=(matrixWidth-16)/4;
 const [K,setK]=useState(2);const {truth,aligned,mse}=useMemo(()=>{const z=normal(2903),T=30,N=25,D=4,G=[[.8,0],[.6,0],[0,.8],[0,.6]],X=Array.from({length:T},()=>Array.from({length:N},()=>Array.from({length:D},z))),F=Array.from({length:T},()=>[z(),z()]),R=X.map((rows,t)=>rows.map(row=>row.reduce((s,v,l)=>s+v*(G[l][0]*F[t][0]+G[l][1]*F[t][1]),0)+.3*z()));let g=Array.from({length:D},(_,l)=>Array.from({length:K},(_,k)=>Math.sin((l+1)*(k+1))));let f:number[][]=[];
 for(let iter=0;iter<25;iter++){f=X.map((rows,t)=>{const A=Array.from({length:K},()=>Array(K).fill(0)),b=Array(K).fill(0);rows.forEach((row,i)=>{const q=Array.from({length:K},(_,k)=>row.reduce((s,v,l)=>s+v*g[l][k],0));for(let k=0;k<K;k++){b[k]+=q[k]*R[t][i];for(let j=0;j<K;j++)A[k][j]+=q[k]*q[j]}});for(let k=0;k<K;k++)A[k][k]+=1e-7;return solve(A,b)});const L=D*K,A=Array.from({length:L},()=>Array(L).fill(0)),b=Array(L).fill(0);X.forEach((rows,t)=>rows.forEach((row,i)=>{const q=row.flatMap(v=>f[t].map(v2=>v*v2));for(let a=0;a<L;a++){b[a]+=q[a]*R[t][i];for(let c=0;c<L;c++)A[a][c]+=q[a]*q[c]}}));for(let a=0;a<L;a++)A[a][a]+=1e-7;const v=solve(A,b);g=Array.from({length:D},(_,l)=>v.slice(l*K,(l+1)*K))}
 const ata=Array.from({length:K},(_,i)=>Array.from({length:K},(_,j)=>g.reduce((s,row)=>s+row[i]*row[j],0)+(i===j?1e-9:0)));const H=Array.from({length:2},(_,j)=>solve(ata,Array.from({length:K},(_,k)=>g.reduce((s,row,l)=>s+row[k]*G[l][j],0))));const aligned=g.map(row=>H.map(h=>row.reduce((s,v,k)=>s+v*h[k],0)));let err=0;X.forEach((rows,t)=>rows.forEach((row,i)=>{const pred=row.reduce((s,v,l)=>s+v*g[l].reduce((a,q,k)=>a+q*f[t][k],0),0);err+=(R[t][i]-pred)**2}));return {truth:G,aligned,mse:err/(T*N)}},[K]);
 return <Widget locale={locale} layout="bottom" hint={en ? "Change the number of factors. The alignment uses synthetic ground truth only for diagnosis." : "Cambia el número de factores; la alineación usa la verdad sintética solo para diagnóstico."} onReset={()=>setK(2)} controls={<Slider label={en ? "Fitted factors" : "Factores ajustados"} min={1} max={2} step={1} value={K} onChange={setK}/>} readouts={<><Readout label={en ? "In-sample MSE" : "MSE dentro de muestra"} value={num(mse,3)}/></>}>
 <p>{en ? "The generator uses four characteristics and two latent factors, over 30 months and 25 assets. Factor and loading regressions alternate. The estimated loadings are aligned with the true loadings to visualize the subspace. Recovering the two-dimensional subspace requires two factors." : "Generador con cuatro características y dos factores latentes, 30 meses y 25 activos. Se alternan regresiones de factores y cargas; las cargas estimadas se alinean con las verdaderas para visualizar el subespacio. Con un factor no se puede recuperar el subespacio de dimensión dos."}</p>
 <div ref={matrixRef} style={{width:'100%',maxWidth:500,minWidth:0}}>
 <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:8,textAlign:'center',fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>
 <span>{en ? 'True Γ' : 'Γ verdadera'}</span><span>{en ? 'Aligned estimated Γ' : 'Γ estimada alineada'}</span>
 </div>
 <svg width={matrixWidth} height={208} viewBox={`0 0 ${matrixWidth} 208`} style={{display:'block',width:'100%',height:'auto'}} role="img" aria-label={en ? "True and aligned estimated loadings" : "Cargas verdaderas y estimadas alineadas"}>
 {truth.map((row,l)=>[...row,...aligned[l]].map((v,j)=><g key={l+'-'+j}><rect x={r2(8+j*cellWidth)} y={8+l*48} width={r2(cellWidth-4)} height="42" fill={v>=0?'var(--viz-1)':'var(--viz-2)'} opacity={r2(.12+.85*Math.min(1,Math.abs(v)))}/><text x={r2(8+(j+.5)*cellWidth-2)} y={35+l*48} textAnchor="middle" fill="var(--ink)" fontSize="16">{num(v,2)}</text></g>))}
 </svg>
 </div>
 <p>{en ? "MSE describes the in-sample fit. Without ground truth, the loadings and factors are identifiable only up to invertible transformations." : "El MSE es de ajuste y no una medida de predicción futura ni de alfa económico. Sin conocer la verdad solo son identificables las cargas y factores hasta transformaciones invertibles."}</p></Widget>
}
