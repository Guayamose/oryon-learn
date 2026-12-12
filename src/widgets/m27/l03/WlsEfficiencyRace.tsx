import { useMemo, useState } from 'react';
import { LineChart, Readout, Segmented, Slider, Widget, num, pct, rng } from '@/widgets/kit';
import { quadraticTarget, simulateWLS } from './wls-model.mjs';

const REPEATS=1800;
const labels=['OLS','WLS correcto','WLS supuesto','FGLS'];
const colors=['var(--viz-1)','var(--viz-2)','var(--viz-3)','var(--viz-4)'];

/** Misma muestra para los cuatro estimadores; el modelo lineal tiene pendiente verdadera 1. */
export default function WlsEfficiencyRace({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const displayLabels = english ? ['OLS', 'Correct WLS', 'Assumed WLS', 'FGLS'] : labels;
  const [n,setN]=useState('80');
  const [gamma,setGamma]=useState(1.5);
  const [assumed,setAssumed]=useState(-1.5);
  const [seed,setSeed]=useState(1);
  const [visible,setVisible]=useState('all');
  const result=useMemo(()=>simulateWLS({n:Number(n),gamma,assumed,repetitions:REPEATS,seed:270300+seed,rng}),[n,gamma,assumed,seed]);
  const targets=useMemo(()=>[quadraticTarget(0),quadraticTarget(gamma),quadraticTarget(assumed)],[gamma,assumed]);
  const series=result.rows.map((row,i)=>({name:displayLabels[i],points:row.points.map(([x,y]): [number,number]=>[x,y]),color:colors[i]}));
  const densities=series.flatMap(s=>s.points.map(([,y])=>y));
  const yDomain: [number,number]=[Math.min(...densities),Math.max(...densities)];
  return <Widget layout="bottom" hint={english ? "Compare estimators with correct, assumed and estimated weights on the same samples." : "Compara el estimador con pesos correctos, pesos supuestos y pesos estimados sobre las mismas muestras."}
    onReset={()=>{setN('80');setGamma(1.5);setAssumed(-1.5);setSeed(1);setVisible('all');}}
    controls={<>
      <Segmented label={english ? "Observations per sample" : "Observaciones por muestra"} value={n} onChange={setN} options={['30','80','200'].map(value=>({value,label:value}))} />
      <Slider label={english ? "True variance: γ" : "Varianza verdadera: γ"} min={0} max={2} step={.25} value={gamma} onChange={setGamma} />
      <Slider label={english ? "Assumed variance: a" : "Varianza supuesta: a"} min={-2} max={2} step={.25} value={assumed} onChange={setAssumed} />
      <Slider label={english ? "Seed" : "Semilla"} min={1} max={5} step={1} value={seed} onChange={setSeed} />
      <Segmented label={english ? "Displayed curve" : "Curva mostrada"} value={visible} onChange={setVisible} options={[{value:'all',label:english ? 'All' : 'Todas'},...displayLabels.map((label,i)=>({value:String(i),label}))]} />
    </>}
    readouts={<>
      <Readout label={english ? "Linear estimand of all" : "Estimando lineal de todos"} value="1" />
      <Readout label={english ? "Mean γ estimated by FGLS" : "Media de γ estimado por FGLS"} value={num(result.gammaMean,2)} />
      <Readout label={english ? "Clipped FGLS fits" : "Ajustes FGLS truncados"} value={`${result.clipped} ${english ? "of" : "de"} ${REPEATS}`} />
    </>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{english ? <> Simulate {REPEATS} paired samples: X uniform on [−1,1], Y=1+X+u and u=exp(γX/2)ε, with independent normal ε. The true population slope is 1. Curves connect histogram-bin centers and share a scale.</> : <> Se simulan {REPEATS} muestras emparejadas: X uniforme en [−1,1], Y=1+X+u y u=exp(γX/2)ε, con ε normal independiente. La pendiente poblacional verdadera es 1. Las curvas unen los centros de los intervalos del histograma y usan la misma escala.</>}</p>
    <LineChart series={visible==='all' ? series : [series[Number(visible)]]} x={{label:english ? 'Estimated slope' : 'Pendiente estimada',domain:[result.limits[0],result.limits[1]]}} y={{label:english ? 'Empirical density' : 'Densidad empírica',domain:yDomain}} marker={1} height={230} hover={false} endDots={false} />
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{english ? <> Estimates outside the displayed interval [−0.5, 2.5], in the fixed order OLS, correct WLS, assumed WLS, FGLS: {result.rows.map((r: {outside:number})=>r.outside).join(', ')}. Density retains all {REPEATS} samples in its denominator.</> : <> Estimaciones fuera del intervalo dibujado [−0,5; 2,5], en el orden fijo OLS, WLS correcto, WLS supuesto, FGLS: {result.rows.map((r: {outside:number})=>r.outside).join(', ')}. La densidad conserva el denominador de las {REPEATS} muestras.</>}</p>
    <div style={{display:'grid',gap:'0.7rem'}} aria-label={english ? "Simulation results by method" : "Resultados de las simulaciones por método"}>
      {result.rows.map((row: {mean:number;mse:number;classic:number;robust:number},i: number)=><div key={labels[i]} style={{borderLeft:`3px solid ${colors[i]}`,paddingLeft:'0.65rem',fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>
        <strong style={{color:'var(--ink)'}}>{displayLabels[i]}</strong>: {english ? 'mean' : 'media'} {num(row.mean,3)}, {english ? 'MSE' : 'ECM'} {num(row.mse,4)}; {english ? 'conventional coverage' : 'cobertura convencional'} {pct(row.classic,1)}, HC3 {pct(row.robust,1)}.
      </div>)}
    </div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{english ? <> Monte Carlo uncertainty in each coverage is at most approximately ±{num(1.96*50/Math.sqrt(REPEATS),1)} percentage points at 95%. Intervals use the normal quantile; finite-sample HC3 coverage is not guaranteed either and depends on sample size.</> : <> La incertidumbre Monte Carlo de cada cobertura es como máximo ±{num(1.96*50/Math.sqrt(REPEATS),1)} puntos porcentuales aproximadamente al 95 %. Los intervalos usan cuantil normal; la cobertura finita de HC3 tampoco está garantizada y depende del tamaño de muestra.</>}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{english ? "Correct WLS uses weights exp(−γX); assumed WLS uses exp(−aX). FGLS estimates a by regressing log(û²) on a constant and X from OLS; residual squares below 10⁻¹² are floored there, and the estimated exponent is clipped to [−2.5, 2.5]. Conventional error assumes variance proportional to inverse weights; HC3 uses the weighted sandwich. FGLS readings approximate estimated weights as given." : <> WLS correcto usa pesos exp(−γX); WLS supuesto usa exp(−aX). FGLS estima a mediante la regresión de log(û²) sobre constante y X a partir de OLS; sustituye los cuadrados residuales inferiores a 10⁻¹² por ese umbral y limita el exponente estimado a [−2,5; 2,5]. El error convencional presupone varianza proporcional a la inversa de los pesos; HC3 usa el sándwich ponderado. En FGLS estas lecturas son aproximaciones que tratan los pesos estimados como dados.</>}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{english ? "With a correct linear mean and exogeneity, these positive deterministic weights retain the same estimand; FGLS also requires first-stage regularity. Incorrect weights can raise MSE and conventional coverage can fail, but no finite comparison has a guaranteed winner." : <> Con media lineal correcta y exogeneidad, estos pesos positivos deterministas mantienen el mismo estimando; FGLS requiere además regularidad de su primera etapa. Un peso erróneo puede aumentar el ECM y la cobertura convencional puede fallar, pero ninguna comparación finita tiene un ganador garantizado.</>}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{english ? <> If the question changes and the true mean is m(x)=x², projection slope depends on weighting: OLS {num(targets[0],3)}, correct weights {num(targets[1],3)}, and assumed weights {num(targets[2],3)}. These are numerically integrated population projections for uniform X, not results from the preceding linear simulations.</> : <> Si cambia la pregunta y la media real es m(x)=x², la pendiente de proyección depende de la ponderación: OLS {num(targets[0],3)}, pesos correctos {num(targets[1],3)} y pesos supuestos {num(targets[2],3)}. Son proyecciones poblacionales integradas numéricamente para X uniforme, no resultados de las simulaciones lineales anteriores.</>}</p>
  </Widget>;
}
