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
export default function StylizedFactsDetector() {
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
  return <Widget layout="bottom" onReset={()=>{setMode('gjr');setHorizon('1');setSeed(STYLIZED_SEED);}}
    hint="Cambia el modelo y el horizonte, y compara la forma de la distribución con sus dependencias temporales."
    controls={<>
      <Segmented label="Modelo de rendimientos" value={mode} onChange={setMode} options={[
        {value:'gaussiano',label:'Gaussiano'}, {value:'gjr',label:'GJR-t'}, {value:'saltos',label:'GJR-t + saltos'}
      ]} />
      <Segmented label="Agregación sin solapamiento" value={horizon} onChange={setHorizon}
        options={['1','5','20'].map(value=>({value,label:value==='1'?'1 día':`${value} días`}))} />
      <Button onClick={()=>setSeed(s=>s+1)}>Nueva muestra</Button>
    </>}
    readouts={<>
      <Readout label="Bloques observados" value={String(stats.n)} />
      <Readout label="Exceso de curtosis muestral" value={num(stats.excess,2)} emphasis />
      <Readout label="ACF de r, retardo 1" value={num(stats.acf[1],3)} />
      <Readout label="ACF de |r|, retardo 1" value={num(stats.acfAbs[1],3)} />
      <Readout label="Correlación rₜ con |rₜ₊₁|" value={num(stats.leverage,3)} />
    </>}>
    <p style={desc}>Se generan {STYLIZED_N} rendimientos logarítmicos diarios después de descartar 1.000 pasos iniciales. Cada punto de los diagnósticos usa bloques consecutivos de {horizon} días sin solapamiento. Con horizontes mayores hay menos bloques y mayor incertidumbre.</p>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,280px),1fr))',gap:'1rem'}}>
      <div style={{minWidth:0}}>
        <p style={{...desc,fontWeight:600,margin:'.25rem 0'}}>Histograma estandarizado: log₁₀ de la densidad</p>
        <Plot x={[-4,4]} y={[-4,.5]} height={200} equal={false} margin={{left:42,right:14,bottom:32,top:10}} xLabel="Desviaciones típicas" ariaLabel="Histograma de rendimientos estandarizados en escala logarítmica">
          <StylizedBars bins={stats.histogram} />
          <Curve points={normalDensity} color="var(--viz-2)" width={2} />
        </Plot>
        <p style={desc}>La línea es la densidad normal estándar. Barras vacías no se dibujan; {stats.outside} observaciones fuera de [−4, 4) quedan fuera del gráfico, pero sí cuentan en las lecturas.</p>
      </div>
      <div style={{minWidth:0}}>
        <p style={{...desc,fontWeight:600,margin:'.25rem 0'}}>Cuantiles frente a la normal</p>
        <Plot x={[-2.5,2.5]} y={[-qqLimit,qqLimit]} height={200} equal={false} margin={{left:42,right:14,bottom:32,top:10}} xLabel="Cuantil normal" ariaLabel="Cuantiles muestrales frente a cuantiles normales">
          <Curve points={[[-2.5,-2.5],[2.5,2.5]]} color="var(--viz-2)" dashed width={2} />
          <StylizedQQDots points={stats.qq} />
        </Plot>
        <p style={desc}>Cuantiles empíricos estandarizados entre el 2 % y el 98 %, con interpolación lineal. Una curva cerca de la diagonal no demuestra normalidad.</p>
      </div>
    </div>
    <Legend items={[{label:'Muestra',color:'var(--viz-1)',kind:'line'},{label:'Referencia normal',color:'var(--viz-2)',kind:'line'}]} />
    <p style={{...desc,fontWeight:600,margin:'.5rem 0 .25rem'}}>Autocorrelación por retardo de bloque</p>
    <Legend items={[{label:'r',color:'var(--viz-1)',kind:'line'},{label:'|r|',color:'var(--viz-3)',kind:'line'}]} />
    <Plot x={[0,20]} y={[-acfLimit,acfLimit]} height={190} equal={false} margin={{left:42,right:14,bottom:32,top:10}} xLabel="Retardo en bloques" ariaLabel="Autocorrelaciones de rendimientos y de rendimientos absolutos">
      <Curve points={stats.acf.slice(1).map((y,i)=>[i+1,y])} color="var(--viz-1)" width={2} />
      <Curve points={stats.acfAbs.slice(1).map((y,i)=>[i+1,y])} color="var(--viz-3)" width={2} />
      <Curve points={[[0,0],[20,0]]} color="var(--ink-2)" dashed width={1} />
    </Plot>
    <p style={desc}>La ACF muestral usa productos centrados y divide por la suma total de cuadrados, con retardos 1 a 20. Las correlaciones y la curtosis son descriptivas, no contrastes con nivel controlado. Una correlación negativa entre rₜ y |rₜ₊₁| puede indicar asimetría de volatilidad, pero no identifica su causa.</p>
    <p style={desc}>Gaussiano: r=0,01Z con Z normal iid. En GJR-t, εₜ=√hₜ Zₜ, Z es t de 8 grados estandarizada a varianza uno, y hₜ₊₁=ω+0,03εₜ²+0,10εₜ²·1(εₜ&lt;0)+0,88hₜ, con ω=0,000004. La opción con saltos añade un número Poisson(0,018) de saltos normales de desviación 0,04 por día y cambia ω entre 0,000004 y 0,000016 mediante un régimen de dos estados con probabilidades de cambio 0,005 y 0,02. Los saltos no alimentan h. Semilla {seed}.</p>
    <p style={desc}>Los dos modelos t son de rendimientos logarítmicos: una t no truncada no tiene momento exponencial positivo, por lo que no se debe interpretar su precio medio teórico como finito. Cambiar la semilla cambia las cifras; estos modelos no pretenden reproducir todos los mercados ni demostrar gaussianidad al agregar.</p>
  </Widget>;
}
