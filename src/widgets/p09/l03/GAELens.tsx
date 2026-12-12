import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Readout, Legend, num, r2 } from '@/widgets/kit';

// Modelo explícito: tres recompensas independientes 1 ± 1, gamma = 1.
// La cadena termina tras el tercer paso. Valores reales (3,2,1,0), crítico (3,0,0,0).
// El único comportamiento tiene ventaja verdadera cero en el estado inicial.
const bias = (lambda: number) => lambda + lambda * lambda - 2;
const variance = (lambda: number) => 1 + lambda * lambda + lambda ** 4;

type Snapshot = { steps: number; mean: number };
type HopperRun = { lambda: number; seed: number; history: Snapshot[] };
// Barrido final de la celda local: medias por entrenamiento y punto, redondeadas a tres decimales.
const HOPPER_RUNS: HopperRun[] = [{"lambda":0,"seed":0,"history":[{"steps":1024,"mean":70.136},{"steps":20480,"mean":264.596},{"steps":40960,"mean":79.094},{"steps":61440,"mean":94.021},{"steps":81920,"mean":210.499},{"steps":102400,"mean":231.3},{"steps":122880,"mean":378.835},{"steps":143360,"mean":551.097},{"steps":163840,"mean":468.801},{"steps":184320,"mean":355.821},{"steps":204800,"mean":336.461}]},{"lambda":0.95,"seed":0,"history":[{"steps":1024,"mean":182.374},{"steps":20480,"mean":87.224},{"steps":40960,"mean":75.388},{"steps":61440,"mean":155.374},{"steps":81920,"mean":226.92},{"steps":102400,"mean":251.564},{"steps":122880,"mean":241.554},{"steps":143360,"mean":447.004},{"steps":163840,"mean":423.694},{"steps":184320,"mean":382.76},{"steps":204800,"mean":377.933}]},{"lambda":1,"seed":0,"history":[{"steps":1024,"mean":306.736},{"steps":20480,"mean":84.767},{"steps":40960,"mean":73.087},{"steps":61440,"mean":120.434},{"steps":81920,"mean":219.704},{"steps":102400,"mean":217.648},{"steps":122880,"mean":223.184},{"steps":143360,"mean":227.545},{"steps":163840,"mean":235.962},{"steps":184320,"mean":255.571},{"steps":204800,"mean":313.78}]},{"lambda":0,"seed":1,"history":[{"steps":1024,"mean":73.365},{"steps":20480,"mean":167.693},{"steps":40960,"mean":63.701},{"steps":61440,"mean":47.103},{"steps":81920,"mean":125.195},{"steps":102400,"mean":186.859},{"steps":122880,"mean":302.471},{"steps":143360,"mean":360.076},{"steps":163840,"mean":350.331},{"steps":184320,"mean":332.134},{"steps":204800,"mean":370.631}]},{"lambda":0.95,"seed":1,"history":[{"steps":1024,"mean":123.288},{"steps":20480,"mean":88.169},{"steps":40960,"mean":69.59},{"steps":61440,"mean":96.746},{"steps":81920,"mean":158.113},{"steps":102400,"mean":244.418},{"steps":122880,"mean":262.518},{"steps":143360,"mean":321.29},{"steps":163840,"mean":420.707},{"steps":184320,"mean":407.676},{"steps":204800,"mean":380.573}]},{"lambda":1,"seed":1,"history":[{"steps":1024,"mean":150.877},{"steps":20480,"mean":86.453},{"steps":40960,"mean":66.935},{"steps":61440,"mean":89.135},{"steps":81920,"mean":116.969},{"steps":102400,"mean":139.171},{"steps":122880,"mean":223.145},{"steps":143360,"mean":221.915},{"steps":163840,"mean":235.527},{"steps":184320,"mean":259.343},{"steps":204800,"mean":288.937}]},{"lambda":0,"seed":2,"history":[{"steps":1024,"mean":87.962},{"steps":20480,"mean":171.103},{"steps":40960,"mean":68.546},{"steps":61440,"mean":73.487},{"steps":81920,"mean":205.28},{"steps":102400,"mean":227.457},{"steps":122880,"mean":338.111},{"steps":143360,"mean":414.877},{"steps":163840,"mean":392.915},{"steps":184320,"mean":341.297},{"steps":204800,"mean":336.733}]},{"lambda":0.95,"seed":2,"history":[{"steps":1024,"mean":229.792},{"steps":20480,"mean":84.937},{"steps":40960,"mean":64.884},{"steps":61440,"mean":117.229},{"steps":81920,"mean":226.128},{"steps":102400,"mean":227.401},{"steps":122880,"mean":246.666},{"steps":143360,"mean":335.397},{"steps":163840,"mean":387.361},{"steps":184320,"mean":399.004},{"steps":204800,"mean":425.047}]},{"lambda":1,"seed":2,"history":[{"steps":1024,"mean":184.391},{"steps":20480,"mean":80.988},{"steps":40960,"mean":62.323},{"steps":61440,"mean":75.11},{"steps":81920,"mean":217.938},{"steps":102400,"mean":222.438},{"steps":122880,"mean":221.56},{"steps":143360,"mean":229.524},{"steps":163840,"mean":252.471},{"steps":184320,"mean":290.893},{"steps":204800,"mean":404.141}]}];

