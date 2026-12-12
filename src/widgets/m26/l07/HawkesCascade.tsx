import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Callout, Legend, LineChart, Plot, PointMark, Readout, Segment, Slider, Widget, num, pct, r2, rng, usePlot } from '@/widgets/kit';

const HORIZON = 20;
const MAX_EVENTS = 1500;
const SHOW_EVENTS = 400;
const COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-4)', 'var(--viz-5)', 'var(--viz-6)', 'var(--viz-7)', 'var(--viz-8)'];
type Point = [number, number];
type Event = { time: number; parent: number | null; root: number; generation: number };

/** Simulación de clústeres a partir de un pasado vacío en t=0. */
function simulate(mu: number, branching: number, beta: number, seed: number) {
  const random = rng(seed);
  const exponential = (rate: number) => {
    let u = 0;
    while (u === 0) u = random.uniform();
    return -Math.log(u) / rate;
  };
  const poisson = (mean: number) => {
    const stop = Math.exp(-mean);
    let product = 1;
    let k = 0;
    do { product *= random.uniform(); k++; } while (product > stop);
    return k - 1;
  };
  const events: Event[] = [];
  let time = 0;
  let truncated = false;
  for (;;) {
    time += exponential(mu);
    if (time > HORIZON) break;
    if (events.length >= MAX_EVENTS) { truncated = true; break; }
    const id = events.length;
    events.push({ time, parent: null, root: id, generation: 0 });
  }
  for (let i = 0; i < events.length && !truncated; i++) {
    const event = events[i];
    const children = poisson(branching);
    for (let j = 0; j < children; j++) {
      const childTime = event.time + exponential(beta);
      if (childTime > HORIZON) continue;
      if (events.length >= MAX_EVENTS) { truncated = true; break; }
      events.push({ time: childTime, parent: i, root: event.root, generation: event.generation + 1 });
    }
  }
  return { events, truncated };
}

/** Trayectoria de intensidad calculada de todos los sucesos observados. */
function intensityPath(events: Event[], mu: number, branching: number, beta: number): Point[] {
  const actions = [
    ...Array.from({ length: 201 }, (_, i) => ({ time: HORIZON * i / 200, event: false })),
    ...events.map((event) => ({ time: event.time, event: true })),
  ].sort((a, b) => a.time - b.time || Number(a.event) - Number(b.event));
  const points: Point[] = [];
  let previous = 0;
  let intensity = mu;
  for (const action of actions) {
    intensity = mu + (intensity - mu) * Math.exp(-beta * (action.time - previous));
    points.push([action.time, intensity]);
    if (action.event) {
      intensity += branching * beta;
      points.push([action.time, intensity]);
    }
    previous = action.time;
  }
  return points;
}

function GenerationAxes({ maxGeneration }: { maxGeneration: number }) {
  const { sx, sy } = usePlot();
  const yMin = -Math.max(1, 0.22 * maxGeneration);
  const labels = [0, Math.round(maxGeneration / 2), maxGeneration].filter((v, i, all) => all.indexOf(v) === i);
  return <g aria-hidden="true" fill="var(--ink-2)" fontSize="11">
    {labels.map((value) => <text key={value} x={r2(sx(0) - 8)} y={r2(sy(value) + 4)} textAnchor="end">{value}</text>)}
    {[0, 5, 10, 15, 20].map((value) => <text key={value} x={r2(sx(value))} y={r2(sy(yMin) - 5)} textAnchor="middle">{value}</text>)}
  </g>;
}

