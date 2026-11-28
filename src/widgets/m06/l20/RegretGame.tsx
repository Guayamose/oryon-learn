import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Callout, RichText, LineChart, useNarrow, num } from '@/widgets/kit';
import { regretRun, COL } from './lib';

/*
  Interactivo 5 de m06-l20: el regret en vivo.
  Pregunta: ¿cuánto pierde un método online frente a la mejor decisión fija mirando atrás, y cómo cambia si los gradientes son dispersos?
  Veinte parámetros en el cubo [−1, 1]^20 reciben pérdidas lineales f_t(x) = g_t·x. El rasgo i aparece con probabilidad 0.9 i^(−s)
  (g_{t,i} = ±1 si aparece, 0 si no) y el signo es +1 con probabilidad q. Se comparan GD online (un solo paso η/√t para todas las coordenadas) y AdaGrad
  (paso η/√(Σ g²) por coordenada) con el regret R_t = Σ f_s(x_s) − mín_x Σ f_s(x), que aquí se calcula exacto.
*/

const D = 20;
const SEED = 5;

export default function RegretGame({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [s, setS] = useState(1.5);
  const [q, setQ] = useState(0.7);
  const [T, setT] = useState('2000');
  const [logO, setLogO] = useState(0);
  const [logA, setLogA] = useState(0);
  const narrow = useNarrow();

  const Tn = Number(T);
  const multO = Math.pow(10, logO);
  const multA = Math.pow(10, logA);

  const run = useMemo(() => regretRun(D, Tn, s, q, multO, multA, SEED), [Tn, s, q, multO, multA]);

  const tune = () => {
    // rejilla logarítmica: mejor paso final de cada método sobre este mismo flujo
    let bo = { v: Infinity, e: 0 };
    let ba = { v: Infinity, e: 0 };
    for (let j = -6; j <= 6; j++) {
      const e = j / 4;
      const r = regretRun(D, Tn, s, q, Math.pow(10, e), Math.pow(10, e), SEED);
      if (r.ogd[Tn] < bo.v) bo = { v: r.ogd[Tn], e };
      if (r.ada[Tn] < ba.v) ba = { v: r.ada[Tn], e };
    }
    setLogO(bo.e);
    setLogA(ba.e);
  };

  const stride = Math.max(1, Math.floor(Tn / 200));
  const series = (arr: number[]) => arr.map((v, i) => [i, v] as [number, number]).filter((_, i) => i % stride === 0 || i === arr.length - 1);
  const rO = run.ogd[Tn];
  const rA = run.ada[Tn];
  const struct = run.sumSqrt / run.rootDSum;

  let status: { tone: 'info' | 'good' | 'warn'; text: string };
  if (en) {
  if (rA < 0.85 * rO) {
    status = { tone: 'good', text: `AdaGrad has ${num(100 * (1 - rA / rO), 0)} % less regret: rare features receive large steps and frequent ones small steps, while online GD has one step for all and cannot do both at once.` };
  } else if (rO < 0.85 * rA) {
    status = { tone: 'warn', text: 'Online GD wins with these steps. Press “Tune”: with each method’s best step, or more unequal features, AdaGrad regains its advantage.' };
  } else if (struct > 0.95) {
    status = { tone: 'info', text: 'With similarly frequent features there is nothing to adapt: AdaGrad’s step, $\\eta/\\sqrt{n_i}$, is almost the same for every coordinate, the ratio $\\sum_i\\sqrt{n_i}/\\sqrt{d\\sum_i n_i}$ is close to 1 and both methods lose the same amount.' };
  } else {
    status = { tone: 'info', text: 'With these steps both methods lose about the same. Press “Tune” to compare each at its best step.' };
  }
  } else {
  if (rA < 0.85 * rO) {
    status = { tone: 'good', text: `AdaGrad lleva un ${num(100 * (1 - rA / rO), 0)} % menos de regret: los rasgos raros reciben pasos grandes y los frecuentes, pequeños, y GD online, con un solo paso para todos, no puede dar las dos cosas a la vez.` };
  } else if (rO < 0.85 * rA) {
    status = { tone: 'warn', text: 'GD online gana con estos pasos. Pulsa «Afinar»: con el mejor paso de cada uno, o con rasgos más desiguales, la ventaja vuelve a AdaGrad.' };
  } else if (struct > 0.95) {
    status = { tone: 'info', text: 'Con rasgos de frecuencia parecida no hay nada que adaptar: el paso de AdaGrad, $\\eta/\\sqrt{n_i}$, es casi el mismo en todas las coordenadas, el cociente $\\sum_i\\sqrt{n_i}/\\sqrt{d\\sum_i n_i}$ vale casi 1 y los dos métodos pierden lo mismo.' };
  } else {
    status = { tone: 'info', text: 'Con estos pasos los dos métodos pierden algo parecido. Pulsa «Afinar» para compararlos cada uno con su mejor paso.' };
  }
  }

  const reset = () => {
    setS(1.5);
    setQ(0.7);
    setT('2000');
    setLogO(0);
    setLogA(0);
  };

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Compare regret with default steps, press “Tune” to give each method its best step, and change feature-frequency inequality s." : "Compara el regret con los pasos por defecto, pulsa «Afinar» para dar a cada método su mejor paso y cambia la desigualdad s entre rasgos."}
      controls={
        <>
          <Segmented<string> label={en ? "Rounds $T$" : "Rondas $T$"} value={T} onChange={setT} options={[{ value: '500', label: '500' }, { value: '2000', label: '2000' }, { value: '5000', label: '5000' }]} />
          <Slider label={en ? "Frequency inequality $s$" : "Desigualdad de frecuencias $s$"} value={s} min={0} max={2.5} step={0.05} onChange={setS} format={(v) => num(v, 2)} />
          <Slider label={en ? "Sign bias $q$" : "Sesgo de los signos $q$"} value={q} min={0.5} max={0.95} step={0.01} onChange={setQ} format={(v) => num(v, 2)} />
          <Slider label={en ? "Online GD step scale" : "Escala del paso de GD online"} value={logO} min={-2} max={2} step={0.01} onChange={setLogO} format={(v) => `×${num(Math.pow(10, v), 2)}`} color={COL.sgd} />
          <Slider label={en ? "AdaGrad step scale" : "Escala del paso de AdaGrad"} value={logA} min={-2} max={2} step={0.01} onChange={setLogA} format={(v) => `×${num(Math.pow(10, v), 2)}`} color={COL.adagrad} />
          <Button onClick={tune} variant="primary" title={en ? "Best step scale for each method on this stream" : "Mejor escala de paso de cada método en este flujo"}>{en ? 'Tune both steps' : 'Afinar los dos pasos'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={`${en ? 'Online GD regret at' : 'Regret de GD online en'} $T = ${Tn}$`} value={num(rO, 0)} color={COL.sgd} emphasis />
          <Readout label={`${en ? 'AdaGrad regret at' : 'Regret de AdaGrad en'} $T = ${Tn}$`} value={num(rA, 0)} color={COL.adagrad} emphasis />
          <Readout label="$\sum_i\sqrt{n_i}$ (AdaGrad)" value={num(run.sumSqrt, 1)} />
          <Readout label="$\sqrt{d\sum_i n_i}$ (GD online)" value={num(run.rootDSum, 1)} />
          <Readout label={en ? "Ratio of the two" : "Cociente de ambas"} value={num(struct, 2)} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', marginBottom: 2 }}>
          <RichText text={en ? "Cumulative regret $R_t$ against the best fixed decision" : "Regret acumulado $R_t$ frente a la mejor decisión fija"} />
        </div>
        <LineChart
          height={narrow ? 220 : 300}
          series={[
            { name: 'GD online', color: COL.sgd, points: series(run.ogd) },
            { name: 'AdaGrad', color: COL.adagrad, points: series(run.ada) },
          ]}
          x={{ label: en ? 'round t' : 'ronda t', domain: [0, Tn] }}
          y={{ label: 'regret', domain: [Math.min(0, Math.min(...run.ogd, ...run.ada) * 1.1), Math.max(10, Math.max(...run.ogd, ...run.ada) * 1.08)] }}
        />
        <div style={{ fontSize: '0.78rem', color: 'var(--ink-3)', marginTop: 6 }}>
          <RichText text={`$n_i$ ${en ? 'is the number of rounds in which feature $i$ has nonzero gradient' : 'es el número de rondas en que el rasgo $i$ tiene gradiente no nulo'}: ${run.counts.slice(0, 5).join(', ')}, ... ${en ? 'for the five most frequent and' : 'para los cinco más frecuentes y'} ${run.counts[D - 1]} ${en ? 'for the rarest' : 'para el más raro'}.`} />
        </div>
      </div>
    </Widget>
  );
}
