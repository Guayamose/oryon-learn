import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, PointMark, Draggable, Polygon, Legend, Slider, Readout, rng, num, pct, r2, type Vec2 } from '@/widgets/kit';

const T = 10;
const RATE_MAX = 5;
const REPLICAS = 300;
const BINS = 10;
const TIMES = [0, 2, 4, 6, 8, 10];
const DEFAULT = [1.5, 3.5, 2, 4, 1, 2.5];
interface Candidate { time: number; mark: number }

/** La intensidad es lineal entre los seis puntos de control y está acotada por RATE_MAX. */
function intensity(t: number, heights: number[]) {
  const i = Math.min(TIMES.length - 2, Math.max(0, Math.floor(t / 2)));
  const u = (t - TIMES[i]) / (TIMES[i + 1] - TIMES[i]);
  return heights[i] * (1 - u) + heights[i + 1] * u;
}

/** Candidatos homogéneos mediante tiempos entre llegadas exponenciales y marcas uniformes independientes. */
function candidates(seed: number): Candidate[][] {
  const random = rng(260600 + seed);
  return Array.from({ length: REPLICAS }, () => {
    const events: Candidate[] = [];
    let time = 0;
    for (;;) {
      let u = 0;
      while (u === 0) u = random.uniform();
      time += -Math.log(u) / RATE_MAX;
      if (time > T) break;
      events.push({ time, mark: RATE_MAX * random.uniform() });
    }
    return events;
  });
}

