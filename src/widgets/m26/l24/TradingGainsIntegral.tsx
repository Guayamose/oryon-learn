import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Histogram, LineChart, Readout, Segmented, Slider, Widget, num, rng, type Vec2 } from '@/widgets/kit';

const REPLICAS = 1200;
const INITIAL_SEED = 2624;
type Strategy = 'tendencia' | 'reversion' | 'futuro';
type Simulation = { gains: Record<Strategy, number[]>; price: Vec2[]; paths: Record<Strategy, Vec2[]> };

/** La posición se fija antes de cada incremento, salvo en el control anticipativo. */
export function simulateTrading(seed: number, steps: number): Simulation {
  const random = rng(seed);
  const gains: Record<Strategy, number[]> = { tendencia: [], reversion: [], futuro: [] };
  const paths: Record<Strategy, Vec2[]> = { tendencia: [[0, 0]], reversion: [[0, 0]], futuro: [[0, 0]] };
  const price: Vec2[] = [[0, 0]];
  const sd = 1 / Math.sqrt(steps);
  for (let r = 0; r < REPLICAS; r++) {
    let last = 0, x = 0, follow = 0, future = 0;
    for (let i = 0; i < steps; i++) {
      const delta = sd * random.normal();
      follow += Math.sign(last) * delta;
      future += Math.abs(delta);
      x += delta;
      last = delta;
      if (r === 0) {
        const t = (i + 1) / steps;
        price.push([t, x]);
        paths.tendencia.push([t, follow]);
        paths.reversion.push([t, -follow]);
        paths.futuro.push([t, future]);
      }
    }
    gains.tendencia.push(follow);
    gains.reversion.push(-follow);
    gains.futuro.push(future);
  }
  return { gains, price, paths };
}

function summarize(values: number[]) {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / (values.length - 1);
  return { mean, se: Math.sqrt(variance / values.length) };
}

/** Contrasta ganancias predecibles y una estrategia que conoce cada incremento futuro. */
export default function TradingGainsIntegral({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [strategy, setStrategy] = useState<Strategy>('tendencia');
  const [power, setPower] = useState(6);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const steps = 2 ** power;
  const simulation = useMemo(() => simulateTrading(seed, steps), [seed, steps]);
  const summary = useMemo(() => summarize(simulation.gains[strategy]), [simulation, strategy]);
  const future = strategy === 'futuro';
  const expectation = future ? Math.sqrt(2 * steps / Math.PI) : 0;
  return <Widget locale={locale} layout="bottom" hint={tr("Cambia de estrategia y resolución; compara la ganancia media con su error Monte Carlo y con la esperanza teórica.")}
    onReset={() => { setStrategy('tendencia'); setPower(6); setSeed(INITIAL_SEED); }}
    controls={<>
      <Segmented label={tr("Posición en cada intervalo")} value={strategy} onChange={setStrategy} options={[
        { value: 'tendencia', label: tr("Seguir tendencia") },
        { value: 'reversion', label: tr("Revertir") },
        { value: 'futuro', label: tr("Mirar el futuro") },
      ]} />
      <Slider label={tr("Resolución: potencia k de 2")} value={power} min={4} max={8} step={1} onChange={setPower} />
      <Button onClick={() => setSeed((old) => old + 1)}>{""}{tr("Nueva muestra")}{""}</Button>
    </>}
    readouts={<>
      <Readout label={tr("Incrementos por trayectoria")} value={String(steps)} />
      <Readout label={tr("Trayectorias")} value={String(REPLICAS)} />
      <Readout label={tr("Ganancia media observada")} value={num(summary.mean, 4)} />
      <Readout label={tr("Error estándar de la media")} value={num(summary.se, 4)} />
      <Readout label={tr("Esperanza teórica")} value={num(expectation, 4)} />
      <Readout label={tr("Semilla")} value={String(seed)} />
    </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Precio B en [0, 1]: cada incremento es normal independiente con varianza 1/")}{""}{steps}{""}{tr(". La primera trayectoria y las")}{" "}{REPLICAS} {""}{tr("ganancias se generan con la misma regla para cada estrategia.")}{""}</p>
    <LineChart series={[{ name: tr("Precio browniano"), points: simulation.price, color: 'var(--ink-2)' }, { name: tr("Ganancia acumulada"), points: simulation.paths[strategy], color: 'var(--viz-1)' }]} x={{ label: tr("Tiempo"), domain: [0, 1] }} height={220} hover={false} endDots={false} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Distribución de la ganancia final entre")}{" "}{REPLICAS} {""}{tr("trayectorias independientes.")}{""}</p>
    <Histogram values={simulation.gains[strategy]} bins={28} height={220} name={tr("Ganancia final")} x={{ label: tr("Ganancia final") }} color="var(--viz-1)" />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("En seguimiento, la posición es el signo del último cambio observado; en reversión es su opuesto. En el primer intervalo ambas posiciones son cero. Las posiciones están entre −1 y 1 y cada una se decide antes del incremento que remunera: la esperanza exacta de sus ganancias es cero, aunque una media de muestras finitas fluctúe.")}{""}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("El control anticipativo utiliza el signo del incremento que todavía no ha ocurrido y gana su valor absoluto en cada intervalo. No es una estrategia predecible ni representa una integral de Itô admisible. En esta malla su esperanza es √(2n/π), con n=")}{""}{steps}{""}{tr(": crece al refinar porque presupone conocer cada movimiento futuro. El error estándar mostrado estima la incertidumbre de la media Monte Carlo, no la dispersión de una sola trayectoria.")}{""}</p>
  </Widget>;
}