/** Cascadas genuinas y comparación entre intensidad instantánea y media de la ley. */
export default function HawkesCascade({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [mu, setMu] = useState(0.4);
  const [branching, setBranching] = useState(0.65);
  const [beta, setBeta] = useState(1);
  const [seed, setSeed] = useState(2607);
  const simulation = useMemo(() => simulate(mu, branching, beta, seed), [mu, branching, beta, seed]);
  const events = simulation.events;
  const immigrants = events.filter((event) => event.parent === null).length;
  const descendants = events.length - immigrants;
  const displayed = events.slice(0, SHOW_EVENTS);
  const maxGeneration = Math.max(1, ...displayed.map((event) => event.generation));
  const yMin = -Math.max(1, 0.22 * maxGeneration);
  const average = mu / (1 - branching);
  const intensity = useMemo(() => intensityPath(events, mu, branching, beta), [events, mu, branching, beta]);
  const series = [
    { name: simulation.truncated ? tr("Intensidad de la muestra truncada") : tr("Intensidad de esta trayectoria"), color: 'var(--viz-1)', points: intensity },
    { name: tr("Media teórica desde pasado vacío"), color: 'var(--viz-2)', dashed: true, points: Array.from({ length: 101 }, (_, i): Point => { const t = HORIZON * i / 100; return [t, average * (1 - branching * Math.exp(-beta * (1 - branching) * t))]; }) },
    { name: tr("Media estacionaria"), color: 'var(--viz-3)', points: [[0, average], [HORIZON, average]] as Point[] },
  ];
  return <Widget locale={locale} layout="bottom" onReset={() => { setMu(0.4); setBranching(0.65); setBeta(1); setSeed(2607); }} hint={tr("Aumenta n hacia uno y vuelve a generar cascadas. Compara la trayectoria con la media transitoria y la estacionaria.")} controls={<>
    <Slider label={tr("Tasa de inmigrantes μ")} value={mu} min={0.1} max={1} step={0.1} onChange={setMu} />
    <Slider label={tr("Descendencia media directa n")} value={branching} min={0} max={0.9} step={0.05} onChange={setBranching} />
    <Slider label={tr("Decaimiento β")} value={beta} min={0.25} max={3} step={0.25} onChange={setBeta} />
    <Button onClick={() => setSeed((s) => s + 1)}>{""}{tr("Nueva cascada")}{""}</Button>
  </>} readouts={<>
    <Readout label={tr("Inmigrantes en la ventana")} value={String(immigrants)} />
    <Readout label={tr("Descendientes en la ventana")} value={String(descendants)} />
    <Readout label={tr("Fracción observada de descendientes")} value={events.length ? pct(descendants / events.length, 1) : tr("Sin sucesos")} />
    <Readout label={tr("Media estacionaria μ/(1−n)")} value={num(average, 3)} />
    <Readout label={tr("Media teórica al final desde cero")} value={num(average * (1 - branching * Math.exp(-beta * (1 - branching) * HORIZON)), 3)} />
  </>}>
    {simulation.truncated && <Callout tone="warn">{""}{tr("Se alcanzó el límite de")}{" "}{MAX_EVENTS} {" "}{tr("sucesos: la muestra y la intensidad dibujadas están truncadas y no representan una simulación completa de esta ventana.")}{""}</Callout>}
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      {"\n      "}{tr("Se parte sin sucesos anteriores en t = 0. Los inmigrantes siguen un Poisson de tasa μ; cada suceso genera una cantidad Poisson de descendientes directos con media n y demoras exponenciales de tasa β. Se conservan solo descendientes hasta t =")}{" "}{HORIZON}.
    </p>
    <LineChart series={series} x={{ label: tr("tiempo"), domain: [0, HORIZON] }} y={{ label: tr("intensidad") }} height={240} endDots={false} hover={false} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{en ? 'The transient mean is dashed; the stationary mean is the horizontal solid line. The sample intensity is the solid path with jumps. At zero branching the means coincide.' : 'La media transitoria es discontinua; la estacionaria es la línea continua horizontal. La intensidad de muestra es el trazo continuo con saltos. Con descendencia cero las medias coinciden.'}</p>
    <details><summary>{en ? 'Read both theoretical means by time' : 'Leer ambas medias teóricas por tiempo'}</summary><table><thead><tr><th scope="col">{en ? 'Time' : 'Tiempo'}</th><th scope="col">{en ? 'From empty history' : 'Desde historia vacía'}</th><th scope="col">{en ? 'Stationary' : 'Estacionaria'}</th></tr></thead><tbody>{[0, 5, 10, 15, 20].map(t => <tr key={t}><th scope="row">{t}</th><td>{num(average * (1 - branching * Math.exp(-beta * (1 - branching) * t)), 3)}</td><td>{num(average, 3)}</td></tr>)}</tbody></table></details>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.5rem 0.4rem' }}>
      {"\n      "}{tr("El núcleo es nβ exp(−βs): cada llegada produce un salto nβ y su efecto decae. La gráfica muestra el valor inmediatamente posterior al salto; la intensidad predecible en el instante del suceso usa el límite anterior. La media μ/(1−n) corresponde al régimen estacionario, no a esta trayectoria ni al inicio vacío.")}{"\n    "}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.5rem 0.4rem' }}>{""}{tr("Genealogía: cada segmento conecta un suceso con su descendiente directo; la altura indica la generación.")}{""}</p>
    <Plot x={[-2.5, HORIZON + 1]} y={[yMin, maxGeneration + Math.max(1, maxGeneration * 0.12)]} axes={false} grid="major" margin={{ left: 12, right: 15, top: 12, bottom: 12 }} equal={false} height={260} ariaLabel={tr("Árboles de descendencia por tiempo y generación")}>
      <GenerationAxes maxGeneration={maxGeneration} />
      {displayed.map((event, i) => event.parent === null ? null : <Segment key={`e${i}`} from={[events[event.parent].time, events[event.parent].generation]} to={[event.time, event.generation]} color={COLORS[event.root % COLORS.length]} width={1.2} opacity={0.65} />)}
      {displayed.map((event, i) => <PointMark key={`p${i}`} at={[event.time, event.generation]} color={COLORS[event.root % COLORS.length]} r={event.parent === null ? 4.5 : 3} />)}
    </Plot>
    <Legend items={[{ label: tr("Un color por clúster, reutilizado si hay muchos"), color: 'var(--viz-1)', kind: 'dot' }]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.5rem 0.4rem' }}>
      {events.length > SHOW_EVENTS ? `${en ? "For readability the tree shows " : "Para mantener legible el árbol se representan "}${SHOW_EVENTS}${en ? " of " : " de "}${events.length}${en ? " events; intensity uses all simulated events. " : " sucesos; la intensidad usa todos los simulados. "}` : ''}{""}{tr("La fracción de descendientes observada en una ventana finita con inicio vacío no tiene por qué coincidir con n. La media transitoria se obtiene del modelo; no es una media empírica de las cascadas mostradas.")}{"\n    "}</p>
  </Widget>;
}
