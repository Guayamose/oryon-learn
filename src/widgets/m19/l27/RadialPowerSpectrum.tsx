import { useEffect, useMemo, useRef, useState } from 'react';
import { Curve, Legend, Plot, Slider, Widget, num, type Vec2 } from '@/widgets/kit';
import data from './radial-spectrum.json';

function CanvasGray({sigma,label}:{sigma:number;label:string}){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{const canvas=ref.current,ctx=canvas?.getContext('2d');if(!canvas||!ctx)return;const pixels=ctx.createImageData(32,32);for(let i=0;i<1024;i++){const x=Math.max(0,Math.min(1,data.image0[i]+sigma*data.noise0[i])),v=Math.round(255*x);pixels.data.set([v,v,v,255],i*4);}ctx.putImageData(pixels,0,0);},[sigma]);
 return <div style={{minWidth:0}}><strong style={{display:'block',marginBottom:'.4rem'}}>{label}</strong><canvas ref={ref} width={32} height={32} aria-label={label} style={{width:'100%',maxWidth:160,height:'auto',imageRendering:'pixelated',border:'1px solid var(--line)'}}/></div>;
}
export default function RadialPowerSpectrum(){
 const [logSigma,setLogSigma]=useState(-1),[mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);
 const sigma=10**logSigma;
 const points=useMemo(()=>data.bins.map(b=>({x:Math.log10(b.freq),s:b.signal,n:sigma*sigma*b.noise,total:Math.max(1e-30,b.signal+2*sigma*b.cross+sigma*sigma*b.noise)})),[sigma]);
 const values=points.flatMap(p=>[Math.log10(p.s),Math.log10(p.n),Math.log10(p.total)]),lo=Math.floor(Math.min(...values))-.2,hi=Math.ceil(Math.max(...values))+.2;
 const curve=(get:(p:typeof points[number])=>number):Vec2[]=>points.map(p=>[p.x,Math.log10(get(p))]);
 const dominated=points.filter(p=>p.n>p.s).length;
 return <Widget layout="bottom" hint="Aumenta el ruido y observa en qué bandas supera la potencia de la señal." onReset={()=>setLogSigma(-1)} controls={<Slider label="log₁₀ σ del ruido" value={logSigma} min={-3} max={0} step={.1} onChange={setLogSigma}/>} readouts={<>
  <div><span style={{color:'var(--ink-2)'}}>Desviación σ</span><br/><strong>{num(sigma,3)}</strong></div><div><span style={{color:'var(--ink-2)'}}>Bandas con ruido mayor</span><br/><strong>{dominated} / {points.length}</strong></div><div><span style={{color:'var(--ink-2)'}}>Imágenes test</span><br/><strong>{data.count}</strong></div>
 </>}>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 .6rem'}}>La potencia se promedia por modo y por imagen. El eje horizontal representa log₁₀ de la frecuencia radial en ciclos por píxel; el vertical, log₁₀ de potencia.</p>
  {mounted?<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,290px),1fr))',gap:'.7rem',alignItems:'start'}}>
   <Plot x={[-1.55,-.3]} y={[lo,hi]} equal={false} height={300} margin={{left:48,bottom:30,top:12,right:12}} xLabel="log₁₀ frecuencia" ariaLabel="Espectros radiales medidos de señal y ruido">
    <Curve points={curve(p=>p.s)} color="var(--viz-1)" width={2.4}/><Curve points={curve(p=>p.n)} color="var(--viz-2)" width={2.4}/><Curve points={curve(p=>p.total)} color="var(--viz-3)" width={2} dashed/>
   </Plot>
   <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:'.65rem'}}><CanvasGray sigma={0} label="Imagen original"/><CanvasGray sigma={sigma} label="Imagen con ruido"/></div>
  </div>:<div style={{height:300}}/>}
  <div style={{marginTop:'.7rem'}}><Legend items={[{label:'Señal',color:'var(--viz-1)',kind:'line'},{label:'Ruido escalado',color:'var(--viz-2)',kind:'line'},{label:'Señal + ruido medidos',color:'var(--viz-3)',kind:'line'}]}/></div>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.6rem 0 0'}}>Datos: primeras {data.count} imágenes de test CIFAR-10, 32 × 32, RGB sRGB en [0,1] convertido a gris con coeficientes 0,299, 0,587 y 0,114. Se elimina la media de cada imagen, se aplica FFT ortonormal y se promedia sobre los anillos k = 1…15; el componente DC y los radios exteriores quedan excluidos. El ruido normal unitario usa semilla {data.seed}, la misma realización para todos los valores de σ.</p>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>La curva combinada es la potencia medida de x + σε: incluye el término cruzado 2σ Re(Fx Fε*), no solo la suma de potencias esperadas. Las curvas se calculan sin recorte; las dos imágenes solo se recortan a [0,1] para mostrarlas. La media sobre imágenes y anillos no asegura que cada imagen siga el mismo orden ni demuestra que una red aprenda frecuencias secuencialmente. Código y hashes: <code>export_radial.py</code> y <code>radial-spectrum.json</code>; contexto de la interpretación espectral en <a href="https://sander.ai/2024/09/02/spectral-autoregression.html">Sander Dieleman</a>.</p>
 </Widget>;
}
