import {useEffect,useMemo,useState} from 'react';
import {Slider,Widget,num} from '@/widgets/kit';
type V=[number,number,number];
const features:V[]=[[1,0,1],[0,1,1]],reward:V=[1,0,-1];
const dot=(a:V,b:V)=>a.reduce((s,x,i)=>s+x*b[i],0);
const add=(a:V,b:V):V=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const mul=(a:V,n:number):V=>[a[0]*n,a[1]*n,a[2]*n];
const shift=(v:V):V=>[v[1],v[2],v[0]];
const val=(a:number,b:number):V=>[a,b,a+b];
function solve(a:number,b:number,c:number,d:number,e:number,f:number):[number,number]{const det=a*d-b*c;return [(e*d-b*f)/det,(a*f-e*c)/det];}
const rms=(a:V)=>Math.sqrt(dot(a,a)/3);
function calc(g:number,a:number,b:number){
 const exact=mul(add(add(reward,mul(shift(reward),g)),mul(shift(shift(reward)),g*g)),1/(1-g**3));
 const [pa,pb]=solve(2,1,1,2,dot(features[0],exact),dot(features[1],exact));
 const h=features.map(x=>add(x,mul(shift(x),-g)));
 const [ta,tb]=solve(dot(features[0],h[0]),dot(features[0],h[1]),dot(features[1],h[0]),dot(features[1],h[1]),dot(features[0],reward),dot(features[1],reward));
 const [ra,rb]=solve(dot(h[0],h[0]),dot(h[0],h[1]),dot(h[1],h[0]),dot(h[1],h[1]),dot(h[0],reward),dot(h[1],reward));
 const v=val(a,b),tv=add(reward,mul(shift(v),g));const [qa,qb]=solve(2,1,1,2,dot(features[0],tv),dot(features[1],tv));
 return {exact,projection:val(pa,pb),td:val(ta,tb),residual:val(ra,rb),v,tv,projected:val(qa,qb)};
}
function Ready(){const [g,setG]=useState(.8),[a,setA]=useState(1.5),[b,setB]=useState(1.5);const d=useMemo(()=>calc(g,a,b),[g,a,b]);const bound=2.4;const project=(v:V)=>[280+41*(v[0]-.55*v[1]),150-20*(v[2]+.28*v[0]+.28*v[1])] as [number,number];const pts=(vs:V[])=>vs.map(v=>project(v).join(',')).join(' ');const corners=[val(-bound,-bound),val(bound,-bound),val(bound,bound),val(-bound,bound)];const marks:[string,V,string][]=[['v*',d.exact,'var(--viz-4)'],['Mejor aproximación',d.projection,'var(--viz-3)'],['TD proyectado',d.td,'var(--viz-2)'],['Mínimo residual',d.residual,'var(--viz-5)']];return <Widget layout="bottom" hint="Mueve el punto representable y observa cómo Bellman sale del plano antes de proyectar." onReset={()=>{setG(.8);setA(1.5);setB(1.5);}} controls={<><Slider label="Descuento γ" value={g} min={0} max={.9} step={.05} onChange={setG} format={v=>num(v,2)}/><Slider label="Coeficiente w₁" value={a} min={-2} max={2} step={.1} onChange={setA} format={v=>num(v,1)}/><Slider label="Coeficiente w₂" value={b} min={-2} max={2} step={.1} onChange={setB} format={v=>num(v,1)}/></>} readouts={<><div>Error de valor TD<br/><strong>{num(rms(add(d.td,mul(d.exact,-1))),3)}</strong></div><div>Error residual mínimo<br/><strong>{num(rms(add(add(reward,mul(shift(d.residual),g)),mul(d.residual,-1))),3)}</strong></div></>}>
 <svg viewBox="0 0 560 310" role="img" aria-label="Plano representable y puntos de Bellman, proyección y soluciones" style={{width:'100%',height:'auto'}}><polygon points={pts(corners)} fill="var(--viz-1)" fillOpacity=".12" stroke="var(--viz-grid)"/><polyline points={pts([d.v,d.tv,d.projected])} fill="none" stroke="var(--viz-1)" strokeWidth="3"/><circle cx={project(d.v)[0]} cy={project(d.v)[1]} r="5" fill="var(--viz-1)"/><circle cx={project(d.tv)[0]} cy={project(d.tv)[1]} r="5" fill="var(--viz-1)"/><circle cx={project(d.projected)[0]} cy={project(d.projected)[1]} r="5" fill="var(--viz-1)"/>{marks.map(([label,v,color])=><circle key={label} cx={project(v)[0]} cy={project(v)[1]} r="5" fill={color} stroke="var(--surface)" strokeWidth="1.5"/>)}</svg>
 <p style={{fontSize:'var(--text-sm)',color:'var(--ink)'}}>La línea une v, Tᵖv y ΠTᵖv. Puntos: {marks.map(([label,,color])=><span key={label} style={{marginRight:12}}><span aria-hidden="true" style={{display:'inline-block',background:color,width:10,height:10,marginRight:4}}/>{label}</span>)}.</p>
 <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Modelo: transición determinista 1→2→3→1, recompensa esperada (1,0,−1), distribución estacionaria uniforme y v=(w₁,w₂,w₁+w₂). El plano es el espacio de funciones representables; la proyección ortogonal usa esa distribución. Se resuelven sistemas 2×2 para Πv*, ΠTᵖv=v y el mínimo de ‖Tᵖv−v‖. La perspectiva puede superponer puntos: sus errores se calculan en tres dimensiones. Con γ=0 el punto TD coincide con la mejor aproximación.</p>
 <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Fuente: <a href="http://incompleteideas.net/book/the-book-2nd.html">Sutton y Barto, capítulos 9 y 11</a>. La contracción ponderada depende de la distribución estacionaria y γ&lt;1; no se extrapola a cualquier distribución off-policy.</p></Widget>}
export default function ProjectedBellmanGeometry(){const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);return mounted?<Ready/>:<p>Preparando la geometría.</p>;}
