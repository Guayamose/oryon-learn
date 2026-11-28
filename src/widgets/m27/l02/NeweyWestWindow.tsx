import { useMemo, useState } from 'react';
import { Legend, LineChart, Plot, Readout, Slider, Widget, num, pct, r2, rng, usePlot, type Vec2 } from '@/widgets/kit';

const N = 160;
const REPLICAS = 1000;
const MAX_LAG = 30;
const Z = 1.959963984540054;

/** Autocovarianzas con denominador n y Bartlett: HAC de la media. */
export function bartlettLongRun(series: ArrayLike<number>, lag: number) {
  const n = series.length;
  if (n < 2 || !Number.isInteger(lag) || lag < 0 || lag >= n) throw new Error('Retardo inválido');
  let mean = 0;
  for (let i = 0; i < n; i++) mean += series[i];
  mean /= n;
  const gamma = new Float64Array(lag + 1);
  for (let k = 0; k <= lag; k++) {
    let sum = 0;
    for (let t = k; t < n; t++) sum += (series[t]-mean)*(series[t-k]-mean);
    gamma[k] = sum/n;
  }
  let longRun = gamma[0];
  for (let k = 1; k <= lag; k++) longRun += 2*(1-k/(lag+1))*gamma[k];
  if (longRun < -1e-10) throw new Error('La ventana Bartlett debe producir varianza no negativa');
  return { mean, gamma, longRun: Math.max(0,longRun) };
}

function simulate(phi: number, seed: number) {
  const random = rng(seed);
  const data: Float64Array[] = [];
  const innovationScale = Math.sqrt(1-phi*phi);
  for (let r = 0; r < REPLICAS; r++) {
    const path = new Float64Array(N);
    path[0] = random.normal();
    for (let t = 1; t < N; t++) path[t] = phi*path[t-1] + innovationScale*random.normal();
    data.push(path);
  }
  return data;
}

function wilson(k: number, n: number): [number, number] {
  const p = k/n, d = 1+Z*Z/n;
  const center = (p+Z*Z/(2*n))/d;
  const half = Z*Math.sqrt(p*(1-p)/n+Z*Z/(4*n*n))/d;
  return [center-half, center+half];
}

function CovarianceBars({ gamma, lag }: { gamma: Float64Array; lag: number }) {
  const { sx, sy } = usePlot();
  return <g>{Array.from(gamma, (value,k) => {
    const weighted = k <= lag ? value*(1-k/(lag+1)) : 0;
    return <g key={k}>
      <line x1={r2(sx(k)-2)} x2={r2(sx(k)-2)} y1={r2(sy(0))} y2={r2(sy(value))} stroke="var(--viz-1)" strokeWidth={3} />
      <line x1={r2(sx(k)+2)} x2={r2(sx(k)+2)} y1={r2(sy(0))} y2={r2(sy(weighted))} stroke="var(--viz-2)" strokeWidth={3} />
    </g>;
  })}</g>;
}

