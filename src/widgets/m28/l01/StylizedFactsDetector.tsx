import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Button, Curve, Legend, Plot, Readout, Segmented, Widget, num, r2, usePlot } from '@/widgets/kit';
import { STYLIZED_N, STYLIZED_SEED, stylizedAggregate, stylizedDiagnostics, stylizedSample,
         type StylizedMode } from './StylizedFactsModel';

function StylizedBars({ bins }: { bins: {x:number; density:number; count:number}[] }) {
  const { sx,sy }=usePlot();
  return <g aria-hidden="true">{bins.filter(b=>b.count>0).map((b,i)=>{
    const top=Math.log10(b.density);
    return <rect key={i} x={r2(sx(b.x-.1))} y={r2(sy(top))}
      width={r2(Math.max(0,sx(b.x+.1)-sx(b.x-.1)-.5))} height={r2(Math.max(0,sy(-4)-sy(top)))}
      fill="var(--viz-1)" opacity=".7" />;
  })}</g>;
}

function StylizedQQDots({ points }: {points:[number,number][]}) {
  const {sx,sy}=usePlot();
  return <g aria-hidden="true">{points.map(([x,y],i)=><circle key={i} cx={r2(sx(x))} cy={r2(sy(y))} r="2.1" fill="var(--viz-1)" />)}</g>;
}

