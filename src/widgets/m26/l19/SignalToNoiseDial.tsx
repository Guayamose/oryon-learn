import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, LineChart, Readout, Slider, Widget, num, rng, type Series } from '@/widgets/kit';

const N = 80;
const TRUE_Q = 0.05;
const R = 1;
const PRIOR_VARIANCE = 100;
const INITIAL_SEED = 2619;

type Result = { filtered: number[]; smoothed: number[]; logLikelihood: number; gain: number };

/** Genera una sola trayectoria de nivel local, independiente del q que se ajusta. */
function sample(seed: number): { observations: number[]; state: number[] } {
  const random = rng(seed);
  let x = 0;
  const observations: number[] = [];
  const state: number[] = [];
  for (let t = 0; t < N; t++) {
    if (t > 0) x += Math.sqrt(TRUE_Q) * random.normal();
    state.push(x);
    observations.push(x + Math.sqrt(R) * random.normal());
  }
  return { observations, state };
}

/** Filtro escalar y suavizador RTS con prior finito y todos los datos observados. */
function kalman(observations: number[], q: number): Result {
  let mean = 0;
  let variance = PRIOR_VARIANCE;
  let logLikelihood = 0;
  const filtered: number[] = [];
  const filteredVariance: number[] = [];
  const predicted: number[] = [];
  const predictedVariance: number[] = [];
  for (let t = 0; t < observations.length; t++) {
    if (t > 0) variance += q;
    predicted.push(mean);
    predictedVariance.push(variance);
    const innovation = observations[t] - mean;
    const innovationVariance = variance + R;
    const gain = variance / innovationVariance;
    logLikelihood -= 0.5 * (Math.log(2 * Math.PI * innovationVariance) + innovation * innovation / innovationVariance);
    mean += gain * innovation;
    variance = (1 - gain) * variance;
    filtered.push(mean);
    filteredVariance.push(variance);
  }
  const smoothed = filtered.slice();
  for (let t = observations.length - 2; t >= 0; t--) {
    const gain = filteredVariance[t] / predictedVariance[t + 1];
    smoothed[t] = filtered[t] + gain * (smoothed[t + 1] - predicted[t + 1]);
  }
  const gain = (Math.sqrt(q * q + 4 * q) - q) / 2;
  return { filtered, smoothed, logLikelihood, gain };
}

export default function SignalToNoiseDial({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [logQ, setLogQ] = useState(-1.3);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const data = useMemo(() => sample(seed), [seed]);
  const result = useMemo(() => kalman(data.observations, 10 ** logQ), [data, logQ]);
  const likelihood = useMemo(() => {
    const grid = Array.from({ length: 61 }, (_, i) => {
      const lq = -4 + i / 10;
      return { logQ: lq, value: kalman(data.observations, 10 ** lq).logLikelihood };
    });
    return { grid, best: grid.reduce((a, b) => b.value > a.value ? b : a) };
  }, [data]);
  const plot: Series[] = [
    { name: tr("Observaciones"), color: 'var(--ink-3)', points: data.observations.map((v, i) => [i, v]) },
    { name: tr("Estado simulado"), color: 'var(--viz-3)', dashed: true, points: data.state.map((v, i) => [i, v]) },
    { name: tr("Filtro"), color: 'var(--viz-1)', points: result.filtered.map((v, i) => [i, v]) },
    { name: tr("Suavizador"), color: 'var(--viz-2)', dashed: true, points: result.smoothed.map((v, i) => [i, v]) },
  ];
  const likelihoodSeries: Series[] = [{
    name: tr("Log-verosimilitud"),
    color: 'var(--viz-4)',
    points: likelihood.grid.map((item) => [item.logQ, item.value]),
  }];
  return <Widget locale={locale}
    hint={tr("Compara filtro y suavizador al variar q; después busca la máxima verosimilitud en la misma muestra.")}
    onReset={() => { setLogQ(-1.3); setSeed(INITIAL_SEED); }}
    controls={<>
      <Slider label={tr("log₁₀(q), con q = varianza de estado / varianza de observación")} value={logQ} min={-4} max={2} step={0.1} onChange={setLogQ} format={(v) => num(v, 1)} />
      <Button onClick={() => setSeed((s) => s + 1)}>{""}{tr("Nueva muestra")}{""}</Button>
    </>}
    readouts={<>
      <Readout label={tr("Razón q seleccionada")} value={num(10 ** logQ, 4)} />
      <Readout label={tr("Ganancia estacionaria")} value={num(result.gain, 3)} emphasis />
      <Readout label={tr("Log-verosimilitud seleccionada")} value={num(result.logLikelihood, 2)} />
      <Readout label={tr("Máximo en la rejilla: q")} value={num(10 ** likelihood.best.logQ, 4)} />
    </>}>
    <div style={{ minWidth: 0 }}>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("La misma muestra de")}{" "}{N} {""}{tr("observaciones permanece fija al cambiar q. El estado verdadero solo se conoce porque esta serie se simula.")}{""}</p>
      <LineChart series={plot} x={{ label: tr("instante") }} height={245} hover={false} endDots={false} />
      <details><summary>{en ? 'Values by time' : 'Valores por instante'}</summary><div role="region" tabIndex={0} aria-label={en ? 'Values by time, horizontally scrollable' : 'Valores por instante, desplazamiento horizontal'} style={{overflowX:'auto',maxHeight:280,overflowY:'auto'}}><table style={{display:'table',width:'max-content',maxWidth:'none',overflow:'visible',whiteSpace:'nowrap'}}><thead><tr>{(en ? ['Time','Observation','Simulated state','Filter','Smoother'] : ['Instante','Observación','Estado simulado','Filtro','Suavizador']).map((label, i) => <th scope="col" key={label} style={{position:'sticky',top:0,left:i === 0 ? 0 : undefined,zIndex:i === 0 ? 2 : 1,background:'var(--surface)'}}>{label}</th>)}</tr></thead><tbody>{data.observations.map((value, i) => <tr key={i}><th scope="row" style={{position:'sticky',left:0,zIndex:1,background:'var(--surface)'}}>{i}</th><td>{num(value,3)}</td><td>{num(data.state[i],3)}</td><td>{num(result.filtered[i],3)}</td><td>{num(result.smoothed[i],3)}</td></tr>)}</tbody></table></div></details>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Log-verosimilitud en la rejilla, con varianza de observación fijada en 1.")}{""}</p>
      <LineChart series={likelihoodSeries} x={{ label: 'log₁₀(q)' }} marker={logQ} height={190} hover={false} endDots={false} />
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Modelo generador: estado inicial 0, incrementos normales independientes de varianza")}{" "}{TRUE_Q} {""}{tr("y ruido de observación normal independiente de varianza 1. El filtro usa media inicial 0 y varianza inicial")}{" "}{PRIOR_VARIANCE}{""}{tr("; es un prior propio amplio, no una inicialización difusa exacta.")}{""}</p>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("El filtro de cada fecha usa solo datos hasta esa fecha; el suavizador también usa observaciones posteriores. Para q muy pequeño, el suavizador se acerca a un nivel casi constante, condicionado por el prior; para q grande, ambos siguen más de cerca las observaciones. El máximo se busca solo en la rejilla mostrada.")}{""}</p>
    </div>
  </Widget>;
}
