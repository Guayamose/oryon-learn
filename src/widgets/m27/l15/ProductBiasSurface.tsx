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

export default function ProductBiasSurface({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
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
  const regime=Math.abs(rateSum-.5)<1e-9?(en ? 'approaches a positive constant' : 'se aproxima a una constante positiva'):rateSum>.5?(en ? 'tends to zero' : 'tiende a cero'):(en ? 'grows' : 'crece');
  return <Widget locale={locale} layout="bottom" hint={en ? "Change both rates and sample size. Compare bias with the sampling-error scale." : "Cambia las dos tasas y el tamaño de muestra. Compara el sesgo con la escala de error de muestreo."}
    onReset={()=>{setRateOutcome(.25);setRatePropensity(.25);setLogN(4);}}
    controls={<><Slider label={en ? "Exponent a of outcome error" : "Exponente a del error de resultado"} min={0} max={.6} step={.05} value={rateOutcome} onChange={setRateOutcome}/><Slider label={en ? "Exponent b of propensity error" : "Exponente b del error de propensity"} min={0} max={.6} step={.05} value={ratePropensity} onChange={setRatePropensity}/><Slider label={en ? "log₁₀ of sample size n" : "log₁₀ del tamaño n"} min={2} max={6} step={.25} value={logN} onChange={setLogN}/></>}
    readouts={<><Readout label={en ? "Population AIPW bias" : "Sesgo AIPW poblacional"} value={num(bias,8)} emphasis/><Readout label={en ? "Scale 1/√n" : "Escala 1/√n"} value={num(scale,5)}/><Readout label={en ? "|Bias| × √n" : "|Sesgo| × √n"} value={num(Math.abs(bias)/scale,4)}/></>}>
    <p style={paragraph}>{en ? "Height is the exact population bias of AIPW. The point marks selected errors; the grid includes errors of both signs. α increases toward the lower right and γ toward the lower left. Sample size n only determines the path of these errors; it does not generate samples." : "La altura es el sesgo poblacional exacto de AIPW. El punto marca los errores seleccionados; la retícula incluye errores de ambos signos. α crece hacia la derecha inferior y γ hacia la izquierda inferior. El tamaño n solo determina la trayectoria de esos errores, no genera muestras."}</p>
    <div ref={ref} style={{width:'100%'}}><svg width="100%" height="300" viewBox={'0 0 '+width+' 300'} role="img" aria-label={en ? "Three-dimensional AIPW bias surface versus the two model errors" : "Superficie tridimensional del sesgo de AIPW según los errores de los dos modelos"}>
      {mesh.slice(0,-1).flatMap((row,i)=>row.slice(0,-1).map((p,j)=>{
        const q=mesh[i+1][j],r=mesh[i+1][j+1],s=mesh[i][j+1],center=productBias((p.a+r.a)/2,(p.g+r.g)/2);
        return <polygon key={i+'-'+j} points={[p,q,r,s].map(v=>point(v.a,v.g)).join(' ')} fill={center>=0?'var(--viz-1)':'var(--viz-2)'} fillOpacity=".27" stroke="var(--line)" strokeWidth=".55"/>;
      }))}
      {mesh.map((row,i)=><polyline key={'a'+i} points={row.map(p=>point(p.a,p.g)).join(' ')} fill="none" stroke="var(--ink-2)" strokeOpacity=".48" strokeWidth=".65"/>)}
      {mesh[0].map((_,j)=><polyline key={'g'+j} points={mesh.map(row=>point(row[j].a,row[j].g)).join(' ')} fill="none" stroke="var(--ink-2)" strokeOpacity=".48" strokeWidth=".65"/>)}
      <circle cx={r2(pos[0])} cy={r2(pos[1])} r="5.5" fill="var(--surface)" stroke="var(--ink)" strokeWidth="2"/>
      <text x="8" y="264" fill="var(--ink-2)" fontSize="11">{en ? "α: outcome error" : "α: error de resultado"}</text>
      <text x="8" y="283" fill="var(--ink-2)" fontSize="11">{en ? "γ: propensity error" : "γ: error de propensity"}</text>
      <text x={width-8} y="264" textAnchor="end" fill="var(--ink-2)" fontSize="11">{en ? "α ∈ [−0.08; 0.08]" : "α ∈ [−0,08; 0,08]"}</text>
      <text x={width-8} y="283" textAnchor="end" fill="var(--ink-2)" fontSize="11">{en ? "γ ∈ [−0.10; 0.10]" : "γ ∈ [−0,10; 0,10]"}</text>
    </svg></div>
    <Legend items={[{label:(en ? 'Positive bias' : 'Sesgo positivo'),color:'var(--viz-1)'},{label:(en ? 'Negative bias' : 'Sesgo negativo'),color:'var(--viz-2)'},{label:(en ? 'Selected state' : 'Estado seleccionado'),color:'var(--ink)',kind:'dot'}]}/>
    <p style={paragraph}>{en ? <>Now n ≈ {Math.round(n).toLocaleString('en-US')}, α = {num(alpha,5)} and γ = {num(gamma,5)}. Along this particular path, |bias|√n {regime} as n grows. With a=b=0.25, the product is of order n⁻¹ᐟ² and the ratio does not vanish.</> : <>Ahora n ≈ {Math.round(n).toLocaleString('es-ES')}, α = {num(alpha,5)} y γ = {num(gamma,5)}. En esta trayectoria concreta, |sesgo|√n {regime} cuando n crece. Con a=b=0,25, el producto es del orden de n⁻¹ᐟ² y el cociente no desaparece.</>}</p>
    <p style={paragraph}>{en ? "Model: P(X=1)=0.4; e(X)=(0.25; 0.75), μ₀(X)=(0.10; 0.50) and μ₁(X)=(0.55; 0.85). Perturbations are ẽ=e+γ(1,−1), m̃₀=μ₀+α(1,−1) and m̃₁=μ₁+α(1,1). Errors follow α=0.08(n/100)⁻ᵃ and γ=0.10(n/100)⁻ᵇ." : "Modelo: P(X=1)=0,4; e(X)=(0,25; 0,75), μ₀(X)=(0,10; 0,50) y μ₁(X)=(0,55; 0,85). Las perturbaciones son ẽ=e+γ(1,−1), m̃₀=μ₀+α(1,−1) y m̃₁=μ₁+α(1,1). Los errores siguen α=0,08(n/100)⁻ᵃ y γ=0,10(n/100)⁻ᵇ."}</p>
    <p style={paragraph}>{en ? "Bias is calculated using E[(ẽ−e)·((m̃₁−μ₁)/ẽ+(m̃₀−μ₀)/(1−ẽ))]. Double robustness eliminates bias if either error is zero; for centered inference a common sufficient condition, along with other assumptions, is that the product of their norms is o(n⁻¹ᐟ²). Particular cancellations can occur. The surface does not calculate coverage or errors of fitted models." : "El sesgo se calcula por la identidad E[(ẽ−e)·((m̃₁−μ₁)/ẽ+(m̃₀−μ₀)/(1−ẽ))]. La doble robustez anula el sesgo si cualquiera de los errores es cero; para inferencia centrada una condición suficiente habitual, junto con otras hipótesis, es que el producto de sus normas sea o(n⁻¹ᐟ²). Puede haber cancelaciones particulares. La superficie no calcula cobertura ni errores de modelos ajustados."}</p>
  </Widget>;
}
