import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Callout, Curve, Legend, Player, Plot, Readout, Segment, Slider, Widget, num, rng, useStepper, type Vec2 } from '@/widgets/kit';

const MAX_TIME = 400;
const INITIAL_SEED = 2608;
const STEP_TIME = 4;

type Snapshot = {
  time: number;
  count: number;
  area: number;
  waitSum: number;
  started: number;
  arrived: number;
  departed: number;
  busy: boolean;
};

/**
 * Simulación por sucesos de una M/M/1 FCFS, inicialmente vacía. Se guarda
 * el área exacta bajo N(t) y la espera solo al comenzar cada servicio. Las
 * esperas de quienes siguen en cola en el horizonte están censuradas.
 */
function simulate(lambda: number, mu: number, seed: number): Snapshot[] {
  const random = rng(seed);
  const exponential = (rate: number) => -Math.log1p(-random.uniform()) / rate;
  let time = 0;
  let count = 0;
  let area = 0;
  let waitSum = 0;
  let started = 0;
  let arrived = 0;
  let departed = 0;
  let busy = false;
  let nextArrival = exponential(lambda);
  let nextDeparture = Infinity;
  const waiting: number[] = [];
  let head = 0;
  const snapshots: Snapshot[] = [{ time, count, area, waitSum, started, arrived, departed, busy }];
  while (Math.min(nextArrival, nextDeparture) <= MAX_TIME) {
    const arrival = nextArrival < nextDeparture;
    const next = arrival ? nextArrival : nextDeparture;
    area += count * (next - time);
    time = next;
    if (arrival) {
      arrived++;
      count++;
      nextArrival = time + exponential(lambda);
      if (busy) waiting.push(time);
      else {
        busy = true;
        started++;
        nextDeparture = time + exponential(mu);
      }
    } else {
      departed++;
      count--;
      if (head < waiting.length) {
        waitSum += time - waiting[head++];
        started++;
        nextDeparture = time + exponential(mu);
      } else {
        busy = false;
        nextDeparture = Infinity;
      }
    }
    snapshots.push({ time, count, area, waitSum, started, arrived, departed, busy });
  }
  return snapshots;
}

/** Estado y promedio temporal calculados sobre el prefijo observado, sin mirar las esperas futuras. */
function atTime(events: Snapshot[], horizon: number): { snapshot: Snapshot; meanCount: number | null; path: Vec2[]; maxCount: number } {
  const path: Vec2[] = [[0, 0]];
  let current = events[0];
  let maxCount = 0;
  for (let i = 1; i < events.length && events[i].time <= horizon; i++) {
    const next = events[i];
    path.push([next.time, current.count], [next.time, next.count]);
    current = next;
    maxCount = Math.max(maxCount, current.count);
  }
  path.push([horizon, current.count]);
  const meanCount = horizon > 0 ? (current.area + current.count * (horizon - current.time)) / horizon : null;
  return { snapshot: current, meanCount, path, maxCount };
}

