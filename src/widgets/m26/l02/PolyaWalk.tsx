import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, LineChart, rng, num, pct } from '@/widgets/kit';

const MAX_STEPS = 400;
const WALKERS = 120;
const COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-5)'];
type Dimension = '1' | '2' | '3';
type Point = [number, number];

/** Sumas exactas de probabilidades de retorno, salvo redondeo de coma flotante. */
function returnSums(): number[][] {
  const half = MAX_STEPS / 2;
  // a[k] = P(S_{2k}=0) en una dimensión; la recurrencia evita factoriales grandes.
  const a = [1];
  for (let k = 1; k <= half; k++) a.push(a[k - 1] * (2 * k - 1) / (2 * k));
  const sums = Array.from({ length: 3 }, () => [1]);
  for (let n = 1; n <= half; n++) {
    // En 2D la probabilidad de retorno es a[n]^2.
    // En 3D, condiciona por el número K de pasos sobre el primer eje:
    // K ~ Bin(2n, 1/3). Para K=2k, las otras coordenadas forman un paseo 2D.
    let binom = Math.pow(2 / 3, 2 * n);
    let p3 = 0;
    for (let k = 0; k <= 2 * n; k++) {
      if (k % 2 === 0) p3 += binom * a[k / 2] * a[n - k / 2] ** 2;
      if (k < 2 * n) binom *= (2 * n - k) / (2 * (k + 1));
    }
    const probs = [a[n], a[n] ** 2, p3];
    for (let d = 0; d < 3; d++) {
      sums[d].push(sums[d][sums[d].length - 1]); // en tiempo impar no hay retorno
      sums[d].push(sums[d][sums[d].length - 1] + probs[d]);
    }
  }
  return sums;
}

interface Sample {
  firstReturns: number[];
  trajectory: number[][];
  visits: number[];
}

/** Cada paso elige uniformemente uno de los 2d vecinos de la retícula. */
function simulate(d: number, seed: number): Sample {
  const random = rng(seed + d * 10007);
  const firstReturns: number[] = [];
  const trajectory = Array.from({ length: d }, () => [0]);
  const visits = [0];
  for (let walker = 0; walker < WALKERS; walker++) {
    const position = Array<number>(d).fill(0);
    let first = Infinity;
    let count = 0;
    for (let n = 1; n <= MAX_STEPS; n++) {
      const direction = random.int(0, 2 * d - 1);
      position[Math.floor(direction / 2)] += direction % 2 === 0 ? 1 : -1;
      if (position.every((x) => x === 0)) {
        count++;
        if (first === Infinity) first = n;
      }
      if (walker === 0) {
        for (let j = 0; j < d; j++) trajectory[j].push(position[j]);
        visits.push(count);
      }
    }
    firstReturns.push(first);
  }
  return { firstReturns, trajectory, visits };
}

export default function PolyaWalk({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [horizon, setHorizon] = useState(200);
  const [dimension, setDimension] = useState<Dimension>('2');
  const [seed, setSeed] = useState(1);
  const sums = useMemo(returnSums, []);
  const samples = useMemo(() => [1, 2, 3].map((d) => simulate(d, 260200 + seed)), [seed]);
  const selected = samples[Number(dimension) - 1];
  const partialSeries = sums.map((values, i) => ({
    name: `${i + 1}D`, color: COLORS[i],
    points: values.slice(0, horizon + 1).map((value, n): Point => [n, value]),
  }));
  const pathSeries = selected.trajectory.map((values, i) => ({
    name: `${en ? "Coordinate " : "Coordenada "}${i + 1}`, color: COLORS[i],
    points: values.slice(0, horizon + 1).map((value, n): Point => [n, value]),
  }));
  const noReturn = samples.map((sample) => sample.firstReturns.filter((n) => n > horizon).length);

  return (
    <Widget locale={locale}
      hint={tr("Aumenta el horizonte y compara las tres sumas. Después cambia la semilla para ver otra muestra de paseos.")}
      onReset={() => { setHorizon(200); setDimension('2'); setSeed(1); }}
      controls={
        <>
          <Slider label={tr("Horizonte en pasos")} value={horizon} min={20} max={MAX_STEPS} step={10} onChange={setHorizon} />
          <Segmented label={tr("Trayectoria individual")} value={dimension} onChange={setDimension} options={[
            { value: '1', label: '1D' }, { value: '2', label: '2D' }, { value: '3', label: '3D' },
          ]} />
          <Slider label={tr("Muestra reproducible")} value={seed} min={1} max={10} step={1} onChange={setSeed} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Retornos de la trayectoria mostrada")} value={String(selected.visits[horizon])} />
          {[0, 1, 2].map((i) => <Readout key={i} label={`${i + 1}${en ? "D: no return by the horizon" : "D: sin retorno hasta el horizonte"}`} value={`${noReturn[i]}/${WALKERS} (${pct(noReturn[i] / WALKERS, 1)})`} color={COLORS[i]} />)}
        </>
      }
    >
      <div style={{ padding: '0.3rem 0.25rem 0', minWidth: 0 }}>
        <p style={{ margin: '0 0 0.5rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Trayectoria elegida: coordenadas frente al tiempo. Hay retorno solo cuando todas valen cero a la vez.")}{""}</p>
        <LineChart series={pathSeries} x={{ label: tr("pasos"), domain: [0, horizon] }} y={{ label: tr("coordenada") }} height={210} endDots={false} hover={false} />
        <p style={{ margin: '0.9rem 0 0.5rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Suma exacta de probabilidades de retorno hasta cada paso, incluida la visita inicial:")}{""}</p>
        <LineChart series={partialSeries} x={{ label: tr("pasos"), domain: [0, horizon] }} y={{ label: tr("visitas esperadas") }} height={230} endDots={false} hover={false} />
        <p style={{ margin: '0.6rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
          {"\n          "}{tr("En el paso")}{" "}{horizon}{""}{tr(", las sumas son")}{" "}{sums.map((v) => num(v[horizon], 3)).join(', ')} {" "}{tr("para 1D, 2D y 3D. Cada contador usa")}{" "}{WALKERS} {" "}{tr("paseos independientes por dimensión. «Sin retorno» significa solo hasta el horizonte observado: esos paseos podrían regresar después. La simulación finita no demuestra el comportamiento límite.")}{"\n        "}</p>
      </div>
    </Widget>
  );
}
