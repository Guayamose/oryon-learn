import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Legend, Readout, Slider, Widget, num, pct, r2, useWidth } from '@/widgets/kit';
import { VOL_MU, VOL_N, VOL_SEED, VOL_STEPS_PER_YEAR, VOL_YEARS,
         volatilityBrownian, volatilityLogWealth, volatilitySummary } from './VolatilityDragModel';

/** Un GBM positivo con esperanza anual exactamente 1,08 veces la riqueza inicial. */
export default function VolatilityDragPaths({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [sigma,setSigma] = useState(.25);
  const [ref,width] = useWidth<HTMLDivElement>(640,260);
  const paths = useMemo(() => volatilityBrownian(), []);
  const result = useMemo(() => volatilitySummary(paths,sigma), [paths,sigma]);
  const graph = useMemo(() => {
    let min=0, max=0;
    for (const path of paths) for (let j=0; j<path.length; j++) {
      const y=volatilityLogWealth(j/VOL_STEPS_PER_YEAR,path[j],sigma);
      min=Math.min(min,y); max=Math.max(max,y);
    }
    max=Math.max(max,VOL_MU*VOL_YEARS);
    return { low:Math.floor((min-.15)*2)/2, high:Math.ceil((max+.15)*2)/2 };
  }, [paths,sigma]);
  const margin={left:58,right:18,top:18,bottom:40}, height=310;
  const sx=(t:number)=>margin.left+(width-margin.left-margin.right)*t/VOL_YEARS;
  const sy=(y:number)=>margin.top+(height-margin.top-margin.bottom)*(graph.high-y)/(graph.high-graph.low);
  const tickStep=graph.high-graph.low > 8 ? 2 : 1;
  const ticks:number[]=[];
  for(let k=Math.ceil(graph.low/tickStep);k<=Math.floor(graph.high/tickStep);k++) ticks.push(k*tickStep);
  const samplePaths=paths.map((path,index)=>{
    const d=path.map((brownian,j)=>`${j?'L':'M'}${r2(sx(j/VOL_STEPS_PER_YEAR))},${r2(sy(volatilityLogWealth(j/VOL_STEPS_PER_YEAR,brownian,sigma)))}`).join(' ');
    return <path key={index} d={d} fill="none" stroke="var(--viz-1)" strokeWidth="1" opacity=".04" />;
  });
  const threshold=Math.sqrt(2*VOL_MU);
  const desc={color:'var(--ink-2)',fontSize:'var(--text-sm)',lineHeight:1.5};
  return <Widget locale={locale} layout="bottom" onReset={()=>setSigma(.25)}
    hint={en ? "Raise volatility at a fixed expected one-year simple return and compare the mean with the median." : "Sube la volatilidad sin cambiar el rendimiento simple esperado de un año y compara la media con la mediana."}
    controls={<Slider label={en ? "Annual volatility σ (%)" : "Volatilidad anual σ (%)"} value={sigma*100} min={0} max={100} step={5} onChange={v=>setSigma(v/100)} />}
    readouts={<>
      <Readout label={en ? "Expected one-year simple return" : "Rendimiento simple esperado a un año"} value={en ? "8.00%" : "8,00 %"} />
      <Readout label={en ? "Annual median log growth" : "Tasa logarítmica mediana anual"} value={pct(result.logGrowth,2)} emphasis />
      <Readout label={en ? "Theoretical mean at 3 years" : "Media teórica a 3 años"} value={num(result.expected,3)} />
      <Readout label={en ? "Theoretical median at 3 years" : "Mediana teórica a 3 años"} value={num(result.median,3)} />
    </>}>
    <p style={desc}>{en ? <>Start with one unit of wealth. The {VOL_N} paths share the same Brownian motions when σ changes. Each line shows a possible path over three years. The vertical axis is logarithmic and the dashed line shows the theoretical median.</> : <>Parte de una unidad de riqueza. Las {VOL_N} trayectorias usan los mismos movimientos brownianos al mover σ; cada línea representa una evolución posible durante tres años. El eje vertical es logarítmico para mostrar valores grandes y pequeños a la vez; la mediana teórica se dibuja discontinua.</>}</p>
    <Legend items={[
      {label:(en ? "Simulated paths" : "Trayectorias simuladas"),color:'var(--viz-1)',kind:'line'},
      {label:(en ? "Theoretical mean wealth" : "Riqueza media teórica"),color:'var(--viz-2)',kind:'line'},
      {label:(en ? "Theoretical median" : "Mediana teórica"),color:'var(--viz-3)',kind:'dash'},
    ]} />
    <div ref={ref} style={{width:'100%',minWidth:0}}>
      <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={(en ? `One thousand wealth paths with theoretical means and medians at annual volatility ${num(sigma*100,0)} percent` : `Mil trayectorias de riqueza, con media y mediana teóricas, volatilidad anual ${num(sigma*100,0)} por ciento`)}>
        {ticks.map(y=><g key={y}>
          <line x1={margin.left} x2={r2(width-margin.right)} y1={r2(sy(y))} y2={r2(sy(y))} stroke="var(--viz-grid)" />
          <text x={margin.left-8} y={r2(sy(y)+4)} textAnchor="end" fill="var(--ink-2)" fontSize="10">{num(Math.exp(y),Math.exp(y)<.1?3:2)}</text>
        </g>)}
        {Array.from({length:VOL_YEARS+1},(_,t)=><g key={t}>
          <line x1={r2(sx(t))} x2={r2(sx(t))} y1={margin.top} y2={height-margin.bottom} stroke="var(--viz-grid)" />
          <text x={r2(sx(t))} y={height-margin.bottom+17} textAnchor="middle" fill="var(--ink-2)" fontSize="10">{t}</text>
        </g>)}
        {samplePaths}
        <line x1={r2(sx(0))} y1={r2(sy(0))} x2={r2(sx(VOL_YEARS))} y2={r2(sy(VOL_MU*VOL_YEARS))} stroke="var(--viz-2)" strokeWidth="2.5" />
        <line x1={r2(sx(0))} y1={r2(sy(0))} x2={r2(sx(VOL_YEARS))} y2={r2(sy(result.logGrowth*VOL_YEARS))} stroke="var(--viz-3)" strokeWidth="2.5" strokeDasharray="7 4" />
        <text x={r2((margin.left+width-margin.right)/2)} y={height-4} textAnchor="middle" fill="var(--ink-2)" fontSize="11">{en ? "Time in years" : "Tiempo en años"}</text>
      </svg>
    </div>
    <p style={desc}>{en ? <>Across these {VOL_N} paths, final sample mean and median are {num(result.sampleMean,3)} and {num(result.sampleMedian,3)}. A few very large terminal values can move the sample mean substantially.</> : <>En esta muestra, la media final es {num(result.sampleMean,3)} y la mediana final {num(result.sampleMedian,3)}. Son estadísticas de {VOL_N} trayectorias, no las curvas teóricas; la media muestral puede variar mucho por unas pocas trayectorias grandes.</>}</p>
    <p style={desc}>{en ? <>The model is dS/S=μdt+σdW with μ=log(1.08), seed {VOL_SEED}, and {VOL_STEPS_PER_YEAR} steps per year simulated with exact Brownian increments. At one year, E[S₁/S₀−1]=8%. At horizon t, E[Sₜ/S₀]=exp(μt) and the median is exp((μ−σ²/2)t).</> : <>El modelo es dS/S=μdt+σdW, con μ=log(1,08), semilla {VOL_SEED} y {VOL_STEPS_PER_YEAR} pasos por año simulados mediante incrementos brownianos exactos. A un año, E[S₁/S₀−1]=8 %. Para un horizonte t, E[Sₜ/S₀]=exp(μt) y la mediana es exp((μ−σ²/2)t).</>}</p>
    <p style={desc}>{en ? <>Median log growth changes sign at σ=√(2 log(1.08))≈{pct(threshold,2)}. Above this value, the distribution's median falls even as mean wealth continues to grow.</> : <>La tasa logarítmica de la mediana cambia de signo en σ=√(2 log(1,08))≈{pct(threshold,2)}. Por encima de ese valor la mediana decrece, aunque la riqueza media siga creciendo; esto describe la mediana de la distribución, no cada trayectoria individual.</>}</p>
  </Widget>;
}
