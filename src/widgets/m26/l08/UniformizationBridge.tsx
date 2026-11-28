import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Legend, Plot, Curve, PointMark, Player, useStepper, RichText, rng, num, type Vec2 } from '@/widgets/kit';

const T = 10;
const Q = [
  [-0.8, 0.6, 0.2],
  [0.3, -0.6, 0.3],
  [0.2, 0.5, -0.7],
];
type Event = { time: number; from: number; to: number };

function matrix(lambda: number) {
  return Q.map((row, i) => row.map((q, j) => (i === j ? 1 : 0) + q / lambda));
}

/** Reloj Poisson de tasa Λ y pasos de P; conserva también las transiciones a sí mismo. */
function simulate(lambda: number, seed: number): Event[] {
  const random = rng(260800 + seed);
  const P = matrix(lambda);
  const events: Event[] = [];
  let t = 0;
  let state = 0;
  for (;;) {
    let u = 0;
    while (u === 0) u = random.uniform();
    t += -Math.log(u) / lambda;
    if (t > T) break;
    const mark = random.uniform();
    let cumulative = 0;
    let next = 2;
    for (let j = 0; j < 3; j++) {
      cumulative += P[state][j];
      if (mark < cumulative) { next = j; break; }
    }
    events.push({ time: t, from: state, to: next });
    state = next;
  }
  return events;
}

function MatrixTable({ title, values }: { title: string; values: number[][] }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)', marginBottom: '0.25rem' }}>{title}</div>
      <table aria-label={title} style={{ width: '100%', borderCollapse: 'collapse', fontVariantNumeric: 'tabular-nums', fontSize: 'var(--text-sm)' }}>
        <thead><tr><th scope="col" /><th scope="col">0</th><th scope="col">1</th><th scope="col">2</th></tr></thead>
        <tbody>{values.map((row, i) => <tr key={i}><th scope="row">{i}</th>{row.map((x, j) => <td key={j} style={{ textAlign: 'center', padding: '0.15rem' }}>{num(x, 2)}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export default function UniformizationBridge({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [lambda, setLambda] = useState(1.2);
  const [seed, setSeed] = useState(1);
  const stepper = useStepper(101, { interval: 80, startAtEnd: true });
  const visibleUntil = stepper.step / 10;
  const events = useMemo(() => simulate(lambda, seed), [lambda, seed]);
  const P = useMemo(() => matrix(lambda), [lambda]);
  const shown = events.filter((event) => event.time <= visibleUntil);
  const actual = shown.filter((event) => event.from !== event.to);
  const virtual = shown.filter((event) => event.from === event.to);
  const path: Vec2[] = [[0, 0]];
  let state = 0;
  for (const event of actual) {
    path.push([event.time, state], [event.time, event.to]);
    state = event.to;
  }
  path.push([visibleUntil, state]);

  return (
    <Widget locale={locale}
      hint={tr("Reproduce la trayectoria y compara los dos gráficos. Al cambiar Λ se genera otra realización de la misma ley.")}
      onReset={() => { setLambda(1.2); setSeed(1); stepper.setPlaying(false); stepper.setStep(100); }}
      controls={
        <>
          <Slider label={tr("Tasa del reloj Λ")} value={lambda} min={0.8} max={2.4} step={0.1} onChange={setLambda} format={(v) => num(v, 1)} />
          <Slider label={tr("Muestra reproducible")} value={seed} min={1} max={10} step={1} onChange={setSeed} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Tiempo mostrado")} value={num(visibleUntil, 1)} />
          <Readout label={tr("Estado actual")} value={String(state)} />
          <Readout label={tr("Eventos del reloj")} value={String(shown.length)} />
          <Readout label={tr("Cambios de estado")} value={String(actual.length)} color="var(--viz-3)" />
          <Readout label={tr("Pasos ficticios")} value={String(virtual.length)} color="var(--viz-5)" />
        </>
      }
    >
      <div style={{ minWidth: 0, padding: '0.25rem' }}>
        <Player locale={locale} stepper={stepper} label={(step) => `t = ${num(step / 10, 1)}`} />
        <p style={{ margin: '0.7rem 0 0.3rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
          {"\n          "}{tr("Cadena continua: solo aparecen los cambios reales de estado.")}{"\n        "}</p>
        <Plot x={[-0.35, 10.35]} y={[-0.45, 2.55]} equal={false} height={175} xStep={2} yStep={1} xLabel={tr("tiempo")} ariaLabel={tr("Trayectoria de la cadena continua: saltos entre estados cero, uno y dos")}>
          <Curve points={path} color="var(--viz-1)" width={2.5} />
          {actual.map((event, i) => <PointMark key={i} at={[event.time, event.to]} color="var(--viz-3)" r={4} />)}
        </Plot>
        <p style={{ margin: '0.7rem 0 0.35rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
          {"\n          "}{tr("La misma trayectoria, con cada evento del reloj y cada paso de la cadena discreta.")}{"\n        "}</p>
        <Legend items={[
          { label: tr("Cambio de estado"), color: 'var(--viz-3)', kind: 'dot' },
          { label: tr("Paso ficticio"), color: 'var(--viz-5)', kind: 'dot' },
        ]} />
        <Plot x={[-0.35, 10.35]} y={[-0.45, 2.55]} equal={false} height={175} xStep={2} yStep={1} xLabel={tr("tiempo")} ariaLabel={tr("Misma trayectoria con eventos de Poisson: marcadores llenos para cambios y vacíos para pasos ficticios")}>
          <Curve points={path} color="var(--viz-1)" width={2.5} />
          {actual.map((event, i) => <PointMark key={`a${i}`} at={[event.time, event.to]} color="var(--viz-3)" r={4} />)}
          {virtual.map((event, i) => <PointMark key={`v${i}`} at={[event.time, event.to]} color="var(--viz-5)" hollow r={5} />)}
        </Plot>
        <p style={{ margin: '0.6rem 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
          {"\n          "}{tr("Los círculos llenos señalan cambios reales; los huecos son pasos del reloj que dejan el estado igual. Los estados 0, 1 y 2 representan sano, degradado y caído. Ambas vistas usan exactamente los mismos eventos, hasta el tiempo mostrado.")}{"\n        "}</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 210px), 1fr))', gap: '1rem' }}>
          <MatrixTable title={tr("Generador Q: tasas por fila")} values={Q} />
          <MatrixTable title="P = I + Q / Λ" values={P} />
        </div>
        <p style={{ margin: '0.7rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
          {"\n          "}{tr("La salida máxima de Q es 0.8. Se exige Λ ≥ 0.8: así P tiene filas de suma 1 y entradas no negativas. La tabla redondea sus entradas a dos decimales, por lo que una fila mostrada puede no sumar exactamente 1; la simulación usa los valores sin redondear. El reloj tiene esperas exponenciales de tasa Λ; en cada evento se extrae la fila P del estado actual. Cambiar Λ genera una nueva realización: los pasos ficticios cambian, pero la ley de la cadena continua sigue siendo la definida por Q. Al aumentar Λ crece el número esperado de pasos ficticios, aunque no tiene por qué crecer en cada realización concreta.")}{"\n        "}</p>
        <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
          <RichText text={en ? String.raw`The uniformization identity is $e^{tQ}=e^{-\Lambda t}\sum_{m=0}^{\infty}(\Lambda t)^m P^m/m!$.` : String.raw`La identidad de uniformización es $e^{tQ}=e^{-\Lambda t}\sum_{m=0}^{\infty}(\Lambda t)^m P^m/m!$.`} />
        </p>
      </div>
    </Widget>
  );
}