/** Una realización revela cómo saturación y censura afectan las medias frente al equilibrio M/M/1. */
export default function MM1Queue({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [lambda, setLambda] = useState(8);
  const [mu, setMu] = useState(10);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const player = useStepper(MAX_TIME / STEP_TIME + 1, { interval: 140, startAtEnd: true });
  const horizon = player.step * STEP_TIME;
  const events = useMemo(() => simulate(lambda, mu, seed), [lambda, mu, seed]);
  const view = useMemo(() => atTime(events, horizon), [events, horizon]);
  const { snapshot } = view;
  const stable = lambda < mu;
  const rho = lambda / mu;
  const equilibriumL = stable ? rho / (1 - rho) : null;
  const equilibriumWq = stable ? rho / (mu - lambda) : null;
  const observedWait = snapshot.started ? snapshot.waitSum / snapshot.started : null;
  const censored = snapshot.count - Number(snapshot.busy);
  const ymax = Math.max(2, view.maxCount, equilibriumL ?? 0) * 1.12;
  const xmax = Math.max(STEP_TIME, horizon);
  const show = (value: number | null, digits = 2) => value === null ? tr("No disponible") : num(value, digits);

  return (
    <Widget locale={locale}
      layout="bottom"
      hint={tr("Cambia las tasas y recorre la línea de tiempo. Acerca la carga a 1 y observa la variabilidad y las esperas censuradas.")}
      onReset={() => { setLambda(8); setMu(10); setSeed(INITIAL_SEED); player.setPlaying(false); player.setStep(MAX_TIME / STEP_TIME); }}
      controls={
        <>
          <Slider label={tr("Llegadas λ por hora")} value={lambda} min={1} max={12} step={0.5} onChange={setLambda} />
          <Slider label={tr("Servicios μ por hora")} value={mu} min={2} max={12} step={0.5} onChange={setMu} />
          <Button onClick={() => setSeed((value) => value + 1)}>{""}{tr("Nueva trayectoria")}{""}</Button>
          <Player locale={locale} stepper={player} label={(step) => `${step * STEP_TIME} h`} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Carga ofrecida λ / μ")} value={num(rho, 2)} />
          <Readout label={tr("Número actual en el sistema")} value={String(snapshot.count)} />
          <Readout label={tr("Media temporal observada en el sistema")} value={show(view.meanCount)} />
          <Readout label={tr("Media estacionaria en el sistema")} value={stable ? show(equilibriumL) : tr("No existe")} />
          <Readout label={tr("Espera en cola observada al iniciar servicio")} value={observedWait === null ? tr("Sin servicios iniciados") : `${num(observedWait, 3)} h`} />
          <Readout label={tr("Espera media estacionaria en cola")} value={stable ? `${num(equilibriumWq!, 3)} h` : tr("No existe")} />
          <Readout label={tr("Esperas todavía censuradas")} value={String(censored)} />
          <Readout label={tr("Servicios iniciados")} value={String(snapshot.started)} />
          <Readout label={tr("Semilla")} value={String(seed)} />
          {!stable && <Callout tone="warn">{""}{tr("Con λ ≥ μ la cola infinita no tiene distribución estacionaria. Las medias mostradas proceden solo del horizonte finito.")}{""}</Callout>}
        </>
      }
    >
      <Plot x={[-0.03 * xmax, 1.03 * xmax]} y={[-0.04 * ymax, ymax]} equal={false} height={260} margin={{ left: 42, right: 16, top: 12, bottom: 25 }} grid="major" xStep={Math.max(STEP_TIME, Math.ceil(xmax / 50) * 10)} ariaLabel={tr("Número de clientes en el sistema a lo largo del tiempo")}>
        {equilibriumL !== null && <Segment from={[0, equilibriumL]} to={[xmax, equilibriumL]} color="var(--ink-2)" width={1.5} dashed />}
        <Curve points={view.path} color="var(--viz-1)" width={2} />
      </Plot>
      <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Tiempo en horas; el eje vertical cuenta clientes en el sistema")}{""}</div>
      <Legend items={[
        { label: tr("Trayectoria de la cola"), color: 'var(--viz-1)', kind: 'line' },
        ...(stable ? [{ label: tr("Media estacionaria L"), color: 'var(--ink-2)', kind: 'dash' as const }] : []),
      ]} />
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0.5rem 0' }}>
        {"\n        "}{tr("La cadena empieza vacía; la media temporal integra exactamente el número en servicio y en cola durante el intervalo observado. Por eso puede tardar en parecerse al equilibrio, sobre todo cerca de la saturación. El reproductor vuelve a mostrar el mismo historial para la semilla indicada.")}{"\n      "}</p>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem 0.5rem 0' }}>
        {"\n        "}{tr("La media de espera usa solo clientes que ya empezaron servicio, incluidos los que esperaron cero. Quienes aún esperan al final están censurados y no aparecen en esa media; puede resultar sesgada, especialmente con cola creciente. Las fórmulas estacionarias requieren λ < μ: L = ρ/(1 − ρ) cuenta clientes, mientras que Wq = ρ/(μ − λ) mide horas de espera en cola, sin incluir el servicio.")}{"\n      "}</p>
    </Widget>
  );
}
