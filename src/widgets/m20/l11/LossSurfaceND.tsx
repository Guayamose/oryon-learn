import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useMemo,useRef,useState} from 'react';
import {Slider,Widget,num,type Vec3} from '@/widgets/kit';
import {loss,optimal} from './scaling-model';

export default function LossSurfaceND({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [E,setE]=useState(1.69),[A,setA]=useState(406.4),[B,setB]=useState(410.7),[alpha,setAlpha]=useState(.34),[beta,setBeta]=useState(.28),[compute,setCompute]=useState(22),[azimuth,setAzimuth]=useState(-30),[elevation,setElevation]=useState(35);
 const drag=useRef<{x:number;y:number}|null>(null);
 const law=useMemo(()=>({E,A,B,alpha,beta}),[E,A,B,alpha,beta]),C=10**compute,opt=optimal(law,C);
 const low=loss(law,1e11,1e13),high=loss(law,1e7,1e8),surface=(x:number,y:number)=>-1.5+3*(loss(law,10**(x+9),10**(y+10.5))-low)/(high-low);
 const line=useMemo(()=>Array.from({length:161},(_,i):Vec3=>{const logN=7+4*i/160,logD=compute-Math.log10(6)-logN;return [logN-9,logD-10.5,-1.49]}).filter(p=>p[1]>=-2.5&&p[1]<=2.5),[compute]);
 const px=Math.log10(opt.N)-9,py=Math.log10(opt.D)-10.5,inside=px>=-2&&px<=2&&py>=-2.5&&py<=2.5;
 const project=([x,y,z]:Vec3)=>{const a=azimuth*Math.PI/180,e=elevation*Math.PI/180,xx=Math.cos(a)*x-Math.sin(a)*y,yy=Math.sin(a)*x+Math.cos(a)*y;return {x:300+50*xx,y:175-50*(z*Math.cos(e)+yy*Math.sin(e)),depth:-yy*Math.cos(e)+z*Math.sin(e)};};
 const mesh=useMemo(()=>{const cells=[];for(let i=0;i<24;i++)for(let j=0;j<24;j++){const x=-2+4*i/24,y=-2.5+5*j/24,x1=x+4/24,y1=y+5/24,raw:[[number,number,number],[number,number,number],[number,number,number],[number,number,number]]=[[x,y,surface(x,y)],[x1,y,surface(x1,y)],[x1,y1,surface(x1,y1)],[x,y1,surface(x,y1)]],p=raw.map(project),shade=Math.round(15+70*(raw.reduce((v,q)=>v+(q[2]+1.5)/3,0)/4));cells.push({key:`${i}-${j}`,points:p.map(v=>`${Number(v.x.toFixed(2))},${Number(v.y.toFixed(2))}`).join(' '),depth:p.reduce((v,q)=>v+q.depth,0)/4,shade});}return cells.sort((a,b)=>a.depth-b.depth)},[E,A,B,alpha,beta,azimuth,elevation]);
 const projected=line.map(project),projectedOpt=inside?project([px,py,surface(px,py)+.08]):null;
 const origin=project([-2,-2.5,-1.5]),nEnd=project([2,-2.5,-1.5]),dEnd=project([-2,2.5,-1.5]);
 const reset=()=>{setE(1.69);setA(406.4);setB(410.7);setAlpha(.34);setBeta(.28);setCompute(22);setAzimuth(-30);setElevation(35)};
 return <Widget locale={locale} layout="bottom" hint={tr("Gira la superficie, cambia los exponentes y observa la restricción de cómputo.")} onReset={reset} controls={<>
  <Slider label={tr("Pérdida irreducible E")} value={E} min={0} max={4} step={.01} onChange={setE} format={x=>num(x,2)}/>
  <Slider label={tr("Coeficiente A")} value={A} min={50} max={1000} step={.1} onChange={setA} format={x=>num(x,1)}/>
  <Slider label={tr("Coeficiente B")} value={B} min={50} max={1000} step={.1} onChange={setB} format={x=>num(x,1)}/>
  <Slider label={tr("Exponente α")} value={alpha} min={.1} max={.8} step={.01} onChange={setAlpha} format={x=>num(x,2)}/>
  <Slider label={tr("Exponente β")} value={beta} min={.1} max={.8} step={.01} onChange={setBeta} format={x=>num(x,2)}/>
  <Slider label={tr("Cómputo log₁₀ C")} value={compute} min={19} max={24} step={.25} onChange={setCompute} format={x=>num(x,2)}/>
  <Slider label={tr("Giro horizontal")} value={azimuth} min={-180} max={180} step={1} onChange={setAzimuth} format={x=>`${num(x,0)}°`}/>
  <Slider label={tr("Elevación")} value={elevation} min={10} max={80} step={1} onChange={setElevation} format={x=>`${num(x,0)}°`}/>
 </>} readouts={<><div><span>{""}{tr("Óptimo N")}{""}</span><br/><strong>{opt.N.toExponential(3)}</strong></div><div><span>{""}{tr("Óptimo D")}{""}</span><br/><strong>{opt.D.toExponential(3)}</strong></div><div><span>{""}{tr("Pérdida óptima")}{""}</span><br/><strong>{num(opt.L,3)}</strong></div></>}>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Ejes horizontales: log₁₀ N de 7 a 11 y log₁₀ D de 8 a 13. La altura representa L(N,D), reescalada linealmente entre los extremos de la superficie actual; el color también se reescala al cambiar parámetros. Arrastra o usa los controles para girar. La línea proyectada marca C=6ND y el punto marca el óptimo cuando está dentro del dominio; la línea se dibuja encima para que no quede oculta.")}{""}</p>
  <svg viewBox="0 0 600 400" role="img" aria-label={tr("Proyección girable de la superficie tridimensional y la curva de cómputo constante")} style={{width:'100%',maxWidth:'680px',display:'block',margin:'0 auto',touchAction:'none',cursor:'grab'}} onPointerDown={e=>{drag.current={x:e.clientX,y:e.clientY};e.currentTarget.setPointerCapture(e.pointerId)}} onPointerMove={e=>{if(!drag.current)return;const dx=e.clientX-drag.current.x,dy=e.clientY-drag.current.y;drag.current={x:e.clientX,y:e.clientY};setAzimuth(v=>Math.max(-180,Math.min(180,v+dx*.6)));setElevation(v=>Math.max(10,Math.min(80,v-dy*.3)))}} onPointerUp={()=>{drag.current=null}} onPointerCancel={()=>{drag.current=null}}>
   {mesh.map(cell=><polygon key={cell.key} points={cell.points} fill={`color-mix(in srgb, var(--viz-1) ${cell.shade}%, var(--viz-3))`} stroke="var(--surface)" strokeWidth=".35"/>)}
   {projected.length>1&&<polyline points={projected.map(p=>`${Number(p.x.toFixed(2))},${Number(p.y.toFixed(2))}`).join(' ')} fill="none" stroke="var(--viz-2)" strokeWidth="3"/>}
   {projectedOpt&&<circle cx={projectedOpt.x} cy={projectedOpt.y} r="6" fill="var(--viz-2)" stroke="var(--surface)" strokeWidth="2"/>}
   <line x1={origin.x} y1={origin.y} x2={nEnd.x} y2={nEnd.y} stroke="var(--ink)" strokeWidth="2"/>
   <line x1={origin.x} y1={origin.y} x2={dEnd.x} y2={dEnd.y} stroke="var(--ink)" strokeWidth="2"/>
   <text x={nEnd.x} y={nEnd.y+20} textAnchor="middle" fill="var(--ink)" fontSize="20" fontWeight="600">log₁₀ N → 11</text>
   <text x={dEnd.x} y={dEnd.y+20} textAnchor="middle" fill="var(--ink)" fontSize="20" fontWeight="600">log₁₀ D → 13</text>
  </svg>
  {!inside&&<p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("El óptimo no restringido está fuera de la región visible; las lecturas siguen describiéndolo.")}{""}</p>}
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Modelo L=E+A/Nᵅ+B/Dᵝ, con N y D en unidades individuales. Inicialización del")}{" "}<a href="https://arxiv.org/html/2203.15556">{""}{tr("ajuste paramétrico de Hoffmann y colaboradores, apéndice D.2")}{""}</a>{""}{tr(": E=1,69, A=406,4, B=410,7, α=0,34 y β=0,28. Bajo C≈6ND, el óptimo interior satisface N*=[αA(C/6)ᵝ/(βB)]¹⁄⁽ᵅ⁺ᵝ⁾ y D*=C/(6N*). Algunas zonas son extrapolación de ese ajuste, no resultados observados; modificar E no cambia la posición óptima.")}{""}</p>
 </Widget>;
}
