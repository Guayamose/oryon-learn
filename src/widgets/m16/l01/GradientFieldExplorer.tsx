import { useEffect, useMemo, useState } from 'react';
import { Readout, Slider, Widget, num } from '@/widgets/kit';
import { blur, gradient, imageModel } from './lib';

const source=imageModel(32,32,.3);
export default function GradientFieldExplorer(){
 const [sigma,setSigma]=useState(0);const [threshold,setThreshold]=useState(.06);const [ready,setReady]=useState(false);useEffect(()=>setReady(true),[]);
 const result=useMemo(()=>{const smoothed=blur(source,sigma),g=gradient(smoothed);const magnitudes=g.gx.values.map((x,i)=>Math.hypot(x,g.gy.values[i]));const rms=Math.sqrt(magnitudes.reduce((s,v)=>s+v*v,0)/magnitudes.length);return {smoothed,...g,magnitudes,rms};},[sigma]);
 const samples=Array.from({length:64},(_,i)=>{const x=2+(i%8)*4,y=2+Math.floor(i/8)*4,idx=y*32+x;return {x,y,gx:result.gx.values[idx],gy:result.gy.values[idx],m:result.magnitudes[idx]};});
 return <Widget layout="bottom" hint="Filtra el ruido y cambia el umbral de las flechas." onReset={()=>{setSigma(0);setThreshold(.06);}}
 controls={<><Slider label="Suavizado σ en píxeles" min={0} max={2} step={.25} value={sigma} onChange={setSigma}/><Slider label="Umbral del módulo" min={0} max={.3} step={.01} value={threshold} onChange={setThreshold}/></>}
 readouts={<><Readout label="RMS del módulo en 1024 píxeles" value={num(result.rms,4)}/><Readout label="Flechas visibles" value={`${samples.filter(p=>p.m>threshold).length}/64`}/></>}>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Imagen geométrica con ruido uniforme reproducible de semilla 1601. Sobel es una correlación normalizada por 8; el suavizado gaussiano se trunca a 3σ y replica el borde. Se dibuja una de cada cuatro posiciones por eje.</p>
 {ready?<svg viewBox="0 0 32 32" role="img" aria-label="Imagen y flechas del gradiente, con filas crecientes hacia abajo" style={{display:'block',width:'100%',maxWidth:440,height:'auto',background:'var(--viz-surface)'}}><defs><marker id="gradient-arrow-1601" markerWidth="3" markerHeight="3" refX="2.5" refY="1.5" orient="auto"><path d="M0,0 L3,1.5 L0,3 Z" fill="var(--viz-2)"/></marker></defs>{result.smoothed.values.map((v,i)=><rect key={i} x={i%32} y={Math.floor(i/32)} width="1" height="1" fill="var(--viz-1)" opacity={Math.max(0,Math.min(1,(v+.03)/.75))}/>)}{samples.filter(p=>p.m>threshold).map((p,i)=><line key={i} x1={p.x} y1={p.y} x2={p.x+8*p.gx} y2={p.y+8*p.gy} stroke="var(--viz-2)" strokeWidth=".25" markerEnd="url(#gradient-arrow-1601)"/>)}</svg>:<div role="status" style={{height:300}}>Preparando el campo…</div>}
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>La intensidad azul representa el rango fijo [−0,03, 0,72], también tras suavizar. Cada flecha naranja apunta hacia intensidades crecientes y su longitud es proporcional al módulo; el gradiente es normal al borde. x crece a la derecha y las filas y hacia abajo. El umbral selecciona flechas, no modifica las derivadas ni el RMS.</p>
 </Widget>;
}