export default function ThinningVisual({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [heights, setHeights] = useState<number[]>(DEFAULT);
  const [seed, setSeed] = useState(1);
  // Cambiar la curva no genera candidatos ni marcas nuevos.
  const samples = useMemo(() => candidates(seed), [seed]);
  const result = useMemo(() => {
    const counts = Array<number>(BINS).fill(0);
    let acceptedTotal = 0;
    for (const replica of samples) for (const event of replica) {
      if (event.mark < intensity(event.time, heights)) {
        counts[Math.min(BINS - 1, Math.floor(event.time / (T / BINS)))]++;
        acceptedTotal++;
      }
    }
    const first = samples[0];
    const accepted = first.filter((event) => event.mark < intensity(event.time, heights));
    const rejected = first.filter((event) => event.mark >= intensity(event.time, heights));
    const binWidth = T / BINS;
    const histogram = counts.map((count) => count / (REPLICAS * binWidth));
    const area = heights.slice(0, -1).reduce((sum, h, i) => sum + (h + heights[i + 1]) * (TIMES[i + 1] - TIMES[i]) / 2, 0);
    return { first, accepted, rejected, histogram, area, acceptedTotal };
  }, [samples, heights]);
  const update = (i: number, y: number) => setHeights((previous) => previous.map((value, j) => j === i ? r2(Math.round(Math.max(0, Math.min(RATE_MAX, y)) * 10) / 10) : value));
  const curve: Vec2[] = TIMES.map((t, i) => [t, heights[i]]);
  const maxHistogram = Math.max(RATE_MAX, ...result.histogram) * 1.12;
  const width = T / BINS;

  return (
    <Widget locale={locale}
      hint={tr("Arrastra los puntos de la intensidad o usa los deslizadores. Los candidatos y sus marcas no cambian hasta elegir otra muestra.")}
      onReset={() => { setHeights(DEFAULT); setSeed(1); }}
      controls={
        <>
          {TIMES.map((t, i) => <Slider key={t} label={`${en ? "Intensity at t = " : "Intensidad en t = "}${t}`} value={heights[i]} min={0} max={RATE_MAX} step={0.1} onChange={(v) => update(i, v)} color="var(--viz-1)" />)}
          <Slider label={tr("Muestra reproducible")} value={seed} min={1} max={10} step={1} onChange={setSeed} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Candidatos en la primera réplica")} value={String(result.first.length)} />
          <Readout label={tr("Aceptados en la primera réplica")} value={String(result.accepted.length)} color="var(--viz-3)" />
          <Readout label={tr("Rechazados en la primera réplica")} value={String(result.rejected.length)} color="var(--viz-8)" />
          <Readout label={tr("Fracción aceptada en esa réplica")} value={result.first.length ? pct(result.accepted.length / result.first.length, 1) : tr("No definida: 0 candidatos")} emphasis />
          <Readout label={tr("Fracción esperada de aceptación")} value={pct(result.area / (RATE_MAX * T), 1)} />
          <Readout label={tr("Aceptados medios por réplica")} value={num(result.acceptedTotal / REPLICAS, 2)} />
          <Readout label={tr("Conteo medio teórico")} value={num(result.area, 2)} />
        </>
      }
    >
      <div style={{ minWidth: 0, padding: '0.25rem' }}>
        <Legend items={[
          { label: tr("Intensidad"), color: 'var(--viz-1)', kind: 'line' },
          { label: tr("Aceptado"), color: 'var(--viz-3)', kind: 'dot' },
          { label: tr("Rechazado"), color: 'var(--viz-8)', kind: 'dot' },
        ]} />
        <Plot x={[-0.5, 10.5]} y={[-0.55, 5.5]} equal={false} height={250} xStep={2} yStep={1} xLabel={tr("tiempo")} ariaLabel={tr("Intensidad y marcas de los candidatos: debajo de la curva se aceptan y encima se rechazan")}>
          <Curve points={curve} color="var(--viz-1)" width={2.5} />
          {result.accepted.map((event, i) => <PointMark key={`a${i}`} at={[event.time, event.mark]} color="var(--viz-3)" r={3.4} />)}
          {result.rejected.map((event, i) => <PointMark key={`r${i}`} at={[event.time, event.mark]} color="var(--viz-8)" r={3.4} />)}
          {curve.map((point, i) => <Draggable key={i} value={point} onChange={(v) => update(i, v[1])} constrain={(v) => [TIMES[i], Math.max(0, Math.min(RATE_MAX, v[1]))]} color="var(--viz-1)" r={5} name={`${en ? "intensity at t equal to " : "intensidad en t igual a "}${TIMES[i]}`} />)}
        </Plot>
        <p style={{ margin: '0.6rem 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
          {"\n          "}{tr("Los puntos son candidatos de la primera réplica, con altura uniforme entre 0 y")}{" "}{RATE_MAX}{""}{tr(". Se acepta cada punto cuya marca está bajo la curva. La cota siempre domina la intensidad, también entre controles, porque la interpolación es lineal.")}{"\n        "}</p>
        <Legend items={[
          { label: `${en ? "Histogram of " : "Histograma de "}${REPLICAS}${en ? " replicates" : " réplicas"}`, color: 'var(--viz-1)', kind: 'area' },
          { label: tr("Intensidad teórica"), color: 'var(--viz-5)', kind: 'line' },
        ]} />
        <Plot x={[-0.5, 10.5]} y={[-0.55, maxHistogram]} equal={false} height={220} xStep={2} yStep={1} xLabel={tr("tiempo")} ariaLabel={tr("Histograma de intensidad estimada en 300 réplicas y curva teórica")}>
          {result.histogram.map((h, i) => <Polygon key={i} points={[[i * width + 0.04, 0], [(i + 1) * width - 0.04, 0], [(i + 1) * width - 0.04, h], [i * width + 0.04, h]]} fill="var(--viz-1)" fillOpacity={0.25} stroke="var(--viz-1)" width={1} />)}
          <Curve points={curve} color="var(--viz-5)" width={2.5} />
        </Plot>
        <p style={{ margin: '0.6rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
          {"\n          "}{tr("Cada barra divide el número de aceptados en su intervalo entre")}{" "}{REPLICAS} {" "}{tr("y el ancho del intervalo, que aquí vale")}{" "}{num(width, 0)}{""}{tr(". Su esperanza es la intensidad media en ese intervalo; la curva muestra la intensidad puntual. Las diferencias son fluctuaciones de simulación.")}{"\n        "}</p>
      </div>
    </Widget>
  );
}
