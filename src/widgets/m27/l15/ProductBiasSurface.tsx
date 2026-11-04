import { useMemo, useState } from 'react';
import { Legend, Readout, Slider, Widget, num, r2, useWidth } from '@/widgets/kit';

/** Sesgo poblacional exacto del modelo de dos estratos descrito en la figura. */
export function productBias(alpha:number, gamma:number) {
  const p=[.6,.4],e=[.25,.75],h=[1,-1];
  return p.reduce((total,px,i)=>{
    const eh=e[i]+gamma*h[i],d1=alpha,d0=alpha*h[i];
    return total+px*(eh-e[i])*(d1/eh+d0/(1-eh));
  },0);
}

export default function ProductBiasSurface() {
  const [rateOutcome,setRateOutcome]=useState(.25),[ratePropensity,setRatePropensity]=useState(.25),[logN,setLogN]=useState(4);
  const n=10**logN,alpha=.08*(n/100)**(-rateOutcome),gamma=.1*(n/100)**(-ratePropensity);
  const bias=productBias(alpha,gamma),scale=1/Math.sqrt(n);
  const [ref,width]=useWidth<HTMLDivElement>(640,260);
  const mesh=useMemo(()=>Array.from({length:13},(_,i)=>Array.from({length:13},(_,j)=>({a:-.08+.16*i/12,g:-.1+.2*j/12}))),[]);
  const zmax=useMemo(()=>Math.max(...mesh.flat().map(p=>Math.abs(productBias(p.a,p.g)))),[mesh]);
  // Proyección oblicua ortográfica de (α, γ, sesgo), con la misma escala z para toda la cuadrícula.
  const project=(a:number,g:number,z:number):[number,number]=>{
    const u=a/.08,v=g/.1;
    return [width*.5+(u-v)*width*.205,151+(u+v)*29-z/zmax*69];
  };
  const point=(a:number,g:number)=>{const [x,y]=project(a,g,productBias(a,g));return r2(x)+','+r2(y);};
  const pos=project(alpha,gamma,bias);
  const paragraph={color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'.6rem 0'};
  const rateSum=rateOutcome+ratePropensity;
  const regime=Math.abs(rateSum-.5)<1e-9?'se aproxima a una constante positiva':rateSum>.5?'tiende a cero':'crece';
  return <Widget layout="bottom" hint="Cambia las dos tasas y el tamaño de muestra. Compara el sesgo con la escala de error de muestreo."
    onReset={()=>{setRateOutcome(.25);setRatePropensity(.25);setLogN(4);}}
    controls={<><Slider label="Exponente a del error de resultado" min={0} max={.6} step={.05} value={rateOutcome} onChange={setRateOutcome}/><Slider label="Exponente b del error de propensity" min={0} max={.6} step={.05} value={ratePropensity} onChange={setRatePropensity}/><Slider label="log₁₀ del tamaño n" min={2} max={6} step={.25} value={logN} onChange={setLogN}/></>}
    readouts={<><Readout label="Sesgo AIPW poblacional" value={num(bias,8)} emphasis/><Readout label="Escala 1/√n" value={num(scale,5)}/><Readout label="|Sesgo| × √n" value={num(Math.abs(bias)/scale,4)}/></>}>
    <p style={paragraph}>La altura es el sesgo poblacional exacto de AIPW. El punto marca los errores seleccionados; la retícula incluye errores de ambos signos. α crece hacia la derecha inferior y γ hacia la izquierda inferior. El tamaño n solo determina la trayectoria de esos errores, no genera muestras.</p>
    <div ref={ref} style={{width:'100%'}}><svg width="100%" height="300" viewBox={'0 0 '+width+' 300'} role="img" aria-label="Superficie tridimensional del sesgo de AIPW según los errores de los dos modelos">
      {mesh.slice(0,-1).flatMap((row,i)=>row.slice(0,-1).map((p,j)=>{
        const q=mesh[i+1][j],r=mesh[i+1][j+1],s=mesh[i][j+1],center=productBias((p.a+r.a)/2,(p.g+r.g)/2);
        return <polygon key={i+'-'+j} points={[p,q,r,s].map(v=>point(v.a,v.g)).join(' ')} fill={center>=0?'var(--viz-1)':'var(--viz-2)'} fillOpacity=".27" stroke="var(--line)" strokeWidth=".55"/>;
      }))}
      {mesh.map((row,i)=><polyline key={'a'+i} points={row.map(p=>point(p.a,p.g)).join(' ')} fill="none" stroke="var(--ink-2)" strokeOpacity=".48" strokeWidth=".65"/>)}
      {mesh[0].map((_,j)=><polyline key={'g'+j} points={mesh.map(row=>point(row[j].a,row[j].g)).join(' ')} fill="none" stroke="var(--ink-2)" strokeOpacity=".48" strokeWidth=".65"/>)}
      <circle cx={r2(pos[0])} cy={r2(pos[1])} r="5.5" fill="var(--surface)" stroke="var(--ink)" strokeWidth="2"/>
      <text x="8" y="264" fill="var(--ink-2)" fontSize="11">α: error de resultado</text>
      <text x="8" y="283" fill="var(--ink-2)" fontSize="11">γ: error de propensity</text>
      <text x={width-8} y="264" textAnchor="end" fill="var(--ink-2)" fontSize="11">α ∈ [−0,08; 0,08]</text>
      <text x={width-8} y="283" textAnchor="end" fill="var(--ink-2)" fontSize="11">γ ∈ [−0,10; 0,10]</text>
    </svg></div>
    <Legend items={[{label:'Sesgo positivo',color:'var(--viz-1)'},{label:'Sesgo negativo',color:'var(--viz-2)'},{label:'Estado seleccionado',color:'var(--ink)',kind:'dot'}]}/>
    <p style={paragraph}>Ahora n ≈ {Math.round(n).toLocaleString('es-ES')}, α = {num(alpha,5)} y γ = {num(gamma,5)}. En esta trayectoria concreta, |sesgo|√n {regime} cuando n crece. Con a=b=0,25, el producto es del orden de n⁻¹ᐟ² y el cociente no desaparece.</p>
    <p style={paragraph}>Modelo: P(X=1)=0,4; e(X)=(0,25; 0,75), μ₀(X)=(0,10; 0,50) y μ₁(X)=(0,55; 0,85). Las perturbaciones son ẽ=e+γ(1,−1), m̃₀=μ₀+α(1,−1) y m̃₁=μ₁+α(1,1). Los errores siguen α=0,08(n/100)⁻ᵃ y γ=0,10(n/100)⁻ᵇ.</p>
    <p style={paragraph}>El sesgo se calcula por la identidad E[(ẽ−e)·((m̃₁−μ₁)/ẽ+(m̃₀−μ₀)/(1−ẽ))]. La doble robustez anula el sesgo si cualquiera de los errores es cero; para inferencia centrada una condición suficiente habitual, junto con otras hipótesis, es que el producto de sus normas sea o(n⁻¹ᐟ²). Puede haber cancelaciones particulares. La superficie no calcula cobertura ni errores de modelos ajustados.</p>
  </Widget>;
}