/** La misma realización y réplicas independientes, con una ventana ajustable. */
export default function NeweyWestWindow({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [phi,setPhi] = useState(.6);
  const [lag,setLag] = useState(6);
  const [seed,setSeed] = useState(1);
  const paths = useMemo(() => simulate(phi,270210+seed), [phi,seed]);
  const result = useMemo(() => {
    const first = bartlettLongRun(paths[0],MAX_LAG);
    let sum = 0, covered = 0;
    for (const path of paths) {
      const estimate = bartlettLongRun(path,lag);
      sum += estimate.longRun;
      if (Math.abs(estimate.mean) <= Z*Math.sqrt(estimate.longRun/N)) covered++;
    }
    const firstEstimate = first.gamma[0] + 2*Array.from(first.gamma.slice(1,lag+1)).reduce((s,v,i) => s+(1-(i+1)/(lag+1))*v,0);
    return { first, firstEstimate, avg: sum/REPLICAS, covered, ci: wilson(covered,REPLICAS) };
  }, [paths,lag]);
  const theoretical = (1+phi)/(1-phi);
  const finite = 1+2*Array.from({length:N-1},(_,i) => (1-(i+1)/N)*phi**(i+1)).reduce((s,v) => s+v,0);
  const maxGamma = Math.max(.2,...Array.from(result.first.gamma,Math.abs))*1.12;
  const weights: Vec2[] = Array.from({ length: MAX_LAG+1 },(_,k) => [k,k <= lag ? 1-k/(lag+1) : 0]);
  return <Widget layout="bottom" hint={english ? "Change the dependence and window; compare the estimate with the reference and coverage." : "Cambia la dependencia y la ventana; compara su estimación con la referencia y la cobertura."}
    onReset={() => { setPhi(.6); setLag(6); setSeed(1); }}
    controls={<>
      <Slider label={english ? "Autocorrelation φ" : "Autocorrelación φ"} value={phi} min={-.9} max={.9} step={.1} onChange={setPhi} format={(v) => num(v,1)} />
      <Slider label={english ? "Maximum lag L" : "Último retardo L"} value={lag} min={0} max={MAX_LAG} step={1} onChange={setLag} />
      <Slider label={english ? "Seed" : "Semilla"} value={seed} min={1} max={5} step={1} onChange={setSeed} />
    </>}
    readouts={<>
      <Readout label={english ? "Theoretical long-run variance" : "Varianza de largo plazo teórica"} value={num(theoretical,3)} emphasis />
      <Readout label={english ? "First series: HAC estimate" : "Primera serie: estimación HAC"} value={num(result.firstEstimate,3)} />
      <Readout label={english ? "Mean HAC across replicates" : "Media HAC de las réplicas"} value={num(result.avg,3)} />
      <Readout label={english ? "n × exact variance of mean" : "n × varianza exacta de la media"} value={num(finite,3)} />
      <Readout label={english ? "Simulated coverage" : "Cobertura simulada"} value={pct(result.covered/REPLICAS,1)} emphasis />
      <Readout label={english ? "95% Monte Carlo CI" : "IC Monte Carlo 95 %"} value={`${pct(result.ci[0],1)} ${english ? "to" : "a"} ${pct(result.ci[1],1)}`} />
    </>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{english ? <> A series of {N} observations: blue bars are centered autocovariances; orange bars multiply them by Bartlett weights. Each positive lag contributes twice its orange bar to the long-run estimate.</> : <> Una serie de {N} observaciones: las barras azules son autocovarianzas centradas, las naranjas son las mismas multiplicadas por Bartlett. Cada retardo positivo aporta dos veces su barra naranja a la estimación de largo plazo.</>}</p>
    <Plot x={[-1,MAX_LAG+1]} y={[-maxGamma,maxGamma]} equal={false} height={240} yLabel={english ? "Autocovariance" : "Autocovarianza"} margin={{left:48,bottom:38,right:12,top:10}} ariaLabel={english ? "Autocovariances and weighted contributions of first series" : "Autocovarianzas y contribuciones ponderadas de la primera serie"}>
      <CovarianceBars gamma={result.first.gamma} lag={lag} />
    </Plot>
    <p style={{textAlign:'center',color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'-0.8rem 0 0.5rem'}}>{english ? "Lag k" : <> Retardo k</>}</p>
    <Legend items={[{label:english ? 'Autocovariance' : 'Autocovarianza',color:'var(--viz-1)',kind:'line'},{label:english ? 'Bartlett weighted' : 'Con peso Bartlett',color:'var(--viz-2)',kind:'line'}]} />
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0.7rem 0 0.25rem'}}>{english ? "Window wₖ=1−k/(L+1) for k≤L and zero afterward; L=0 retains only lag zero." : <> Ventana wₖ=1−k/(L+1) para k≤L y cero después; en L=0 se conserva solo el retardo cero.</>}</p>
    <LineChart series={[{name:english ? 'Bartlett weight' : 'Peso Bartlett',points:weights,color:'var(--viz-2)'}]} x={{label:english ? 'Lag k' : 'Retardo k',domain:[0,MAX_LAG]}} y={{label:english ? 'Weight' : 'Peso',domain:[0,1]}} height={180} hover={false} endDots={false} />
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{english ? "Generate standard normal u₀ and uₜ=φuₜ₋₁+√(1−φ²)εₜ with independent normal innovations. Thus Var(uₜ)=1 and the long-run variance of the mean is (1+φ)/(1−φ). The first series stays fixed as L changes; changing φ or seed generates new series." : <> Generamos u₀ normal estándar y uₜ=φuₜ₋₁+√(1−φ²)εₜ, con innovaciones normales independientes. Así Var(uₜ)=1 y la varianza de largo plazo de la media es (1+φ)/(1−φ). La primera serie se conserva al variar L; cambiar φ o semilla genera otras series.</>}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{english ? <> For each of {REPLICAS} series calculate the mean and a 95% Wald interval with standard error √(HAC/{N}); the Wilson interval quantifies uncertainty in simulated coverage. The reference n × Var(mean) has a finite-sample formula distinct from its limit. Short or long windows can bias the estimate or make it variable; the direction depends on dependence and sample.</> : <> En cada una de {REPLICAS} series calculamos la media y un intervalo de Wald al 95 % con error √(HAC/{N}); el intervalo Wilson cuantifica la incertidumbre de la cobertura simulada. La referencia n × Var(media) tiene una fórmula finita distinta del límite. Ventanas cortas o largas pueden sesgar o hacer variable la estimación; el sentido depende de la dependencia y de la muestra.</>}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{english ? "This is an intercept-only regression, where the score equals the residual. In general regressions Newey–West applies to vectors xₜûₜ, not just residuals, and requires dependence conditions and an appropriate choice of L." : <> Este es el caso de una regresión con solo intercepto, donde el score coincide con el residuo. En regresiones generales Newey-West se aplica a los vectores xₜûₜ, no solo a los residuos, y requiere condiciones de dependencia y una elección de L apropiada.</>}</p>
  </Widget>;
}