/** Las lecturas son estadísticas de una muestra, no pruebas automáticas de hechos. */
export default function StylizedFactsDetector({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [mode,setMode]=useState<StylizedMode>('gjr');
  const [horizon,setHorizon]=useState('1');
  const [seed,setSeed]=useState(STYLIZED_SEED);
  const sample=useMemo(()=>stylizedSample(mode,seed),[mode,seed]);
  const aggregated=useMemo(()=>stylizedAggregate(sample,Number(horizon)),[sample,horizon]);
  const stats=useMemo(()=>stylizedDiagnostics(aggregated),[aggregated]);
  const normalDensity:[number,number][]=Array.from({length:161},(_,i)=>{
    const x=-4+i/20;
    return [x,Math.log10(Math.exp(-x*x/2)/Math.sqrt(2*Math.PI))];
  });
  const qqMax=Math.max(2.5,...stats.qq.map(p=>Math.abs(p[1])));
  const qqLimit=Math.ceil(qqMax*2)/2;
  const acfMax=Math.max(.12,...stats.acf.slice(1).map(Math.abs),...stats.acfAbs.slice(1).map(Math.abs));
  const acfLimit=Math.ceil((acfMax+.03)*10)/10;
  const desc={color:'var(--ink-2)',fontSize:'var(--text-sm)',lineHeight:1.5};
  return <Widget locale={locale} layout="bottom" onReset={()=>{setMode('gjr');setHorizon('1');setSeed(STYLIZED_SEED);}}
    hint={en ? "Change the model and horizon to compare the shape of the distribution and its temporal dependence." : "Cambia el modelo y el horizonte, y compara la forma de la distribución con sus dependencias temporales."}
    controls={<>
      <Segmented label={en ? "Return model" : "Modelo de rendimientos"} value={mode} onChange={setMode} options={[
        {value:'gaussiano',label:(en ? "Gaussian" : "Gaussiano")}, {value:'gjr',label:'GJR-t'}, {value:'saltos',label:(en ? "GJR-t + jumps" : "GJR-t + saltos")}
      ]} />
      <Segmented label={en ? "Non-overlapping aggregation" : "Agregación sin solapamiento"} value={horizon} onChange={setHorizon}
        options={['1','5','20'].map(value=>({value,label:value==='1'?(en ? "1 day" : "1 día"):(en ? `${value} days` : `${value} días`)}))} />
      <Button onClick={()=>setSeed(s=>s+1)}>{en ? "New sample" : "Nueva muestra"}</Button>
    </>}
    readouts={<>
      <Readout label={en ? "Observed blocks" : "Bloques observados"} value={String(stats.n)} />
      <Readout label={en ? "Sample excess kurtosis" : "Exceso de curtosis muestral"} value={num(stats.excess,2)} emphasis />
      <Readout label={en ? "ACF of r, lag 1" : "ACF de r, retardo 1"} value={num(stats.acf[1],3)} />
      <Readout label={en ? "ACF of |r|, lag 1" : "ACF de |r|, retardo 1"} value={num(stats.acfAbs[1],3)} />
      <Readout label={en ? "Correlation of rₜ with |rₜ₊₁|" : "Correlación rₜ con |rₜ₊₁|"} value={num(stats.leverage,3)} />
    </>}>
    <p style={desc}>{en ? <>Generate {STYLIZED_N} daily log returns after discarding the first 1,000 steps. The diagnostics use consecutive non-overlapping blocks of {horizon} days. Longer horizons leave fewer blocks and greater uncertainty.</> : <>Se generan {STYLIZED_N} rendimientos logarítmicos diarios después de descartar 1.000 pasos iniciales. Cada punto de los diagnósticos usa bloques consecutivos de {horizon} días sin solapamiento. Con horizontes mayores hay menos bloques y mayor incertidumbre.</>}</p>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,280px),1fr))',gap:'1rem'}}>
      <div style={{minWidth:0}}>
        <p style={{...desc,fontWeight:600,margin:'.25rem 0'}}>{en ? "Standardized histogram: log₁₀ density" : "Histograma estandarizado: log₁₀ de la densidad"}</p>
        <Plot x={[-4,4]} y={[-4,.5]} height={200} equal={false} margin={{left:42,right:14,bottom:32,top:10}} xLabel={en ? "Standard deviations" : "Desviaciones típicas"} ariaLabel={en ? "Log-scale histogram of standardized returns" : "Histograma de rendimientos estandarizados en escala logarítmica"}>
          <StylizedBars bins={stats.histogram} />
          <Curve points={normalDensity} color="var(--viz-2)" width={2} />
        </Plot>
        <p style={desc}>{en ? <>The line shows the standard normal density. The plot omits empty bars and {stats.outside} observations outside [−4, 4), though the readouts still include those observations.</> : <>La línea es la densidad normal estándar. Barras vacías no se dibujan; {stats.outside} observaciones fuera de [−4, 4) quedan fuera del gráfico, pero sí cuentan en las lecturas.</>}</p>
      </div>
      <div style={{minWidth:0}}>
        <p style={{...desc,fontWeight:600,margin:'.25rem 0'}}>{en ? "Quantiles versus the normal distribution" : "Cuantiles frente a la normal"}</p>
        <Plot x={[-2.5,2.5]} y={[-qqLimit,qqLimit]} height={200} equal={false} margin={{left:42,right:14,bottom:32,top:10}} xLabel={en ? "Normal quantile" : "Cuantil normal"} ariaLabel={en ? "Sample quantiles versus normal quantiles" : "Cuantiles muestrales frente a cuantiles normales"}>
          <Curve points={[[-2.5,-2.5],[2.5,2.5]]} color="var(--viz-2)" dashed width={2} />
          <StylizedQQDots points={stats.qq} />
        </Plot>
        <p style={desc}>{en ? "Standardized empirical quantiles from the 2nd to 98th percentiles use linear interpolation. Proximity to the diagonal is a descriptive diagnostic." : "Cuantiles empíricos estandarizados entre el 2 % y el 98 %, con interpolación lineal. Una curva cerca de la diagonal no demuestra normalidad."}</p>
      </div>
    </div>
    <Legend items={[{label:(en ? "Sample" : "Muestra"),color:'var(--viz-1)',kind:'line'},{label:(en ? "Normal reference" : "Referencia normal"),color:'var(--viz-2)',kind:'line'}]} />
    <p style={{...desc,fontWeight:600,margin:'.5rem 0 .25rem'}}>{en ? "Autocorrelation by block lag" : "Autocorrelación por retardo de bloque"}</p>
    <Legend items={[{label:'r',color:'var(--viz-1)',kind:'line'},{label:'|r|',color:'var(--viz-3)',kind:'line'}]} />
    <Plot x={[0,20]} y={[-acfLimit,acfLimit]} height={190} equal={false} margin={{left:42,right:14,bottom:32,top:10}} xLabel={en ? "Lag in blocks" : "Retardo en bloques"} ariaLabel={en ? "Autocorrelations of returns and absolute returns" : "Autocorrelaciones de rendimientos y de rendimientos absolutos"}>
      <Curve points={stats.acf.slice(1).map((y,i)=>[i+1,y])} color="var(--viz-1)" width={2} />
      <Curve points={stats.acfAbs.slice(1).map((y,i)=>[i+1,y])} color="var(--viz-3)" width={2} />
      <Curve points={[[0,0],[20,0]]} color="var(--ink-2)" dashed width={1} />
    </Plot>
    <p style={desc}>{en ? "Sample ACF divides centered lagged products by the total sum of squares and uses lags 1 to 20. The correlations and kurtosis are descriptive statistics. A negative correlation between rₜ and |rₜ₊₁| can suggest volatility asymmetry, whose cause requires further evidence." : "La ACF muestral usa productos centrados y divide por la suma total de cuadrados, con retardos 1 a 20. Las correlaciones y la curtosis son descriptivas, no contrastes con nivel controlado. Una correlación negativa entre rₜ y |rₜ₊₁| puede indicar asimetría de volatilidad, pero no identifica su causa."}</p>
    <p style={desc}>{en ? <>Gaussian returns use r=0.01Z with iid standard-normal Z. In GJR-t, εₜ=√hₜ Zₜ and Z is t-distributed with 8 degrees of freedom, standardized to unit variance. The update is hₜ₊₁=ω+0.03εₜ²+0.10εₜ²·1(εₜ&lt;0)+0.88hₜ, with ω=0.000004. The jumps option adds a Poisson(0.018) number of normal jumps with standard deviation 0.04 per day and switches ω between 0.000004 and 0.000016 using a two-state regime with switching probabilities 0.005 and 0.02. The variance update excludes jumps. Seed {seed}.</> : <>Gaussiano: r=0,01Z con Z normal iid. En GJR-t, εₜ=√hₜ Zₜ, Z es t de 8 grados estandarizada a varianza uno, y hₜ₊₁=ω+0,03εₜ²+0,10εₜ²·1(εₜ&lt;0)+0,88hₜ, con ω=0,000004. La opción con saltos añade un número Poisson(0,018) de saltos normales de desviación 0,04 por día y cambia ω entre 0,000004 y 0,000016 mediante un régimen de dos estados con probabilidades de cambio 0,005 y 0,02. Los saltos no alimentan h. Semilla {seed}.</>}</p>
    <p style={desc}>{en ? "The two t-models describe log returns. An untruncated t distribution has no finite positive exponential moment, so the theoretical mean price is not finite. Changing the seed changes the figures. These models illustrate selected market properties and aggregation diagnostics." : "Los dos modelos t son de rendimientos logarítmicos: una t no truncada no tiene momento exponencial positivo, por lo que no se debe interpretar su precio medio teórico como finito. Cambiar la semilla cambia las cifras; estos modelos no pretenden reproducir todos los mercados ni demostrar gaussianidad al agregar."}</p>
  </Widget>;
}