function ChainPlot({ lambda, en }: { lambda: number; en: boolean }) {
  const left = 50, right = 410, top = 20, bottom = 190;
  const x = (v: number) => r2(left + v * (right - left));
  const y = (v: number) => r2(bottom - (v + 2) * (bottom - top) / 5);
  const path = (fn: (v: number) => number) => Array.from({ length: 101 }, (_, i) => {
    const l = i / 100;
    return `${i ? 'L' : 'M'}${x(l)},${y(fn(l))}`;
  }).join(' ');
  return <>
    <div style={{ color: 'var(--ink-2)', fontSize: '0.8rem', marginTop: '0.6rem' }}>{en ? "Exact model with bias in reward units and variance in squared reward units" : "Modelo exacto: sesgo en unidades de recompensa y varianza en unidades al cuadrado"}</div>
    <svg viewBox="0 0 440 230" role="img" aria-label={en ? "Exact GAE bias and variance in the chain versus lambda" : "Sesgo y varianza exactos de GAE en la cadena según lambda"} style={{ width: '100%', maxWidth: 600, display: 'block', margin: '0 auto' }}>
      {[-2, 0, 1, 2, 3].map(v => <g key={v}>
        <line x1={left} x2={right} y1={y(v)} y2={y(v)} stroke="var(--viz-grid)" />
        <text x={left - 7} y={y(v) + 5} textAnchor="end" fontSize="14" fill="var(--ink-2)">{num(v, 0)}</text>
      </g>)}
      {[0, 0.5, 1].map(v => <g key={v}>
        <line x1={x(v)} x2={x(v)} y1={top} y2={bottom} stroke="var(--viz-grid)" />
        <text x={x(v)} y={bottom + 19} textAnchor="middle" fontSize="14" fill="var(--ink-2)">{num(v, 1)}</text>
      </g>)}
      <line x1={left} x2={right} y1={y(0)} y2={y(0)} stroke="var(--viz-axis)" />
      <path d={path(bias)} fill="none" stroke="var(--viz-2)" strokeWidth="2.5" />
      <path d={path(variance)} fill="none" stroke="var(--viz-1)" strokeWidth="2.5" strokeDasharray="7 4" />
      <line x1={x(lambda)} x2={x(lambda)} y1={top} y2={bottom} stroke="var(--ink-2)" strokeDasharray="4 4" />
      <circle cx={x(lambda)} cy={y(bias(lambda))} r="4.8" fill="var(--viz-2)" stroke="var(--surface)" strokeWidth="1.2" />
      <rect x={x(lambda) - 4.8} y={y(variance(lambda)) - 4.8} width="9.6" height="9.6" fill="var(--viz-1)" stroke="var(--surface)" strokeWidth="1.2" />
      <text x={(left + right) / 2} y="226" textAnchor="middle" fontSize="15" fill="var(--ink-2)">λ</text>
    </svg>
    <Legend items={[{ label: (en ? "Bias E[Â] − A (solid, circle)" : "Sesgo E[Â] − A (continua, círculo)"), color: 'var(--viz-2)' }, { label: (en ? "Variance of Â (dashed, square)" : "Varianza de Â (discontinua, cuadrado)"), color: 'var(--viz-1)', kind: 'dash' }]} />
  </>;
}

