import { useMemo, useState } from 'react';
import { Button, Legend, Player, Plot, Readout, Segmented, Slider, Widget, num, r2, rng, usePlot, useStepper } from '@/widgets/kit';

const N = 3000, BURN = 300, BETA = 0.35, INTERCEPT = 0.3, STEPS = 30;
type Mode = 'exogeno' | 'retardada';
type RecordStep = { rho: number | null; beta: number; intercept: number; rawRho: number | null };
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/** OLS con intercepto en los datos cuasi-diferenciados, cuya constante es 1−ρ. */
function fit(x: number[], y: number[], rho: number | null): { intercept: number; beta: number } {
  const start = rho === null ? 0 : 1, n = x.length - start;
  const constant = rho === null ? 1 : 1 - rho;
  let sx = 0, sy = 0;
  for (let i = start; i < x.length; i++) {
    sx += x[i] - (rho === null ? 0 : rho * x[i - 1]);
    sy += y[i] - (rho === null ? 0 : rho * y[i - 1]);
  }
  const mx = sx / n, my = sy / n;
  let xx = 0, xy = 0;
  for (let i = start; i < x.length; i++) {
    const xt = x[i] - (rho === null ? 0 : rho * x[i - 1]) - mx;
    const yt = y[i] - (rho === null ? 0 : rho * y[i - 1]) - my;
    xx += xt * xt; xy += xt * yt;
  }
  const beta = xy / xx;
  return { beta, intercept: (my - beta * mx) / constant };
}

export function cochraneOrcutt(seed: number, rhoTrue: number, mode: Mode) {
  const random = rng(seed), x: number[] = [], y: number[] = [];
  let error = 0, previousY = 0;
  for (let t = 0; t < BURN + N; t++) {
    const innovation = random.normal(), externalX = random.normal();
    error = rhoTrue * error + innovation;
    const predictor = mode === 'retardada' ? previousY : externalX;
    const response = INTERCEPT + BETA * predictor + error;
    if (t >= BURN) { x.push(predictor); y.push(response); }
    previousY = response;
  }
  const initial = fit(x, y, null), records: RecordStep[] = [{ ...initial, rho: null, rawRho: null }];
  for (let k = 1; k <= STEPS; k++) {
    const previous = records[k - 1];
    let numerator = 0, denominator = 0;
    for (let t = 1; t < N; t++) {
      const e0 = y[t - 1] - previous.intercept - previous.beta * x[t - 1];
      const e1 = y[t] - previous.intercept - previous.beta * x[t];
      numerator += e1 * e0; denominator += e0 * e0;
    }
    const rawRho = numerator / denominator;
    const rho = clamp(rawRho, -.98, .98);
    records.push({ ...fit(x, y, rho), rho, rawRho });
  }
  return records;
}

function Lines({ records, step, rhoTrue, visible }: { records: RecordStep[]; step: number; rhoTrue: number; visible: string }) {
  const { sx, sy } = usePlot();
  const coords = (key: 'rho' | 'beta') => records.slice(0, step + 1).flatMap((record, i) => {
    const v = record[key];
    return v === null ? [] : [`${r2(sx(i))},${r2(sy(v))}`];
  }).join(' ');
  return <g>
    {visible !== 'beta' && <><line x1={r2(sx(0))} x2={r2(sx(STEPS))} y1={r2(sy(rhoTrue))} y2={r2(sy(rhoTrue))} stroke="var(--viz-1)" strokeDasharray="5 4" />
    <polyline points={coords('rho')} fill="none" stroke="var(--viz-1)" strokeWidth="2.5" /></>}
    {visible !== 'rho' && <><line x1={r2(sx(0))} x2={r2(sx(STEPS))} y1={r2(sy(BETA))} y2={r2(sy(BETA))} stroke="var(--viz-2)" strokeDasharray="5 4" />
    <polyline points={coords('beta')} fill="none" stroke="var(--viz-2)" strokeWidth="2.5" /></>}
    {records.slice(0, step + 1).map((record, i) => <g key={i}>
      {visible !== 'beta' && record.rho !== null && <circle cx={r2(sx(i))} cy={r2(sy(record.rho))} r="2.5" fill="var(--viz-1)" />}
      {visible !== 'rho' && <circle cx={r2(sx(i))} cy={r2(sy(record.beta))} r="2.5" fill="var(--viz-2)" />}
    </g>)}
  </g>;
}

