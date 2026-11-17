import { useMemo, useState } from 'react';
import { LineChart, Readout, Segmented, Slider, Widget, num, pct, rng } from '@/widgets/kit';
import { quadraticTarget, simulateWLS } from './wls-model.mjs';

const REPEATS=1800;
const labels=['OLS','WLS correcto','WLS supuesto','FGLS'];
const colors=['var(--viz-1)','var(--viz-2)','var(--viz-3)','var(--viz-4)'];

/** Misma muestra para los cuatro estimadores; el modelo lineal tiene pendiente verdadera 1. */
export default function WlsEfficiencyRace() {
  const [n,setN]=useState('80');
  const [gamma,setGamma]=useState(1.5);
  const [assumed,setAssumed]=useState(-1.5);
  const [seed,setSeed]=useState(1);
  const result=useMemo(()=>simulateWLS({n:Number(n),gamma,assumed,repetitions:REPEATS,seed:270300+seed,rng}),[n,gamma,assumed,seed]);
  const targets=useMemo(()=>[quadraticTarget(0),quadraticTarget(gamma),quadraticTarget(assumed)],[gamma,assumed]);
  const series=result.rows.map((row,i)=>({name:labels[i],points:row.points.map(([x,y]): [number,number]=>[x,y]),color:colors[i]}));
  return <Widget layout="bottom" hint="Compara el estimador con pesos correctos, pesos supuestos y pesos estimados sobre las mismas muestras."
    onReset={()=>{setN('80');setGamma(1.5);setAssumed(-1.5);setSeed(1);}}
    controls={<>
      <Segmented label="Observaciones por muestra" value={n} onChange={setN} options={['30','80','200'].map(value=>({value,label:value}))} />
      <Slider label="Varianza verdadera: γ" min={0} max={2} step={.25} value={gamma} onChange={setGamma} />
      <Slider label="Varianza supuesta: a" min={-2} max={2} step={.25} value={assumed} onChange={setAssumed} />
      <Slider label="Semilla" min={1} max={5} step={1} value={seed} onChange={setSeed} />
    </>}
    readouts={<>
      <Readout label="Estimando lineal de todos" value="1" />
      <Readout label="Media de γ estimado por FGLS" value={num(result.gammaMean,2)} />
      <Readout label="Ajustes FGLS truncados" value={`${result.clipped} de ${REPEATS}`} />
    </>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Se simulan {REPEATS} muestras emparejadas: X uniforme en [−1,1], Y=1+X+u y u=exp(γX/2)ε, con ε normal independiente. La pendiente poblacional verdadera es 1. Las curvas unen los centros de los intervalos del histograma y usan la misma escala.</p>
    <LineChart series={series} x={{label:'Pendiente estimada',domain:[result.limits[0],result.limits[1]]}} y={{label:'Densidad empírica'}} marker={1} height={230} hover={false} endDots={false} />
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Estimaciones fuera del intervalo dibujado [−0,5; 2,5], en el orden de la leyenda: {result.rows.map((r: {outside:number})=>r.outside).join(', ')}. La densidad conserva el denominador de las {REPEATS} muestras.</p>
    <div style={{display:'grid',gap:'0.7rem'}} aria-label="Resultados de las simulaciones por método">
      {result.rows.map((row: {mean:number;mse:number;classic:number;robust:number},i: number)=><div key={labels[i]} style={{borderLeft:`3px solid ${colors[i]}`,paddingLeft:'0.65rem',fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>
        <strong style={{color:'var(--ink)'}}>{labels[i]}</strong>: media {num(row.mean,3)}, ECM {num(row.mse,4)}; cobertura convencional {pct(row.classic,1)}, HC3 {pct(row.robust,1)}.
      </div>)}
    </div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>La incertidumbre Monte Carlo de cada cobertura es como máximo ±{num(1.96*50/Math.sqrt(REPEATS),1)} puntos porcentuales aproximadamente al 95 %. Los intervalos usan cuantil normal; la cobertura finita de HC3 tampoco está garantizada y depende del tamaño de muestra.</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>WLS correcto usa pesos exp(−γX); WLS supuesto usa exp(−aX). FGLS estima a mediante la regresión de log(û²) sobre constante y X a partir de OLS; sustituye los cuadrados residuales inferiores a 10⁻¹² por ese umbral y limita el exponente estimado a [−2,5; 2,5]. El error convencional presupone varianza proporcional a la inversa de los pesos; HC3 usa el sándwich ponderado. En FGLS estas lecturas son aproximaciones que tratan los pesos estimados como dados.</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Con media lineal correcta y exogeneidad, estos pesos positivos deterministas mantienen el mismo estimando; FGLS requiere además regularidad de su primera etapa. Un peso erróneo puede aumentar el ECM y la cobertura convencional puede fallar, pero ninguna comparación finita tiene un ganador garantizado.</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Si cambia la pregunta y la media real es m(x)=x², la pendiente de proyección depende de la ponderación: OLS {num(targets[0],3)}, pesos correctos {num(targets[1],3)} y pesos supuestos {num(targets[2],3)}. Son proyecciones poblacionales integradas numéricamente para X uniforme, no resultados de las simulaciones lineales anteriores.</p>
  </Widget>;
}