function HopperPlot({ lambda, en }: { lambda: number; en: boolean }) {
  if (HOPPER_RUNS.length === 0) {
    return <div style={{ color: 'var(--ink-2)', fontSize: '0.82rem', marginTop: '0.8rem' }}>
      {en ? "The Hopper curve is unavailable. The chain above illustrates an exact mathematical model." : "La curva de Hopper todavía no está disponible. La cadena anterior es un modelo matemático, no un resultado de entrenamiento."}
    </div>;
  }
  const lambdas = [...new Set(HOPPER_RUNS.map(run => run.lambda))].sort((a, b) => a - b);
  const selected = lambdas.reduce((best, value) => Math.abs(value - lambda) < Math.abs(best - lambda) ? value : best, lambdas[0]);
  const allSteps = [...new Set(HOPPER_RUNS.flatMap(run => run.history.map(p => p.steps)))].sort((a, b) => a - b);
  const trajectories = HOPPER_RUNS.map(run => ({
    lambda: run.lambda,
    seed: run.seed,
    points: run.history.map(p => ({
      step: p.steps,
      value: p.mean,
    })),
  }));
  const summary = lambdas.map(l => {
    const runs = HOPPER_RUNS.filter(run => run.lambda === l);
    const points = allSteps.flatMap(step => {
      const values = runs.map(run => run.history.find(p => p.steps === step)).filter((p): p is Snapshot => !!p);
      if (values.length !== runs.length) return [];
      const means = values.map(p => p.mean);
      return [{ step, value: means.reduce((sum, v) => sum + v, 0) / means.length }];
    });
    return { lambda: l, count: runs.length, points };
  });
  const values = trajectories.flatMap(s => s.points.map(p => p.value));
  if (!values.length || allSteps.length < 2) return <div>{en ? "Too few Hopper evaluations to draw the curve." : "No hay suficientes evaluaciones de Hopper para dibujar la curva."}</div>;
  const minimum = Math.min(...values), maximum = Math.max(...values);
  const pad = Math.max((maximum - minimum) * 0.1, 1);
  const low = minimum - pad, high = maximum + pad;
  const left = 60, right = 408, top = 20, bottom = 180;
  const x = (step: number) => r2(left + (right - left) * (step - allSteps[0]) / (allSteps[allSteps.length - 1] - allSteps[0]));
  const y = (value: number) => r2(bottom - (bottom - top) * (value - low) / (high - low));
  const colors = ['var(--viz-2)', 'var(--viz-3)', 'var(--viz-1)', 'var(--viz-7)'];
  const dashes = [undefined, '8 4', '2 4', '10 3 2 3'];
  return <div style={{ marginTop: '1rem' }}>
    <div style={{ color: 'var(--ink-2)', fontSize: '0.82rem', lineHeight: 1.45 }}>
      {en ? <>The vertical axis shows measured Hopper evaluation returns. Thin lines are individual training seeds and thick lines are their means. Each point is the mean return across evaluation episodes, rounded to three decimal places as printed by the sweep. The highlight indicates the tested λ closest to the slider: {num(selected, 2)}.</> : <>Hopper real: eje vertical de retorno de evaluación. Trazos finos por semilla de entrenamiento y trazos gruesos con su media. Cada punto usa la media de episodios de evaluación redondeada a tres decimales e impresa por la celda del barrido. Se destaca el λ ensayado más cercano al deslizador: {num(selected, 2)}.</>}
    </div>
    <svg viewBox="0 0 440 225" role="img" aria-label={en ? "Mean Hopper evaluation return by environment step" : "Retorno medio de evaluación en Hopper frente a pasos de entorno"} style={{ width: '100%', maxWidth: 600, display: 'block', margin: '0 auto' }}>
      {[minimum, (minimum + maximum) / 2, maximum].map((v, i) => <g key={i}>
        <line x1={left} x2={right} y1={y(v)} y2={y(v)} stroke="var(--viz-grid)" />
        <text x={left - 7} y={y(v) + 5} textAnchor="end" fontSize="13" fill="var(--ink-2)">{num(v, 0)}</text>
      </g>)}
      {trajectories.map(series => <path key={`${series.lambda}-${series.seed}`} d={series.points.map((p, j) => `${j ? 'L' : 'M'}${x(p.step)},${y(p.value)}`).join(' ')} fill="none" stroke={colors[lambdas.indexOf(series.lambda) % colors.length]} strokeDasharray={dashes[lambdas.indexOf(series.lambda) % dashes.length]} strokeWidth="1" opacity={series.lambda === selected ? 0.35 : 0.15} />)}
      {summary.map((series, i) => <path key={series.lambda} d={series.points.map((p, j) => `${j ? 'L' : 'M'}${x(p.step)},${y(p.value)}`).join(' ')} fill="none" stroke={colors[i % colors.length]} strokeDasharray={dashes[i % dashes.length]} strokeWidth={series.lambda === selected ? 3 : 1.5} opacity={series.lambda === selected ? 1 : 0.5} />)}
      <text x={left} y={bottom + 18} fontSize="12" fill="var(--ink-2)">{num(allSteps[0], 0)}</text>
      <text x={right} y={bottom + 18} textAnchor="end" fontSize="12" fill="var(--ink-2)">{num(allSteps[allSteps.length - 1], 0)}</text>
      <text x={(left + right) / 2} y="220" textAnchor="middle" fontSize="14" fill="var(--ink-2)">{en ? "Environment steps" : "Pasos de entorno"}</text>
    </svg>
    <ul style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem 1rem', padding: 0, listStyle: 'none', color: 'var(--ink-2)', fontSize: '0.8rem' }}>
      {summary.map((s, i) => <li key={s.lambda} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
        <svg width="28" height="10" aria-hidden="true"><line x1="0" x2="28" y1="5" y2="5" stroke={colors[i % colors.length]} strokeDasharray={dashes[i % dashes.length]} strokeWidth="2" /></svg>
        {`λ = ${num(s.lambda, 2)} (${s.count} ${en ? 'seeds' : 'semillas'}; ${i === 0 ? (en ? 'solid' : 'continua') : i === 1 ? (en ? 'dashed' : 'discontinua') : (en ? 'dotted' : 'punteada')})`}
      </li>)}
    </ul>
  </div>;
}

