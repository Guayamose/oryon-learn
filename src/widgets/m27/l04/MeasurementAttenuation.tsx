import { useMemo, useState } from 'react';
import { Legend, Plot, Readout, Slider, Toggle, Widget, num, r2, rng, usePlot } from '@/widgets/kit';

type Point = [number, number];
const N = 360;
const BETA = 2;
const SEED = 270404;
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;

function residualize(values: number[], z: number[]): number[] {
  const mv = mean(values), mz = mean(z);
  const zz = z.reduce((s, v) => s + (v-mz)**2, 0);
  const slope = values.reduce((s, v, i) => s + (v-mv)*(z[i]-mz), 0) / zz;
  return values.map((v, i) => v-mv-slope*(z[i]-mz));
}

export function attenuationSample(noise: number, correlation: number, control: boolean) {
  const random = rng(SEED), z: number[] = [], latent: number[] = [], measurement: number[] = [], error: number[] = [];
  for (let i=0; i<N; i++) {
    z.push(random.normal());
    latent.push(random.normal());
    measurement.push(random.normal());
    error.push(random.normal());
  }
  const real = z.map((v,i) => correlation*v+Math.sqrt(1-correlation**2)*latent[i]);
  const observed = real.map((v,i) => v+noise*measurement[i]);
  const response = real.map((v,i) => BETA*v+0.6*error[i]);
  const mx=mean(observed), my=mean(response);
  const x = control ? residualize(observed,z) : observed.map(v=>v-mx);
  const y = control ? residualize(response,z) : response.map(v=>v-my);
  const slope = x.reduce((s,v,i)=>s+v*y[i],0)/x.reduce((s,v)=>s+v*v,0);
  const residualVariance = control ? 1-correlation**2 : 1;
  const theory = BETA*residualVariance/(residualVariance+noise**2);
  return { points:x.map((v,i)=>[v,y[i]] as Point), slope, theory, reliability:theory/BETA };
}

function Scatter({ points, slope }: { points: Point[]; slope: number }) {
  const { sx, sy } = usePlot();
  return <g>
    {points.map(([x,y],i)=><circle key={i} cx={r2(sx(x))} cy={r2(sy(y))} r={2.2} fill="var(--viz-1)" opacity={0.7} />)}
    <line x1={r2(sx(-3))} y1={r2(sy(-3*slope))} x2={r2(sx(3))} y2={r2(sy(3*slope))} stroke="var(--viz-2)" strokeWidth={2.3} />
  </g>;
}

/** Atenuación clásica con y sin residualizar por un control. */
export default function MeasurementAttenuation() {
  const [noise,setNoise]=useState(.7);
  const [correlation,setCorrelation]=useState(.6);
  const [control,setControl]=useState(false);
  const data=useMemo(()=>attenuationSample(noise,correlation,control),[noise,correlation,control]);
  const xLimit=Math.max(5,Math.ceil(1.05*Math.max(...data.points.map(([x])=>Math.abs(x)))));
  const yLimit=Math.max(7,Math.ceil(1.05*Math.max(...data.points.map(([,y])=>Math.abs(y)))));
  return <Widget layout="bottom" hint="Aumenta el ruido y compara la pendiente sin control y con el control."
    onReset={()=>{setNoise(.7);setCorrelation(.6);setControl(false);}}
    controls={<>
      <Slider label="Desviación del error de medida" min={0} max={1.5} step={.1} value={noise} onChange={setNoise} />
      <Slider label="Correlación entre X verdadero y control" min={0} max={.9} step={.05} value={correlation} onChange={setCorrelation} />
      <Toggle label="Controlar por Z" checked={control} onChange={setControl} />
    </>}
    readouts={<>
      <Readout label="Pendiente muestral" value={num(data.slope,3)} emphasis />
      <Readout label="Límite poblacional" value={num(data.theory,3)} />
      <Readout label="Razón de fiabilidad" value={num(data.reliability,3)} />
      <Readout label="Pendiente estructural" value={String(BETA)} />
    </>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Cada punto procede de una muestra reproducible de {N} observaciones. La nube y la recta usan variables centradas; al controlar se muestran los residuos de X observado y de Y tras proyectar cada uno sobre constante y Z.</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Eje horizontal: {control?'X observado residual':'X observado centrado'}. Eje vertical: {control?'Y residual':'Y centrado'}.</p>
    <Plot x={[-xLimit,xLimit]} y={[-yLimit,yLimit]} equal={false} height={260} ariaLabel="Observaciones y pendiente afectadas por error de medida">
      <Scatter points={data.points} slope={data.slope} />
    </Plot>
    <Legend items={[{label:'Observaciones',color:'var(--viz-1)',kind:'dot'},{label:'Pendiente OLS',color:'var(--viz-2)'}]} />
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Modelo explícito: Z y V normales estándar independientes; X verdadero = ρZ+√(1−ρ²)V; X observado = X verdadero+ση; Y=2X verdadero+0,6ε. Los errores η y ε son normales independientes de Z y V. La muestra es finita y puede diferir del límite teórico.</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Sin control la fiabilidad es 1/(1+σ²); con Z es (1−ρ²)/(1−ρ²+σ²). Al aumentar ρ queda menos variación verdadera residual, mientras la varianza del error de medida permanece fija. La conclusión depende de esas hipótesis clásicas; errores no clásicos pueden comportarse de otro modo.</p>
  </Widget>;
}
