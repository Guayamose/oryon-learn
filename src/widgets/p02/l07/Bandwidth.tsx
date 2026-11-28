import { useMemo, useState } from 'react';
import { Widget, Slider, Select, Readout } from '@/widgets/kit';
import data from './rd_results.json';
import type { Locale } from '@/lib/i18n';

type Kernel='triangular'|'uniform'|'epanechnikov';
function solve(a:number[][],b:number[]):number[]{
 const n=b.length,m=a.map((r,i)=>[...r,b[i]]);
 for(let j=0;j<n;j++){
  let pivot=j;for(let i=j+1;i<n;i++)if(Math.abs(m[i][j])>Math.abs(m[pivot][j]))pivot=i;
  [m[j],m[pivot]]=[m[pivot],m[j]];const d=m[j][j];if(Math.abs(d)<1e-12)throw Error('Ajuste singular');
  for(let k=j;k<=n;k++)m[j][k]/=d;
  for(let i=0;i<n;i++)if(i!==j){const v=m[i][j];for(let k=j;k<=n;k++)m[i][k]-=v*m[j][k];}
 }
 return m.map(r=>r[n]);
}
function fit(h:number,kernel:Kernel,degree:number,right:boolean){
 const rows=data.x.map((x,i)=>({x,y:data.y[i]})).filter(r=>(right?r.x>=0:r.x<0)&&Math.abs(r.x)<h);
 const powers=(x:number)=>Array.from({length:degree+1},(_,j)=>(x/h)**j);
 const weight=(x:number)=>{const u=Math.abs(x/h);return kernel==='triangular'?1-u:kernel==='uniform'?1:1-u*u;};
 const A=Array.from({length:degree+1},()=>Array(degree+1).fill(0)),b=Array(degree+1).fill(0);
 for(const r of rows){const p=powers(r.x),w=weight(r.x);for(let j=0;j<p.length;j++){b[j]+=w*p[j]*r.y;for(let k=0;k<p.length;k++)A[j][k]+=w*p[j]*p[k];}}
 const beta=solve(A,b),influence=solve(A,[1,...Array(degree).fill(0)]);
 let variance=0;for(const r of rows){const p=powers(r.x),w=weight(r.x),pred=p.reduce((s,x,j)=>s+x*beta[j],0),a=w*p.reduce((s,x,j)=>s+x*influence[j],0);variance+=(a*(r.y-pred))**2;}
 return {beta,variance,predict:(x:number)=>powers(x).reduce((s,p,j)=>s+p*beta[j],0)};
}
const px=(x:number)=>Math.round((56+(x+50)/100*530)*10)/10;
const py=(y:number)=>Math.round((330-y/100*300)*10)/10;

export default function Bandwidth({ locale = 'es' }: { locale?: Locale }){
 const english=locale==='en';
 const [h,setH]=useState(20),[kernel,setKernel]=useState<Kernel>('triangular'),[degree,setDegree]=useState('1');
 const fitResult=useMemo(()=>{try{const l=fit(h,kernel,Number(degree),false),r=fit(h,kernel,Number(degree),true);return {l,r,jump:r.beta[0]-l.beta[0],se:Math.sqrt(l.variance+r.variance)};}catch{return null;}},[h,kernel,degree]);
 const path=(side:'l'|'r')=>{if(!fitResult)return '';const start=side==='l'?-Math.min(h,50):0,end=side==='l'?0:Math.min(h,50);return Array.from({length:81},(_,i)=>{const x=start+(end-start)*i/80;return `${i?'L':'M'}${px(x)},${py(fitResult[side].predict(x))}`;}).join(' ');};
 return <Widget layout="bottom" hint={english?'Real points with |margin| ≤ 50; separate fits use the chosen bandwidth and degree. The interval is conventional HC0, not robust bias correction; curves outside the displayed area are clipped.':'Puntos reales con |margen| ≤ 50; ajustes por separado con la ventana y grado elegidos. El intervalo es HC0 convencional, no corrección robusta de sesgo; se recortan curvas fuera del área mostrada.'} onReset={()=>{setH(20);setKernel('triangular');setDegree('1');}} controls={<><Slider label={english?'Bandwidth (points)':'Ancho de banda (puntos)'} value={h} min={10} max={100} step={5} onChange={setH}/><Select label="Kernel" value={kernel} options={[{value:'triangular',label:'Triangular'},{value:'uniform',label:english?'Uniform':'Uniforme'},{value:'epanechnikov',label:'Epanechnikov'}]} onChange={setKernel}/><Select label={english?'Polynomial degree':'Grado del polinomio'} value={degree} options={[{value:'1',label:english?'Linear':'Lineal'},{value:'2',label:english?'Quadratic':'Cuadrático'},{value:'4',label:english?'Degree 4':'Grado 4'}]} onChange={setDegree}/></>} readouts={<><Readout label={english?'Estimated jump':'Salto estimado'} value={fitResult?fitResult.jump.toFixed(2):(english?'Unavailable':'No disponible')}/><Readout label={english?'Conventional 95% CI':'IC convencional 95 %'} value={fitResult?`${(fitResult.jump-1.96*fitResult.se).toFixed(2)} ${english?'to':'a'} ${(fitResult.jump+1.96*fitResult.se).toFixed(2)}`:(english?'Unavailable':'No disponible')}/></>}>
 <svg viewBox="0 0 640 390" role="img" aria-label={english?'Senate elections: Democratic margin versus later vote, with local fit on each side of the threshold':'Elecciones al Senado: margen democrático frente a voto posterior, con ajuste local a cada lado del umbral'} style={{width:'100%',height:'auto',maxHeight:390}}>
  <defs><clipPath id="rd-clip"><rect x="56" y="30" width="530" height="300"/></clipPath></defs>
  {[0,25,50,75,100].map(v=><g key={v}><line x1="56" x2="586" y1={py(v)} y2={py(v)} stroke="var(--border)"/><text x="48" y={py(v)+5} textAnchor="end" fill="var(--ink-muted)" fontSize="22">{v}</text></g>)}
  <g clipPath="url(#rd-clip)">{data.x.map((x,i)=>Math.abs(x)<=50?<circle key={i} cx={px(x)} cy={py(data.y[i])} r="2.5" fill="var(--viz-1)" opacity="0.5"/>:null)}<path d={path('l')} fill="none" stroke="var(--viz-2)" strokeWidth="3"/><path d={path('r')} fill="none" stroke="var(--viz-2)" strokeWidth="3"/></g>
  <line x1={px(0)} x2={px(0)} y1="30" y2="330" stroke="var(--ink-muted)" strokeDasharray="5 5"/>
  {[-50,-25,0,25,50].map(x=><text key={x} x={px(x)} y="353" textAnchor="middle" fill="var(--ink-muted)" fontSize="22">{x}</text>)}
  <text x="320" y="382" textAnchor="middle" fill="var(--ink-muted)" fontSize="22">{english?'Democratic margin (points)':'Margen democrático (puntos)'}</text>
 </svg><p>{english?'Lines show predictions; the dashed line marks the threshold. The vertical axis is later vote percentage. Increasing degree or bandwidth does not turn the fit into a reliable effect.':'Las líneas muestran las predicciones; la recta discontinua marca el umbral. El eje vertical es porcentaje de voto posterior. Aumentar el grado o la ventana no convierte el ajuste en un efecto fiable.'}</p>
 </Widget>;
}