export default function GAELens({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [lambda, setLambda] = useState(0.5);
  const error = bias(lambda), varEstimate = variance(lambda);
  return <Widget layout="bottom" onReset={() => setLambda(0.5)}
    hint={en ? "Move λ to see how the bias falls and the variance rises in the chain. Compare that trade-off with the measured Hopper runs." : "Desliza λ: en esta cadena el sesgo disminuye y la varianza aumenta. Compara después las ejecuciones reales de Hopper, donde esa relación no garantiza una curva mejor."}
    controls={<Slider label="λ" value={lambda} min={0} max={1} step={0.01} onChange={setLambda} format={v => num(v, 2)} />}
    readouts={<>
      <Readout label={en ? "True advantage in the first state" : "Ventaja verdadera en el primer estado"} value="0.00" />
      <Readout label={en ? "GAE bias" : "Sesgo de GAE"} value={num(error, 3)} color="var(--viz-2)" />
      <Readout label={en ? "GAE variance" : "Varianza de GAE"} value={num(varEstimate, 3)} color="var(--viz-1)" />
      <Readout label={en ? "Mean squared error = bias² + variance" : "Error cuadrático medio = sesgo² + varianza"} value={num(error * error + varEstimate, 3)} emphasis />
    </>}>
    <div style={{ color: 'var(--ink-2)', fontSize: '0.84rem', lineHeight: 1.5 }}>
      {en ? "The chain has three transitions, one action, γ = 1, and independent rewards of 0 or 2 with equal probability. The true values are (3, 2, 1, 0), while the critic uses (3, 0, 0, 0). The true advantage at the first state is 0. The estimate is Â = (r₀ − 3) + λr₁ + λ²r₂, so its bias is λ + λ² − 2 and its variance is 1 + λ² + λ⁴." : "Cadena de tres transiciones con una sola acción, γ = 1 y recompensas independientes 0 o 2 con igual probabilidad.\n      Los valores verdaderos son (3, 2, 1, 0); el crítico usa (3, 0, 0, 0). En el primer estado la ventaja real es 0.\n      La estimación es Â = (r₀ − 3) + λr₁ + λ²r₂. Por tanto, su sesgo es λ + λ² − 2 y su varianza es 1 + λ² + λ⁴."}
    </div>
    <ChainPlot lambda={lambda} en={en} />
    <HopperPlot lambda={lambda} en={en} />
  </Widget>;
}
