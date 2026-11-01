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

export default function SignalToNoiseDial() {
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
    { name: 'Observaciones', color: 'var(--ink-3)', points: data.observations.map((v, i) => [i, v]) },
    { name: 'Estado simulado', color: 'var(--viz-3)', dashed: true, points: data.state.map((v, i) => [i, v]) },
    { name: 'Filtro', color: 'var(--viz-1)', points: result.filtered.map((v, i) => [i, v]) },
    { name: 'Suavizador', color: 'var(--viz-2)', points: result.smoothed.map((v, i) => [i, v]) },
  ];
  const likelihoodSeries: Series[] = [{
    name: 'Log-verosimilitud',
    color: 'var(--viz-4)',
    points: likelihood.grid.map((item) => [item.logQ, item.value]),
  }];
  return <Widget
    hint="Compara filtro y suavizador al variar q; después busca la máxima verosimilitud en la misma muestra."
    onReset={() => { setLogQ(-1.3); setSeed(INITIAL_SEED); }}
    controls={<>
      <Slider label="log₁₀(q), con q = varianza de estado / varianza de observación" value={logQ} min={-4} max={2} step={0.1} onChange={setLogQ} format={(v) => num(v, 1)} />
      <Button onClick={() => setSeed((s) => s + 1)}>Nueva muestra</Button>
    </>}
    readouts={<>
      <Readout label="Razón q seleccionada" value={num(10 ** logQ, 4)} />
      <Readout label="Ganancia estacionaria" value={num(result.gain, 3)} emphasis />
      <Readout label="Log-verosimilitud seleccionada" value={num(result.logLikelihood, 2)} />
      <Readout label="Máximo en la rejilla: q" value={num(10 ** likelihood.best.logQ, 4)} />
    </>}>
    <div style={{ minWidth: 0 }}>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>La misma muestra de {N} observaciones permanece fija al cambiar q. El estado verdadero solo se conoce porque esta serie se simula.</p>
      <LineChart series={plot} x={{ label: 'instante' }} height={245} hover={false} endDots={false} />
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>Log-verosimilitud en la rejilla, con varianza de observación fijada en 1.</p>
      <LineChart series={likelihoodSeries} x={{ label: 'log₁₀(q)' }} marker={logQ} height={190} hover={false} endDots={false} />
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>Modelo generador: estado inicial 0, incrementos normales independientes de varianza {TRUE_Q} y ruido de observación normal independiente de varianza 1. El filtro usa media inicial 0 y varianza inicial {PRIOR_VARIANCE}; es un prior propio amplio, no una inicialización difusa exacta.</p>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>El filtro de cada fecha usa solo datos hasta esa fecha; el suavizador también usa observaciones posteriores. Para q muy pequeño, el suavizador se acerca a un nivel casi constante, condicionado por el prior; para q grande, ambos siguen más de cerca las observaciones. El máximo se busca solo en la rejilla mostrada.</p>
    </div>
  </Widget>;
}
