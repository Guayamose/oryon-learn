import { useState } from 'react';
import { Widget, Slider, Readout, num } from '@/widgets/kit';
export default function HeatmapSubpixel({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const english = locale === 'en';
 const [x,setX]=useState(4.35),[y,setY]=useState(6.65),[sigma,setSigma]=useState(1);
 const N=11,values=Array.from({length:N},(_,j)=>Array.from({length:N},(_,i)=>Math.exp(-((i-x)**2+(j-y)**2)/(2*sigma*sigma))));
 let best=-1,ix=0,iy=0,mass=0,sx=0,sy=0;
 values.forEach((row,j)=>row.forEach((v,i)=>{if(v>best){best=v;ix=i;iy=j;}mass+=v;sx+=v*i;sy+=v*j;}));
 const soft=[sx/mass,sy/mass];
 const offset=(left:number,mid:number,right:number)=>{const a=Math.log(Math.max(left,1e-30)),b=Math.log(Math.max(mid,1e-30)),c=Math.log(Math.max(right,1e-30)),den=a-2*b+c;return Math.abs(den)<1e-10?0:Math.max(-.5,Math.min(.5,.5*(a-c)/den));};
 const refined=[ix>0&&ix<N-1?ix+offset(values[iy][ix-1],best,values[iy][ix+1]):ix,iy>0&&iy<N-1?iy+offset(values[iy-1][ix],best,values[iy+1][ix]):iy];
 const err=(p:number[])=>Math.hypot(p[0]-x,p[1]-y);
 const scale=30,coord=(v:number)=>v*scale+15;
 return <Widget layout="bottom" hint={english ? "Move the center and change σ. The map is an ideal noiseless Gaussian; log-quadratic refinement ceases to be exact if shape changes." : "Mueve el centro y cambia σ. El mapa es gaussiano ideal, sin ruido; el refinamiento log-cuadrático deja de ser exacto si la forma cambia."} onReset={()=>{setX(4.35);setY(6.65);setSigma(1);}}
  controls={<><Slider label={english ? "True x position" : "Posición x real"} value={x} min={1} max={9} step={.05} onChange={setX}/><Slider label={english ? "True y position" : "Posición y real"} value={y} min={1} max={9} step={.05} onChange={setY}/><Slider label={english ? "Width σ" : "Anchura σ"} value={sigma} min={.4} max={2.5} step={.1} onChange={setSigma}/></>}
  readouts={<><Readout label={english ? "Argmax error" : "Error argmax"} value={`${num(err([ix,iy]),3)} px`}/><Readout label={english ? "Soft average error" : "Error promedio suave"} value={`${num(err(soft),3)} px`}/><Readout label={english ? "Log-neighbor error" : "Error vecinos log"} value={`${num(err(refined),3)} px`}/></>}>
  <svg viewBox="0 0 330 330" role="img" aria-label={english ? "Gaussian heatmap with true position and three estimators" : "Mapa gaussiano con posición real y tres estimadores"} style={{width:'100%',maxWidth:420}}>
   {values.flatMap((row,j)=>row.map((v,i)=><rect key={`${i}-${j}`} x={i*scale} y={j*scale} width={scale} height={scale} fill={`rgb(${Math.round(20+235*v)},${Math.round(30+130*v)},${Math.round(65+35*v)})`} stroke="var(--surface)" strokeWidth=".5"/>))}
   <circle cx={coord(x)} cy={coord(y)} r="9" fill="none" stroke="white" strokeWidth="3"/><path d={`M ${coord(ix)-7} ${coord(iy)} h 14 M ${coord(ix)} ${coord(iy)-7} v 14`} stroke="#50eaff" strokeWidth="3"/><circle cx={coord(soft[0])} cy={coord(soft[1])} r="4" fill="#5dff83"/><circle cx={coord(refined[0])} cy={coord(refined[1])} r="3" fill="#ffdf54"/>
  </svg>
  <p>{english ? "White ring: truth; cyan cross: argmax; green: normalized-map average; yellow: neighbor fit on the logarithm. The average may shift near the edge due to truncation." : "Anillo blanco: verdad; cruz cian: argmax; verde: promedio del mapa normalizado; amarillo: ajuste de vecinos sobre el logaritmo. El promedio puede desviarse cerca del borde por truncamiento."}</p>
 </Widget>;
}
