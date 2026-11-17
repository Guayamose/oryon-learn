import { useMemo, useState } from 'react';
import { Widget, Segmented } from '@/widgets/kit';
type Count='16'|'64'|'256'; type Sample={x:number[],y:number};
type Net={w1:number[][],b1:number[],w2:number[],b2:number};
function random(seed:number){let s=seed>>>0;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};}
function rotate(x:number[],angle:number){const c=Math.cos(angle),s=Math.sin(angle),out:number[]=[];for(let i=0;i<x.length;i+=2)out.push(c*x[i]-s*x[i+1],s*x[i]+c*x[i+1]);return out;}
function data(n:number,seed:number,wide:boolean):Sample[]{const rng=random(seed),out:Sample[]=[];for(let i=0;i<n;i++){const y=i%2, a=y?.65:1,b=y?.65:.42;const x=[-a,-b,a,-b,a,b,-a,b].map(v=>v+(rng()-.5)*.12);out.push({x:rotate(x,wide?(rng()*2-1)*Math.PI:(rng()*2-1)*.3),y});}return out;}
function init():Net{const r=random(31),m=16;return {w1:Array.from({length:m},()=>Array.from({length:8},()=>(r()-.5)*.4)),b1:Array.from({length:m},()=>(r()-.5)*.4),w2:Array.from({length:m},()=>(r()-.5)*.4),b2:0};}
const sigmoid=(x:number)=>1/(1+Math.exp(-Math.max(-30,Math.min(30,x))));
function pass(net:Net,x:number[]){const h=net.w1.map((w,j)=>Math.max(0,net.b1[j]+w.reduce((s,a,k)=>s+a*x[k],0)));return {h,z:net.b2+h.reduce((s,v,j)=>s+v*net.w2[j],0)};}
function train(samples:Sample[],kind:'plain'|'aug'|'average'){
 const net=init(),rng=random(77),m=net.w2.length,lr=.15;
 for(let epoch=0;epoch<100;epoch++){
  const dw=net.w1.map(row=>row.map(()=>0)),db=net.b1.map(()=>0),dv=net.w2.map(()=>0);let dc=0;
  for(const {x,y} of samples){
   const xs=kind==='average'?[0,1,2,3].map(k=>rotate(x,k*Math.PI/2)):[kind==='aug'?rotate(x,Math.floor(rng()*4)*Math.PI/2):x];
   const runs=xs.map(v=>pass(net,v)),z=runs.reduce((s,r)=>s+r.z,0)/runs.length,delta=sigmoid(z)-y;dc+=delta;
   runs.forEach((r,i)=>{const scale=delta/runs.length;for(let j=0;j<m;j++){dv[j]+=scale*r.h[j];const v=scale*net.w2[j]*(r.h[j]>0?1:0);db[j]+=v;for(let k=0;k<8;k++)dw[j][k]+=v*xs[i][k];}});
  }
  const step=lr/samples.length;net.b2-=step*dc;for(let j=0;j<m;j++){net.b1[j]-=step*db[j];net.w2[j]-=step*dv[j];for(let k=0;k<8;k++)net.w1[j][k]-=step*dw[j][k];}
 }
 return net;
}
function score(net:Net,x:number[],average:boolean){return sigmoid(average?[0,1,2,3].reduce((s,k)=>s+pass(net,rotate(x,k*Math.PI/2)).z,0)/4:pass(net,x).z);}
function experiment(n:number){const training=data(n,100,false),test=data(128,200,true);return (['plain','aug','average'] as const).map(kind=>{const net=train(training,kind),avg=kind==='average';let wrong=0,residual=0;for(const {x,y} of test){const p=score(net,x,avg);if(Number(p>=.5)!==y)wrong++;residual+=Math.abs(p-score(net,rotate(x,Math.PI/2),avg));}return {kind,error:wrong/128,residual:residual/128};});}
export default function AprenderSimetria(){const [n,setN]=useState<Count>('64'),curves=useMemo(()=>({16:experiment(16),64:experiment(64),256:experiment(256)}),[]),results=curves[n];
 const labels={plain:'MLP',aug:'MLP + aumentos C₄',average:'MLP + promedio C₄'};
 return <Widget hint="Cambia el tamaño: se entrenan tres MLP en el navegador con la misma inicialización y datos." onReset={()=>setN('64')} controls={<Segmented label="Ejemplos de train" value={n} onChange={setN} options={(['16','64','256'] as Count[]).map(value=>({value,label:value}))}/>}>
 <div style={{padding:'1rem',color:'var(--ink)'}}><p>Clasificación sintética de cuadriláteros: rectángulo ancho frente a cuadrado. Train solo contiene ángulos cercanos a cero; test usa ángulos de todo el círculo.</p><svg viewBox="0 0 420 170" role="img" aria-label="Curvas de error de test frente al número de ejemplos" style={{width:'100%',height:'auto',maxHeight:'12rem'}}><path d="M 65 10 V 130 H 375" fill="none" stroke="var(--ink-2)"/>{[0,.5,1].map(v=><text key={v} x="55" y={134-120*v} textAnchor="end" fill="var(--ink-2)" fontSize="15">{100*v}%</text>)}{(['16','64','256'] as Count[]).map((v,i)=><text key={v} x={80+140*i} y="153" textAnchor="middle" fill="var(--ink)" fontSize="16">{v}</text>)}{(['plain','aug','average'] as const).map((kind,j)=>{const ns:Count[]=['16','64','256'],color=`var(--viz-${j+1})`,points=ns.map((v,i)=>`${80+140*i},${130-120*curves[v][j].error}`).join(' ');return <g key={kind}><polyline points={points} fill="none" stroke={color} strokeWidth="3" strokeDasharray={j===1?'6 4':undefined}/>{ns.map((v,i)=><circle key={v} cx={80+140*i} cy={130-120*curves[v][j].error} r={v===n?6:4} fill={color}></circle>)}</g>;})}</svg><p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Azul: MLP; naranja discontinua: aumentos C₄; verde: promedio C₄. Eje vertical: error de test; eje horizontal: ejemplos de train.</p><table style={{width:'100%',textAlign:'left',borderCollapse:'collapse'}}><thead><tr><th>Modelo</th><th>Error test</th><th>Residuo 90°</th></tr></thead><tbody>{results.map(r=><tr key={r.kind}><th style={{padding:'.5rem 0'}}>{labels[r.kind]}</th><td>{(100*r.error).toFixed(1)} %</td><td>{r.residual.toFixed(4)}</td></tr>)}</tbody></table><p style={{color:'var(--ink-2)'}}>El promedio combina los logits de cuatro rotaciones y se entrena a través de ellas. El residuo es la media de |p(gx)−p(x)| para un giro de 90°. Test contiene 128 ejemplos sintéticos y una semilla fija. Invariancia a C₄ no implica invariancia exacta a cualquier ángulo; este experimento no demuestra una mejora universal.</p></div>
 </Widget>;
}
