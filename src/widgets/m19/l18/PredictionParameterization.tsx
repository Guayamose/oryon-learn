import { useEffect, useState } from 'react';
import { Arrow, Legend, Plot, PointMark, Slider, Widget, num, type Vec2 } from '@/widgets/kit';

export default function PredictionParameterization(){
  const [step,setStep]=useState(50),[x0,setX0]=useState(1),[epsilon,setEpsilon]=useState(.6),[error,setError]=useState(.2),[mounted,setMounted]=useState(false);
  useEffect(()=>setMounted(true),[]);
  const theta=Math.PI*step/200, a=step===100?0:Math.cos(theta), sigma=step===0?0:Math.sin(theta);
  const z=a*x0+sigma*epsilon,v=a*epsilon-sigma*x0,estE=epsilon+error;
  const xEst=a>0?(z-sigma*estE)/a:null, vEst=a>0?(estE-sigma*z)/a:null;
  return <Widget layout="bottom" hint="Mueve el ruido y compara la rotación de los objetivos y la propagación del mismo error." onReset={()=>{setStep(50);setX0(1);setEpsilon(.6);setError(.2)}} controls={<><Slider label="Nivel de ruido" value={step} min={0} max={100} step={1} onChange={setStep}/><Slider label="Valor x₀" value={x0} min={-2} max={2} step={.1} onChange={setX0}/><Slider label="Valor ε" value={epsilon} min={-2} max={2} step={.1} onChange={setEpsilon}/><Slider label="Error δ en ε̂" value={error} min={-.5} max={.5} step={.05} onChange={setError}/></>} readouts={<><div><span style={{color:'var(--ink-2)'}}>Estado z</span><br/><strong>{num(z,3)}</strong></div><div><span style={{color:'var(--ink-2)'}}>Objetivo v</span><br/><strong>{num(v,3)}</strong></div><div><span style={{color:'var(--ink-2)'}}>Error en x̂₀</span><br/><strong>{xEst===null?'No definido':num(xEst-x0,3)}</strong></div><div><span style={{color:'var(--ink-2)'}}>Error en v̂</span><br/><strong>{vEst===null?'No definido':num(vEst-v,3)}</strong></div></>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 .5rem'}}>Las flechas son coeficientes en la base (x₀, ε); su producto escalar con el punto da cada objetivo.</p>
    <div style={{maxWidth:480,margin:'0 auto'}}>{mounted?<Plot x={[-2.4,2.4]} y={[-2.4,2.4]} height={340} equal xLabel="coeficiente de x₀" yLabel="coeficiente de ε" ariaLabel="Vectores de los objetivos y punto de datos">
      <Arrow from={[0,0]} to={[1,0]} color="var(--viz-1)" width={2}/><Arrow from={[0,0]} to={[0,1]} color="var(--viz-2)" width={2}/><Arrow from={[0,0]} to={[-sigma,a]} color="var(--viz-3)" width={3}/><Arrow from={[0,0]} to={[a,sigma]} color="var(--viz-4)" width={2}/><PointMark at={[x0,epsilon] as Vec2} color="var(--ink)" r={4}/>
    </Plot>:<div style={{height:340}}/>}</div>
    <Legend items={[{label:'Objetivo x₀',color:'var(--viz-1)',kind:'line'},{label:'Objetivo ε',color:'var(--viz-2)',kind:'line'},{label:'Objetivo v',color:'var(--viz-3)',kind:'line'},{label:'Estado z',color:'var(--viz-4)',kind:'line'},{label:'Par (x₀, ε)',color:'var(--ink)'}]}/>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.6rem 0 0'}}>Modelo explícito VP: a = cos(πu/2), σ = sin(πu/2), z = ax₀ + σε, v = aε − σx₀, u = nivel/100. Es una rotación: x₀ = az − σv y ε = σz + av. En los extremos, v pasa de ε a −x₀. La parametrización procede de <a href="https://arxiv.org/abs/2202.00512">Salimans y Ho, sección 4</a>.</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>Para un único error elegido δ en ε̂, con el mismo z: Δx₀ = −(σ/a)δ y Δv = δ/a. Si δ fuese aleatorio con varianza 1, las varianzas inducidas serían {a>0?`${num((sigma/a)**2,3)} para x̂₀ y ${num(1/a**2,3)} para v̂`:'indefinidas por conversión desde ε'}. No son varianzas medidas ni tres modelos entrenados. En a = 0 estas conversiones desde ε no están definidas; predecir v directamente y recuperar x₀ = az − σv sí sigue siendo válido.</p>
  </Widget>;
}
