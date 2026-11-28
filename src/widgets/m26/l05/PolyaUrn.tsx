import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Curve, Legend, Plot, PointMark, Polygon, Readout, Segment, Slider, Widget, num, rng, type Vec2 } from '@/widgets/kit';

const URNS = 100;
const HORIZON = 1000;
const STEP = 10;
const BINS = 10;
const INITIAL_SEED = 2605;
const COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)'];

/** Una extracción: devolver la bola extraída y añadir otra del mismo color. */
function simulate(a: number, b: number, seed: number): number[][] {
  const random = rng(seed);
  return Array.from({ length: URNS }, () => {
    let red = a;
    const trajectory = [a / (a + b)];
    for (let t = 1; t <= HORIZON; t++) {
      if (random.uniform() < red / (a + b + t - 1)) red++;
      if (t % STEP === 0) trajectory.push(red / (a + b + t));
    }
    return trajectory;
  });
}

// Para parámetros enteros positivos la densidad beta es un polinomio normalizado.
function factorial(n: number): number {
  let value = 1;
  for (let k = 2; k <= n; k++) value *= k;
  return value;
}
function betaDensity(x: number, a: number, b: number): number {
  return factorial(a + b - 1) / (factorial(a - 1) * factorial(b - 1)) * x ** (a - 1) * (1 - x) ** (b - 1);
}

/** La proporción es una martingala: las trayectorias convergen a límites aleatorios, no a una constante. */
export default function PolyaUrn({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [a, setA] = useState(2);
  const [b, setB] = useState(3);
  const [time, setTime] = useState(500);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const trajectories = useMemo(() => simulate(a, b, seed), [a, b, seed]);
  const index = time / STEP;
  const values = trajectories.map((path) => path[index]);
  const mean = values.reduce((sum, value) => sum + value, 0) / URNS;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (URNS - 1);
  const theoreticalMean = a / (a + b);
  const limitVariance = a * b / ((a + b) ** 2 * (a + b + 1));
  const finiteVariance = limitVariance * time / (a + b + time);
  const bins = Array.from({ length: BINS }, () => 0);
  for (const value of values) bins[Math.min(BINS - 1, Math.floor(value * BINS))]++;
  const betaCurve: Vec2[] = Array.from({ length: 201 }, (_, i) => {
    const x = i / 200;
    return [x, betaDensity(x, a, b)];
  });
  const yMaximum = Math.max(...bins.map((count) => count / URNS * BINS), ...betaCurve.map((point) => point[1])) * 1.15;
  const shownTime = Math.max(STEP, time);

  return (
    <Widget locale={locale}
      layout="bottom"
      hint={tr("Cambia las bolas iniciales y avanza el tiempo. Las barras usan las 100 urnas en ese paso; la curva describe el límite.")}
      onReset={() => { setA(2); setB(3); setTime(500); setSeed(INITIAL_SEED); }}
      controls={
        <>
          <Slider label={tr("Bolas rojas iniciales a")} value={a} min={1} max={6} step={1} onChange={setA} />
          <Slider label={tr("Bolas azules iniciales b")} value={b} min={1} max={6} step={1} onChange={setB} />
          <Slider label={tr("Extracciones por urna")} value={time} min={0} max={HORIZON} step={STEP} onChange={setTime} />
          <Button onClick={() => setSeed((value) => value + 1)}>{""}{tr("Nuevas urnas")}{""}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Media de las 100 urnas")} value={num(mean, 3)} />
          <Readout label={tr("Media teórica en cualquier paso")} value={num(theoreticalMean, 3)} />
          <Readout label={tr("Varianza muestral")} value={num(variance, 4)} />
          <Readout label={tr("Varianza teórica en el paso actual")} value={num(finiteVariance, 4)} />
          <Readout label={tr("Varianza teórica del límite")} value={num(limitVariance, 4)} />
          <Readout label={tr("Semilla")} value={String(seed)} />
        </>
      }
    >
      <div style={{ color: 'var(--ink)', fontWeight: 650, margin: '0.5rem 0.5rem 0' }}>{""}{tr("Cien proporciones a lo largo del tiempo")}{""}</div>
      <Plot x={[-0.04 * shownTime, 1.03 * shownTime]} y={[-0.05, 1.05]} equal={false} height={250} margin={{ left: 40, right: 14, top: 12, bottom: 25 }} grid="major" xStep={Math.max(10, Math.ceil(shownTime / 50) * 10)} yStep={0.2} ariaLabel={tr("Trayectorias de proporciones de bolas rojas en cien urnas")}>
        <Segment from={[0, theoreticalMean]} to={[shownTime, theoreticalMean]} color="var(--ink-2)" width={1.5} dashed />
        {time > 0 && trajectories.map((path, i) => (
          <Curve key={i} points={path.slice(0, index + 1).map((value, j) => [j * STEP, value] as Vec2)} color={COLORS[i % COLORS.length]} width={1.2} opacity={0.3} />
        ))}
        {time === 0 && <PointMark at={[0, theoreticalMean]} color="var(--viz-1)" r={4} />}
      </Plot>
      <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Extracciones; se dibuja un punto cada 10 pasos")}{""}</div>
      <Legend items={[
        { label: tr("Una línea por urna"), color: 'var(--viz-1)', kind: 'line' },
        { label: tr("Media teórica"), color: 'var(--ink-2)', kind: 'dash' },
      ]} />

      <div style={{ color: 'var(--ink)', fontWeight: 650, margin: '1rem 0.5rem 0' }}>{""}{tr("Distribución en el paso")}{" "}{time} {" "}{tr("y ley del límite")}{""}</div>
      <Plot x={[-0.04, 1.04]} y={[-0.04 * yMaximum, yMaximum]} equal={false} height={235} margin={{ left: 40, right: 14, top: 12, bottom: 25 }} grid="major" xStep={0.2} ariaLabel={tr("Histograma de proporciones actuales frente a la densidad beta del límite")}>
        {bins.map((count, i) => {
          const height = count / URNS * BINS;
          const left = i / BINS;
          const right = (i + 1) / BINS;
          return <Polygon key={i} points={[[left, 0], [right, 0], [right, height], [left, height]]} fill="var(--viz-1)" fillOpacity={0.28} stroke="var(--viz-1)" width={1} />;
        })}
        <Curve points={betaCurve} color="var(--viz-8)" width={2.5} />
      </Plot>
      <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Proporción de bolas rojas; eje vertical en densidad")}{""}</div>
      <Legend items={[
        { label: `${en ? "Histogram of 100 urns at step " : "Histograma de las 100 urnas en el paso "}${time}`, color: 'var(--viz-1)', kind: 'area' },
        { label: `${en ? "Limiting beta density(" : "Densidad beta("}${a}, ${b}${en ? ")" : ") del límite"}`, color: 'var(--viz-8)', kind: 'line' },
      ]} />
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0.5rem 0' }}>
        {"\n        "}{tr("Las barras agrupan proporciones en tiempo finito y su área suma 1. La curva es la densidad de la distribución límite, no la densidad de estas 100 observaciones ni la ley exacta de un paso finito. Aumentar el tiempo acerca las leyes, pero cada urna tiene su propio límite aleatorio; cambiar la semilla cambia la muestra.")}{"\n      "}</p>
    </Widget>
  );
}
