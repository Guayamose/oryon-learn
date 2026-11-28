import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Callout, Curve, Legend, Plot, Readout, Slider, Widget, num, pct, r2, rng, usePlot, type Vec2 } from '@/widgets/kit';

const HORIZON = 20;
const REPLICATES = 120;
const SHOWN = 12;
const MAX_REACTIONS = 2000;
const GRID = 80;
type Event = { time: number; value: number };
type Run = { events: Event[]; complete: boolean; end: number };

/** Reacciones exactas: ∅→A, A→∅ y 2A→∅ con propensiones de masa de acción. */
function simulate(initial: number, birth: number, death: number, dimer: number, random: ReturnType<typeof rng>): Run {
  let time = 0;
  let x = initial;
  const events: Event[] = [{ time, value: x }];
  for (let count = 0; count < MAX_REACTIONS; count++) {
    const a0 = birth;
    const a1 = death * x;
    const a2 = dimer * x * (x - 1) / 2;
    const total = a0 + a1 + a2;
    if (total === 0) return { events, complete: true, end: HORIZON };
    let u = 0;
    while (u === 0) u = random.uniform();
    const next = time - Math.log(u) / total;
    if (next > HORIZON) return { events, complete: true, end: HORIZON };
    time = next;
    const choice = random.uniform() * total;
    if (choice < a0) x++;
    else if (choice < a0 + a1) x--;
    else x -= 2;
    events.push({ time, value: x });
  }
  return { events, complete: false, end: time };
}

/** Evalúa el estado, constante a derecha, en una malla fija. */
function onGrid(run: Run): number[] {
  let j = 0;
  return Array.from({ length: GRID + 1 }, (_, i) => {
    const time = HORIZON * i / GRID;
    while (j + 1 < run.events.length && run.events[j + 1].time <= time) j++;
    return run.events[j].value;
  });
}

/** Cierre E[X(X−1)]≈E[X]² resuelto mediante RK4, no solución de la media exacta. */
function meanField(initial: number, birth: number, death: number, dimer: number): Vec2[] {
  const stepsPerGrid = 25;
  const dt = HORIZON / (GRID * stepsPerGrid);
  const drift = (x: number) => birth - death * x - dimer * x * x;
  const points: Vec2[] = [[0, initial]];
  let x = initial;
  for (let i = 1; i <= GRID * stepsPerGrid; i++) {
    const k1 = drift(x);
    const k2 = drift(x + dt * k1 / 2);
    const k3 = drift(x + dt * k2 / 2);
    const k4 = drift(x + dt * k3);
    x += dt * (k1 + 2 * k2 + 2 * k3 + k4) / 6;
    if (i % stepsPerGrid === 0) points.push([i * dt, x]);
  }
  return points;
}

/** Marcas dentro del marco para conservarlas visibles en móvil. */
function GraphAxes({ maximum, bottom }: { maximum: number; bottom: number }) {
  const { sx, sy } = usePlot();
  const middle = Math.round(maximum / 2);
  return <g aria-hidden="true" fill="var(--ink-2)" fontSize="11">
    {[0, middle, maximum].filter((v, i, a) => a.indexOf(v) === i).map((v) => <text key={v} x={r2(sx(0) - 8)} y={r2(sy(v) + 4)} textAnchor="end">{v}</text>)}
    {[0, 5, 10, 15, 20].map((v) => <text key={v} x={r2(sx(v))} y={r2(sy(bottom) - 5)} textAnchor="middle">{v}</text>)}
  </g>;
}

