import { useEffect, useMemo, useRef, useState } from 'react';
import { Histogram, Legend, LineChart, Plot, PointMark, Segmented, Slider, Widget, num, rng, type Vec2 } from '@/widgets/kit';
import cifar from './cifar-test-0.json';
import ddpm from './ddpm-short.json';
import { makeSchedule, type ScheduleName } from './schedule';

function Pixels({values}:{values:number[]}){
  const canvas=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{const ctx=canvas.current?.getContext('2d');if(!ctx)return;const image=ctx.createImageData(32,32);for(let i=0;i<1024;i++){for(let c=0;c<3;c++)image.data[4*i+c]=Math.max(0,Math.min(255,(values[3*i+c]+1)*127.5));image.data[4*i+3]=255;}ctx.putImageData(image,0,0);},[values]);
  return <canvas ref={canvas} width={32} height={32} aria-label="Imagen CIFAR-10 perturbada" style={{width:'100%',maxWidth:256,aspectRatio:'1',imageRendering:'pixelated',border:'1px solid var(--line)',borderRadius:4}}/>;
}

export default function ForwardDiffusionScrubber(){
  const [kind,setKind]=useState<ScheduleName>('lineal'),[t,setT]=useState(0),[mounted,setMounted]=useState(false);
  useEffect(()=>setMounted(true),[]);
  const schedule=useMemo(()=>makeSchedule(kind),[kind]);
  const noise=useMemo(()=>{const random=rng(1710);return cifar.rgb.map(()=>random.normal());},[]);
  const cloudNoise=useMemo(()=>{const random=rng(1711);return ddpm.reference_test_points.map(():Vec2=>[random.normal(),random.normal()]);},[]);
  const alpha=schedule.abar[t],signal=Math.sqrt(alpha),spread=Math.sqrt(1-alpha);
  const values=useMemo(()=>cifar.rgb.map((v,i)=>signal*(v/127.5-1)+spread*noise[i]),[signal,spread,noise]);
  const cloud=ddpm.reference_test_points.map((p,i):Vec2=>[signal*p[0]+spread*cloudNoise[i][0],signal*p[1]+spread*cloudNoise[i][1]]);
  const mean=values.reduce((a,b)=>a+b,0)/values.length,std=Math.sqrt(values.reduce((a,b)=>a+(b-mean)**2,0)/values.length);
  const series=useMemo(()=>[
    {name:'√ᾱₜ, señal',color:'var(--viz-1)',points:schedule.abar.map((a,i):[number,number]=>[i,Math.sqrt(a)])},
    {name:'√(1 − ᾱₜ), ruido',color:'var(--viz-2)',points:schedule.abar.map((a,i):[number,number]=>[i,Math.sqrt(1-a)])}
  ],[schedule]);
  return <Widget layout="bottom" hint="Desliza t y cambia el calendario; la misma realización de ruido permite comparar las marginales." onReset={()=>{setKind('lineal');setT(0);}}
    controls={<><Segmented label="Calendario" value={kind} onChange={setKind} options={[{value:'lineal',label:'Lineal'},{value:'coseno',label:'Coseno'}]}/><Slider label="Paso t" value={t} min={0} max={1000} step={1} onChange={setT}/></>}
    readouts={<><div><span style={{color:'var(--ink-2)'}}>√ᾱₜ</span><br/><strong>{num(signal,5)}</strong></div><div><span style={{color:'var(--ink-2)'}}>√(1 − ᾱₜ)</span><br/><strong>{num(spread,5)}</strong></div><div><span style={{color:'var(--ink-2)'}}>Media de canales sin recortar</span><br/><strong>{num(mean,4)}</strong></div><div><span style={{color:'var(--ink-2)'}}>Desviación de canales sin recortar</span><br/><strong>{num(std,4)}</strong></div></>}
  >
    <div style={{minWidth:0}}>
      <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 .5rem'}}>Misma marginal cerrada para un gato de CIFAR-10 y los puntos de test del rollo 2D del laboratorio.</p>
      {mounted?<>
        <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 270px),1fr))',gap:'1rem',alignItems:'start'}}>
          <div style={{textAlign:'center'}}><strong style={{display:'block',fontSize:'var(--text-sm)',marginBottom:'.4rem'}}>CIFAR-10 test, imagen 0</strong><Pixels values={values}/></div>
          <div><strong style={{display:'block',fontSize:'var(--text-sm)',marginBottom:'.4rem'}}>Rollo de test 2D</strong><Plot x={[-4,4]} y={[-4,4]} height={256} equal xLabel="x₁" yLabel="x₂" ariaLabel="Rollo 2D perturbado">{cloud.map((p,i)=><PointMark key={i} at={p} color="var(--viz-1)" r={2}/>)}</Plot></div>
        </div>
        <div style={{marginTop:'1rem'}}><LineChart series={series} x={{label:'paso t',domain:[0,1000]}} y={{label:'coeficiente',domain:[0,1]}} marker={t} height={220} endDots={false} hover={false}/></div>
        <div style={{marginTop:'.5rem'}}><Histogram values={values} bins={32} domain={[-4,4]} density color="var(--viz-1)" overlay={{f:x=>Math.exp(-x*x/2)/Math.sqrt(2*Math.PI),name:'N(0, 1)',color:'var(--viz-2)'}} x={{label:'valor sin recorte'}} height={210} name="Canales de la imagen"/></div>
      </>:<div style={{minHeight:680}}/>}
      <div style={{marginTop:'.5rem'}}><Legend items={[{label:'Puntos del rollo',color:'var(--viz-1)'}]}/></div>
      <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>Se calcula xₜ = √ᾱₜ x₀ + √(1 − ᾱₜ)ε para cada t, con ε fijo por elemento: son marginales acopladas para facilitar la comparación, no una trayectoria de la cadena de Markov. La imagen real de 32 × 32 es el primer ejemplo de test de CIFAR-10, clase gato, normalizado a [−1, 1]; las semillas del ruido de imagen y rollo son 1710 y 1711. El rollo contiene 256 puntos reservados del laboratorio, no se entrena aquí.</p>
      <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>La imagen recorta solo para dibujar en pantalla; el histograma y las estadísticas usan los 3072 valores sin recortar. En el histograma se muestra el intervalo [−4, 4] y la curva normal es una referencia, no un ajuste. Lineal: β de 0,0001 a 0,02. Coseno: s = 0,008, β ≤ 0,999 y ᾱ recalculada a partir de las β recortadas. T = 1000.</p>
    </div>
  </Widget>;
}