export default function CochraneOrcuttIterations({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [mode, setMode] = useState<Mode>('exogeno');
  const [rhoTrue, setRhoTrue] = useState(.75);
  const [seed, setSeed] = useState(270303);
  const [visible, setVisible] = useState('all');
  const player = useStepper(STEPS + 1, { interval: 220 });
  const records = useMemo(() => cochraneOrcutt(seed, rhoTrue, mode), [seed, rhoTrue, mode]);
  const current = records[player.step], previous = records[Math.max(0, player.step - 1)];
  const values = records.flatMap(r => r.rho === null ? [r.beta] : [r.beta, r.rho]);
  const ymin = Math.min(0, ...values, BETA, rhoTrue) - .1;
  const ymax = Math.max(1, ...values, BETA, rhoTrue) + .1;
  const text = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0' };
  const clipped = records.some(r => r.rho !== r.rawRho);
  return <Widget layout="bottom" hint={english ? "Choose the regressor and play iterations on the same series." : "Elige el regresor y reproduce las iteraciones sobre la misma serie."}
    onReset={() => { setMode('exogeno'); setRhoTrue(.75); setSeed(270303); setVisible('all'); player.reset(); }}
    controls={<>
      <Segmented label={english ? "Regressor" : "Regresor"} value={mode} onChange={value => { setMode(value); player.reset(); }} options={[{ value: 'exogeno', label: english ? 'Exogenous' : 'Exógeno' }, { value: 'retardada', label: english ? 'lagged y' : 'y retardada' }]} />
      <Segmented label={english ? "Displayed parameter" : "Parámetro mostrado"} value={visible} onChange={setVisible} options={[{value:'all',label:english ? 'Both' : 'Ambos'},{value:'rho',label:'ρ'},{value:'beta',label:'β'}]} />
      <Slider label={english ? "True autocorrelation ρ" : "Autocorrelación verdadera ρ"} value={rhoTrue} min={.2} max={.9} step={.05} onChange={value => { setRhoTrue(value); player.reset(); }} format={v => num(v, 2)} />
      <Player stepper={player} label={step => step === 0 ? (english ? 'Initial OLS' : 'OLS inicial') : (english ? `Iteration ${step}` : `Iteración ${step}`)} />
      <Button onClick={() => { setSeed(s => s + 1); player.reset(); }}>{english ? 'New series' : 'Nueva serie'}</Button>
    </>}
    readouts={<>
      <Readout label={english ? "Iteration" : "Iteración"} value={String(player.step)} />
      <Readout label={english ? "Estimated ρ" : "ρ estimado"} value={current.rho === null ? (english ? 'Not yet estimated' : 'Aún no estimado') : num(current.rho, 3)} emphasis />
      <Readout label={english ? "Estimated β" : "β estimado"} value={num(current.beta, 3)} />
      <Readout label={english ? "Change in β" : "Cambio en β"} value={player.step ? num(current.beta - previous.beta, 4) : (english ? 'Initial' : 'Inicial')} />
      <Readout label={english ? "True ρ" : "ρ verdadero"} value={num(rhoTrue, 2)} />
      <Readout label={english ? "True β" : "β verdadero"} value={num(BETA, 2)} />
      <Readout label={english ? "Seed" : "Semilla"} value={String(seed)} />
    </>}>
    <p style={text}>{english ? "Each point is computed on the same series. Dashed lines are the generator’s true parameters; convergence only means the iterations stop moving." : <> Cada punto es un cálculo sobre la misma serie. Las líneas discontinuas son los parámetros verdaderos del generador; converger solo significa que las iteraciones dejan de moverse.</>}</p>
    <Plot x={[0, STEPS]} y={[ymin, ymax]} equal={false} height={260} xLabel={english ? "Iteration" : "Iteración"} yLabel={english ? "Estimate" : "Estimación"} margin={{ left: 48, bottom: 42, right: 16, top: 12 }} ariaLabel={english ? "Rho and beta paths during Cochrane–Orcutt; dashed lines show true parameters" : "Trayectorias de rho y beta durante Cochrane-Orcutt; líneas discontinuas indican los parámetros verdaderos"}>
      <Lines records={records} step={player.step} rhoTrue={rhoTrue} visible={visible} />
    </Plot>
    <Legend items={[...(visible !== 'beta' ? [{ label: english ? 'estimated and true ρ' : 'ρ estimado y verdadero', color: 'var(--viz-1)' }] : []), ...(visible !== 'rho' ? [{ label: english ? 'estimated and true β' : 'β estimado y verdadero', color: 'var(--viz-2)' }] : [])]} />
    <p style={text}>{english ? <> Reproducible model: uₜ = ρuₜ₋₁ + εₜ, yₜ = 0.3 + 0.35xₜ + uₜ, with independent normal innovations of variance 1. Discard {BURN} initial steps and retain {N} observations. In exogenous mode xₜ is independent normal; in dynamic mode xₜ = yₜ₋₁.</> : <> Modelo reproducible: uₜ = ρuₜ₋₁ + εₜ, yₜ = 0,3 + 0,35xₜ + uₜ, con innovaciones normales independientes de varianza 1. Se descartan {BURN} pasos iniciales y se conservan {N} observaciones. En modo exógeno, xₜ es normal independiente; en modo dinámico, xₜ = yₜ₋₁.</>}</p>
    <p style={text}>{english ? <> Starting from OLS, each iteration estimates ρ by Σeₜeₜ₋₁/Σeₜ₋₁² and regresses yₜ−ρyₜ₋₁ on constant 1−ρ and xₜ−ρxₜ₋₁. The first observation is discarded: this is Cochrane–Orcutt, not Prais–Winsten. To keep the transformation stable ρ is limited to [−0.98, 0.98]; {clipped ? 'the limit was reached in this series.' : 'the limit was not reached in this series.'}</> : <> Desde OLS, cada iteración estima ρ por Σeₜeₜ₋₁/Σeₜ₋₁² y ajusta yₜ−ρyₜ₋₁ sobre la constante 1−ρ y xₜ−ρxₜ₋₁. Se descarta la primera observación: es Cochrane-Orcutt, no Prais-Winsten. Para mantener la transformación estable se limita ρ al intervalo [−0,98, 0,98]; {clipped ? 'el límite se ha activado en esta serie.' : 'no se ha activado el límite en esta serie.'}</>}</p>
    <p style={text}>{english ? "With lagged y the regressor shares history with uₜ: initial regression lacks strict exogeneity. In this simple AR(1) model the reduced form can swap roots β and ρ; the algorithm can stabilize near the wrong root. Strict exogeneity is a common sufficient condition, not necessary for all dynamic regressions. One series or fixed point alone does not prove consistency." : <> Con y retardada el regresor comparte historia con uₜ: la regresión inicial no tiene exogeneidad estricta. En este modelo AR(1) sencillo, la forma reducida puede intercambiar las raíces β y ρ; el algoritmo puede estabilizarse cerca de la raíz equivocada. La exogeneidad estricta es una condición suficiente habitual, no necesaria para toda regresión dinámica. Una serie o un punto fijo no demuestra por sí solo consistencia.</>}</p>
  </Widget>;
}