/** Trayectorias de Gillespie y cierre determinista de la media. */
export default function GillespieReactions({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [initial, setInitial] = useState(10);
  const [birth, setBirth] = useState(1);
  const [death, setDeath] = useState(0.2);
  const [dimer, setDimer] = useState(0.05);
  const [seed, setSeed] = useState(2608);
  const runs = useMemo(() => {
    const random = rng(seed);
    return Array.from({ length: REPLICATES }, () => simulate(initial, birth, death, dimer, random));
  }, [initial, birth, death, dimer, seed]);
  const field = useMemo(() => meanField(initial, birth, death, dimer), [initial, birth, death, dimer]);
  const censored = runs.filter((run) => !run.complete).length;
  const complete = censored === 0;
  const grids = complete ? runs.map(onGrid) : [];
  const mean: Vec2[] = complete ? Array.from({ length: GRID + 1 }, (_, i) => [HORIZON * i / GRID, grids.reduce((sum, row) => sum + row[i], 0) / REPLICATES]) : [];
  const zeroCount = complete ? grids.filter((row) => row[GRID] === 0).length : 0;
  const maximum = Math.max(2, Math.ceil(Math.max(...runs.slice(0, SHOWN).flatMap((run) => run.events.map((e) => e.value)), ...field.map((p) => p[1]), ...mean.map((p) => p[1]))));
  const bottom = -Math.max(2, 0.16 * maximum);
  return <Widget locale={locale} layout="bottom" onReset={() => { setInitial(10); setBirth(1); setDeath(0.2); setDimer(0.05); setSeed(2608); }} hint={tr("Reduce el número inicial y modifica las tasas. Compara las trayectorias de saltos con el cierre determinista.")} controls={<>
    <Slider label={tr("Moléculas iniciales")} value={initial} min={0} max={40} step={1} onChange={setInitial} />
    <Slider label={tr("Producción k₀")} value={birth} min={0} max={5} step={0.1} onChange={setBirth} />
    <Slider label={tr("Degradación k₁")} value={death} min={0} max={2} step={0.05} onChange={setDeath} />
    <Slider label={tr("Dimerización k₂")} value={dimer} min={0} max={0.2} step={0.01} onChange={setDimer} />
    <Button onClick={() => setSeed((s) => s + 1)}>{""}{tr("Nuevas trayectorias")}{""}</Button>
  </>} readouts={<>
    <Readout label={tr("Réplicas completas")} value={`${REPLICATES - censored} / ${REPLICATES}`} />
    <Readout label={tr("Media empírica al final")} value={complete ? num(mean[GRID][1], 2) : tr("No calculada: hay censura")} />
    <Readout label={tr("Cierre determinista al final")} value={num(field[GRID][1], 2)} />
    <Readout label={tr("Réplicas con cero al final")} value={complete ? `${zeroCount} / ${REPLICATES} (${pct(zeroCount / REPLICATES, 1)})` : tr("No calculada: hay censura")} />
  </>}>
    {censored > 0 && <Callout tone="warn">{censored} {" "}{tr("réplicas alcanzaron el límite de")}{" "}{MAX_REACTIONS} {" "}{tr("reacciones antes del horizonte. Se muestran sus trazas parciales y no se calculan medias ni frecuencias que descarten las censuradas.")}{""}</Callout>}
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      {"\n      "}{tr("Para un estado x, las propensiones de producción, degradación y dimerización son k₀, k₁x y k₂x(x−1)/2. Se sortea una espera exponencial con tasa igual a su suma y después la reacción según sus propensiones. Si la suma es cero, el estado permanece fijo.")}{"\n    "}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>{""}{tr("Número de moléculas frente al tiempo. Se muestran")}{" "}{SHOWN} {" "}{tr("trayectorias de")}{" "}{REPLICATES} {" "}{tr("réplicas:")}{""}</p>
    <Plot x={[-2.5, HORIZON + 1]} y={[bottom, maximum * 1.12 + 1]} axes={false} grid="major" margin={{ left: 12, right: 15, top: 12, bottom: 12 }} equal={false} height={270} ariaLabel={tr("Trayectorias de moléculas con promedio simulado y solución determinista aproximada")}>
      <GraphAxes maximum={maximum} bottom={bottom} />
      {runs.slice(0, SHOWN).map((run, i) => {
        const points: Vec2[] = [[0, initial]];
        for (let j = 1; j < run.events.length; j++) {
          const event = run.events[j];
          points.push([event.time, run.events[j - 1].value], [event.time, event.value]);
        }
        points.push([run.end, run.events[run.events.length - 1].value]);
        return <Curve key={i} points={points} color="var(--viz-1)" width={1.15} opacity={0.38} />;
      })}
      {complete && <Curve points={mean} color="var(--viz-3)" width={2.5} />}
      <Curve points={field} color="var(--viz-2)" width={2.5} dashed />
    </Plot>
    <Legend items={[
      { label: tr("Trayectorias individuales"), color: 'var(--viz-1)' },
      ...(complete ? [{ label: tr("Media de las réplicas"), color: 'var(--viz-3)' }] : []),
      { label: tr("Cierre determinista aproximado"), color: 'var(--viz-2)', kind: 'dash' },
    ]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.5rem 0.4rem' }}>
      {"\n      "}{tr("La media exacta satisface m′ = k₀ − k₁m − k₂ E[X(X−1)]. La curva discontinua resuelve numéricamente m′ = k₀ − k₁m − k₂m², aproximando E[X(X−1)] por m²: es un cierre, no la media exacta cuando hay dimerización. La media empírica usa todas las réplicas completas y fluctúa con la muestra.")}{"\n    "}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      {"\n      "}{tr("Con k₀ = 0, el estado cero es absorbente. Si k₀ > 0, llegar a cero no impide que aparezcan moléculas después; la lectura cuenta solo cuántas réplicas están en cero al final del horizonte.")}{"\n    "}</p>
  </Widget>;
}
