import {useEffect,useMemo,useState} from 'react';
import {Segmented,Slider,Widget,num} from '@/widgets/kit';

const phi=Array.from({length:7},(_,s)=>Array.from({length:8},(_,i)=>s<6?(i===s?2:i===7?1:0)/Math.sqrt(5):(i===6?1:i===7?2:0)/Math.sqrt(5)));
const dot=(a:number[],b:number[])=>a.reduce((v,x,i)=>v+x*b[i],0);
type Mode='off'|'on'|'tdc'|'fqi';
function solve(a:number[][],b:number[]):number[]{const m=a.map((r,i)=>[...r,b[i]]);for(let i=0;i<b.length;i++){let p=i;for(let j=i+1;j<b.length;j++)if(Math.abs(m[j][i])>Math.abs(m[p][i]))p=j;[m[i],m[p]]=[m[p],m[i]];const d=m[i][i];for(let j=i;j<=b.length;j++)m[i][j]/=d;for(let k=0;k<b.length;k++)if(k!==i){const c=m[k][i];for(let j=i;j<=b.length;j++)m[k][j]-=c*m[i][j];}}return m.map(r=>r[b.length]);}
function experiment(mode:Mode,steps:number){
 let w=[1,1,1,1,1,1,10,1],h=Array(8).fill(0) as number[],other=[...w];const points:{t:number;norm:number;value:number}[]=[];
 const record=(t:number)=>{const values=phi.map(x=>dot(x,w));points.push({t,norm:Math.hypot(...w),value:Math.sqrt(values.reduce((a,x)=>a+x*x,0)/7)});};record(0);
 for(let t=1;t<=steps;t++){
  if(mode==='fqi'){
   const targets=phi.map((_,s)=>{const solid=.99*Math.max(dot(phi[6],w),dot(phi[6],other));const dashed=.99*phi.slice(0,6).reduce((a,x)=>a+Math.max(dot(x,w),dot(x,other)),0)/6;return [solid,dashed];});
   const matrix=Array.from({length:8},(_,i)=>Array.from({length:8},(_,j)=>phi.reduce((a,x)=>a+x[i]*x[j]/7,0)+(i===j?.01:0)));
   const rhs=(action:number)=>Array.from({length:8},(_,i)=>phi.reduce((a,x,s)=>a+x[i]*targets[s][action]/7,0));
   w=solve(matrix,rhs(0));other=solve(matrix,rhs(1));
  }else{
   const prob=mode==='on'?[0,0,0,0,0,0,1]:Array(7).fill(1/7) as number[];
   const update=Array(8).fill(0) as number[],hu=Array(8).fill(0) as number[];let avgH=0;
   for(let s=0;s<7;s++){const d=.99*dot(phi[6],w)-dot(phi[s],w),fh=dot(phi[s],h);avgH+=prob[s]*fh;for(let i=0;i<8;i++){update[i]+=prob[s]*d*phi[s][i];hu[i]+=prob[s]*(d-fh)*phi[s][i];}}
   if(mode==='tdc')for(let i=0;i<8;i++)update[i]-=.99*phi[6][i]*avgH;
   w=w.map((v,i)=>v+.01*update[i]);if(mode==='tdc')h=h.map((v,i)=>v+.05*hu[i]);
  }
  if(t===steps||t%Math.max(1,Math.floor(steps/100))===0)record(t);
 }return points;
}
function Ready(){const [mode,setMode]=useState<Mode>('off'),[steps,setSteps]=useState(1000);const data=useMemo(()=>experiment(mode,steps),[mode,steps]);const ymax=Math.max(1,...data.flatMap(x=>[x.norm,x.value]));return <Widget layout="bottom" hint="Compara las actualizaciones esperadas, no una promesa de convergencia en cada trayectoria." onReset={()=>{setMode('off');setSteps(1000);}} controls={<><Segmented label="Método" value={mode} onChange={v=>setMode(v as Mode)} options={[{value:'off',label:'TD off-policy'},{value:'on',label:'TD on-policy'},{value:'tdc',label:'TDC'},{value:'fqi',label:'FQI'}]}/><Slider label="Actualizaciones" value={steps} min={100} max={3000} step={100} onChange={setSteps}/></>} readouts={<><div>Norma de pesos<br/><strong>{num(data[data.length-1].norm,3)}</strong></div><div>RMS de los siete valores<br/><strong>{num(data[data.length-1].value,3)}</strong></div></>}>
 <svg viewBox="0 0 560 250" role="img" aria-label="Norma de pesos y valores calculados frente a actualizaciones" style={{width:'100%',height:'auto'}}>{[0,.5,1].map(x=><g key={x}><line x1="60" x2="530" y1={210-170*x} y2={210-170*x} stroke="var(--viz-grid)"/><text x="54" y={214-170*x} textAnchor="end" fill="var(--ink-2)" fontSize="20">{num(ymax*x,1)}</text></g>)}{(['norm','value'] as const).map((key,i)=><polyline key={key} points={data.map(p=>`${60+470*p.t/steps},${210-170*p[key]/ymax}`).join(' ')} fill="none" stroke={`var(--viz-${i+1})`} strokeWidth="3" strokeDasharray={i?'7 4':undefined}/>)}<text x="60" y="237" fill="var(--ink-2)" fontSize="20">0</text><text x="530" y="237" textAnchor="end" fill="var(--ink-2)" fontSize="20">{steps} actualizaciones</text></svg>
 <p style={{fontSize:'var(--text-sm)',color:'var(--ink)'}}>Línea continua: norma de pesos. Línea discontinua: RMS de valores en los siete estados.</p>
 <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Siete estados, recompensa 0 y γ=0,99. Las seis características superiores son (2eᵢ+e₈)/√5 y la inferior (e₇+2e₈)/√5; w inicial = (1,1,1,1,1,1,10,1). La acción sólida lleva al estado inferior; la discontinua elige uniformemente uno superior. Para TD off-policy y TDC se calcula exactamente la actualización esperada con estados uniformes y objetivo sólida. En on-policy se evalúa sólida desde su distribución estacionaria, concentrada en el inferior. α=0,01, β=0,05 para TDC.</p>
 <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>FQI es control por lotes, no evaluación de una política: usa las dos acciones, transición esperada conocida, máximo sobre acciones y regresión ridge λ=0,01 en cada iteración. Se muestra la norma y el RMS de la cabeza de la acción sólida. Los métodos y sus escalas de actualización son distintos; quitar un ingrediente no garantiza estabilidad universal, y esta regresión FQI puede divergir. Con ocho parámetros y siete estados, Φ no tiene rango columna completo y C=ΦᵀDΦ es singular: valores cercanos a cero no obligan a que los pesos sean cero. Fuente: <a href="http://incompleteideas.net/book/the-book-2nd.html">Sutton y Barto, capítulo 11</a>.</p>
 </Widget>}
export default function BairdDivergence(){const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);return mounted?<Ready/>:<p>Preparando el contraejemplo.</p>;}
