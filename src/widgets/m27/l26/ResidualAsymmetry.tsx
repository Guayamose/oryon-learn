import { useMemo } from 'react';
import { useState } from 'react';
import { Readout, Slider, Widget, num, pct, r2 } from '@/widgets/kit';
import { residualData, residualHSIC } from './ResidualEngine';

function Cloud({ title, points, xLabel, yLabel, color, en }: {
  title: string; points: [number,number][]; xLabel: string; yLabel: string; color: string; en: boolean;
}) {
  const xMax = Math.max(...points.map(p=>Math.abs(p[0])),.1)*1.08;
  const yMax = Math.max(...points.map(p=>Math.abs(p[1])),.1)*1.08;
  const sx = (x: number) => 43+(x+xMax)/(2*xMax)*235;
  const sy = (y: number) => 178-(y+yMax)/(2*yMax)*160;
  return <div style={{minWidth:0}}>
    <div style={{color:'var(--ink)',fontSize:'var(--text-sm)',fontWeight:650,marginBottom:'.25rem'}}>{title}</div>
    <svg width="100%" viewBox="0 0 300 213" role="img" aria-label={`${title}: ${yLabel} ${en ? "versus" : "frente a"} ${xLabel}`}>
      <line x1="43" x2="278" y1={r2(sy(0))} y2={r2(sy(0))} stroke="var(--viz-grid)" />
      <line x1={r2(sx(0))} x2={r2(sx(0))} y1="18" y2="178" stroke="var(--viz-grid)" />
      <line x1="43" x2="278" y1="178" y2="178" stroke="var(--viz-axis)" />
      <line x1="43" x2="43" y1="18" y2="178" stroke="var(--viz-axis)" />
      {[-1,0,1].map(v=><g key={v}>
        <text x={r2(sx(v*xMax))} y="193" textAnchor="middle" fill="var(--viz-text)" fontSize="9">{num(v*xMax,1)}</text>
        <text x="38" y={r2(sy(v*yMax)+3)} textAnchor="end" fill="var(--viz-text)" fontSize="9">{num(v*yMax,1)}</text>
      </g>)}
      {points.map(([x,y],i)=><circle key={i} cx={r2(sx(x))} cy={r2(sy(y))} r="2.1" fill={color} fillOpacity="0.8" />)}
      <text x="278" y="209" textAnchor="end" fill="var(--viz-text)" fontSize="10">{xLabel}</text>
      <text x="5" y="11" fill="var(--viz-text)" fontSize="10">{yLabel}</text>
    </svg>
  </div>;
}

export default function ResidualAsymmetry({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mix,setMix] = useState(0);
  const result = useMemo(()=>{
    const sample=residualData(mix), points=sample.points;
    return {...sample,
      forward:residualHSIC(points.map(p=>p.x),points.map(p=>p.forward)),
      reverse:residualHSIC(points.map(p=>p.y),points.map(p=>p.reverse))};
  },[mix]);
  const textStyle={color:'var(--ink-2)',fontSize:'var(--text-sm)',lineHeight:1.5};
  return <Widget locale={locale} layout="bottom" onReset={()=>setMix(0)}
    hint={en ? "Move the mixture toward the Gaussian endpoint and compare the two residual clouds." : "Desplaza la mezcla hacia el extremo gaussiano y compara las dos nubes de residuos."}
    controls={<div style={{gridColumn:'1 / -1',maxWidth:'480px',width:'100%'}}>
      <Slider label={en ? "Gaussian variance fraction" : "Proporción de varianza gaussiana"} value={mix} min={0} max={1} step={0.05} onChange={setMix} format={v=>pct(v,0)} />
    </div>}
    readouts={<>
      <Readout label={en ? "Slope Y on X" : "Pendiente Y sobre X"} value={num(result.slopeForward,3)} />
      <Readout label={en ? "Slope X on Y" : "Pendiente X sobre Y"} value={num(result.slopeReverse,3)} />
      <Readout label={en ? "Forward HSIC" : "HSIC directo"} value={num(result.forward,5)} color="var(--viz-2)" />
      <Readout label={en ? "Reverse HSIC" : "HSIC inverso"} value={num(result.reverse,5)} color="var(--viz-3)" />
    </>}>
    <p style={textStyle}>{en ? "We generate 350 points with Y = 1.3X + ε, where X and ε are independent. Each combines an independent unit-variance uniform and standard normal: √(1−λ)U + √λG. Seed 2726 retains the same draws as λ changes; at λ=1 both components are exactly Gaussian in the model." : "Generamos 350 puntos con Y = 1,3X + ε, donde X y ε son independientes. Cada uno combina un uniforme de varianza uno y un normal estándar independientes: √(1−λ)U + √λG. La semilla 2726 mantiene los mismos sorteos al cambiar λ; en λ=1 ambos componentes son exactamente gaussianos en el modelo."}</p>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit, minmax(min(100%, 235px), 1fr))',gap:'1rem'}}>
      <Cloud en={en} title={en ? "Observed data" : "Datos observados"} points={result.points.map(p=>[p.x,p.y])} xLabel="X" yLabel="Y" color="var(--viz-1)" />
      <Cloud en={en} title={en ? "Y fitted on X" : "Y ajustada sobre X"} points={result.points.map(p=>[p.x,p.forward])} xLabel="X" yLabel={en ? "Y residual" : "residuo Y"} color="var(--viz-2)" />
      <Cloud en={en} title={en ? "X fitted on Y" : "X ajustada sobre Y"} points={result.points.map(p=>[p.y,p.reverse])} xLabel="Y" yLabel={en ? "X residual" : "residuo X"} color="var(--viz-3)" />
    </div>
    <p style={textStyle}>{en ? "Each linear fit includes an intercept and uses the same points as the figure. OLS makes each residual uncorrelated with its regressor in this sample, but that does not imply independence: in the uniform case, the reverse cloud’s shape can reveal nonlinear dependence." : "Cada ajuste lineal incluye intercepto y usa los mismos puntos que la figura. OLS hace que cada residuo sea incorrelado con su regresor en esta muestra, pero eso no implica independencia: en el caso uniforme, la forma de la nube inversa puede revelar dependencia no lineal."}</p>
    <p style={textStyle}>{en ? "HSIC is a sample dependence measure with a Gaussian kernel and median-based bandwidth; here it is neither a probability nor a test. Its values do not prove independence or causal direction. At the population Gaussian endpoint, regressions with independent noise exist in both directions; in a finite sample both readouts still fluctuate." : "HSIC es una medida muestral de dependencia con kernel gaussiano y ancho basado en la mediana; no es una probabilidad ni un test aquí. Sus valores no prueban independencia o dirección causal. En el extremo gaussiano poblacional existen regresiones con ruido independiente en ambos sentidos; en una muestra finita las dos lecturas siguen fluctuando."}</p>
  </Widget>;
}
