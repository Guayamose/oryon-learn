import { useEffect, useState } from 'react';
import { FunctionGraph, Legend, Plot, Slider, Widget, num } from '@/widgets/kit';

const gaussian=(x:number,m:number,s:number)=>Math.exp(-(((x-m)/s)**2)/2)/(s*Math.sqrt(2*Math.PI));
function densityT(t:number,m:number,s:number){if(t<=0||t>=1)return 0;const z=Math.log(t/(1-t));return gaussian(z,m,s)/(t*(1-t));}

export default function TimestepDensityShift(){
  const [mu,setMu]=useState(0),[sigma,setSigma]=useState(1),[ratio,setRatio]=useState(1),[mounted,setMounted]=useState(false);
  useEffect(()=>setMounted(true),[]);
  const shifted=mu+Math.log(ratio), ymax=1.1*Math.max(...Array.from({length:999},(_,i)=>densityT((i+1)/1000,shifted,sigma))), lmax=1.1/(2*sigma*Math.sqrt(2*Math.PI));
  return <Widget layout="bottom" hint="Cambia la distribución de tiempos y compara su densidad en t con la densidad en log SNR." onReset={()=>{setMu(0);setSigma(1);setRatio(1);}} controls={<>
    <Slider label="Media μ del logit" value={mu} min={-2} max={2} step={.1} onChange={setMu}/>
    <Slider label="Desviación σ del logit" value={sigma} min={.3} max={1.5} step={.1} onChange={setSigma}/>
    <Slider label="Factor de desplazamiento r" value={ratio} min={.25} max={4} step={.05} onChange={setRatio}/>
  </>} readouts={<>
    <div><span style={{color:'var(--ink-2)'}}>Media logit final</span><br/><strong>{num(shifted,3)}</strong></div>
    <div><span style={{color:'var(--ink-2)'}}>Mediana de t</span><br/><strong>{num(1/(1+Math.exp(-shifted)),3)}</strong></div>
    <div><span style={{color:'var(--ink-2)'}}>Media log SNR</span><br/><strong>{num(2*shifted,3)}</strong></div>
  </>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 .5rem'}}>Con peso unitario de la pérdida, la densidad de muestreo determina cuánto contribuye cada región. Ambas curvas representan la misma ley en coordenadas diferentes.</p>
    {mounted?<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,290px),1fr))',gap:'.75rem'}}>
      <Plot x={[0,1]} y={[0,ymax]} equal={false} height={260} margin={{left:46,bottom:28,top:12,right:12}} xLabel="t" yLabel="densidad" ariaLabel="Densidad logit normal de t">
        <FunctionGraph f={t=>densityT(t,shifted,sigma)} domain={[.001,.999]} samples={800} color="var(--viz-1)" width={2.5}/>
      </Plot>
      <Plot x={[-12,12]} y={[0,lmax]} equal={false} height={260} margin={{left:46,bottom:28,top:12,right:12}} xLabel="log SNR" yLabel="peso" ariaLabel="Densidad efectiva en log SNR">
        <FunctionGraph f={lambda=>gaussian(lambda,2*shifted,2*sigma)} color="var(--viz-2)" width={2.5}/>
      </Plot>
    </div>:<div style={{height:270}}/>}
    <div style={{marginTop:'.65rem'}}><Legend items={[{label:'Densidad de t',color:'var(--viz-1)',kind:'line'},{label:'Densidad por unidad de log SNR',color:'var(--viz-2)',kind:'line'}]}/></div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.6rem 0 0'}}>Sea U ~ N(μ, σ²), t = sigmoid(U) y t′ = rt/[1 + (r − 1)t] = sigmoid(U + log r). Aquí el tiempo crece de ruido a datos y usamos α = t′, σₜ = 1 − t′. Por tanto λ = log(α²/σₜ²) = 2 logit(t′), y su densidad es N(2(μ + log r), (2σ)²). La gráfica en λ solo muestra [−12, 12]; puede haber masa fuera. Los extremos t′ = 0 y 1 se entienden por límite.</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>El factor r es una transformación explícita de las probabilidades relativas, que puede emplearse para estudiar un desplazamiento asociado a la resolución; no es una ley universal de escala ni se identifica automáticamente con una dimensión de imagen. Si cambias la convención de tiempo, se invierte la dirección del desplazamiento. Con otro peso de pérdida o parametrización hay que incluir su factor, de modo que esta densidad no equivale por sí sola a una comparación universal de objetivos. Véase <a href="https://proceedings.mlr.press/v235/esser24a.html">Esser y colaboradores, 2024</a>.</p>
  </Widget>;
}
