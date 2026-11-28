import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Legend, Plot, PointMark, Readout, Segment, Segmented, Slider, Widget, num, pct, rng } from '@/widgets/kit';

type SampleSize = '1000' | '2000' | '4000';
type BatchSize = '25' | '50' | '100';
type Method = 'ingenuo' | 'lotes';
type Interval = { mean: number; lo: number; hi: number; covered: boolean };
type Replicate = { ingenuo: Interval; lotes: Interval };

const REPLICATES = 200;
const SHOWN = 20;
const TRUTH = 0.5;
const INITIAL_SEED = 2603;
const Z = 1.959963984540054;

/** Una réplica empieza en la distribución estacionaria de P = [[1-a,a],[a,1-a]]. */
function experiment(n: number, batchSize: number, a: number, seed: number): Replicate[] {
  const batches = n / batchSize;
  return Array.from({ length: REPLICATES }, (_, replica) => {
    const random = rng(seed + 7919 * replica);
    let state = random.uniform() < 0.5 ? 1 : 0;
    let sum = 0;
    let sumBatchMeansSquared = 0;
    for (let j = 0; j < batches; j++) {
      let batchSum = 0;
      for (let t = 0; t < batchSize; t++) {
        batchSum += state;
        if (random.uniform() < a) state = 1 - state;
      }
      sum += batchSum;
      const batchMean = batchSum / batchSize;
      sumBatchMeansSquared += batchMean * batchMean;
    }
    const mean = sum / n;
    // En ambos casos se estima la varianza muestral con denominador m-1.
    const iidSE = Math.sqrt(mean * (1 - mean) / (n - 1));
    const batchVariance = Math.max(0, (sumBatchMeansSquared - batches * mean * mean) / (batches - 1));
    const batchSE = Math.sqrt(batchVariance / batches);
    const interval = (se: number): Interval => {
      const lo = mean - Z * se;
      const hi = mean + Z * se;
      return { mean, lo, hi, covered: lo <= TRUTH && TRUTH <= hi };
    };
    return { ingenuo: interval(iidSE), lotes: interval(batchSE) };
  });
}

/** Muestra cómo la dependencia cambia la cobertura del promedio temporal estimada con réplicas reales. */
export default function TimeAverageCI({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [nOption, setNOption] = useState<SampleSize>('2000');
  const [batchOption, setBatchOption] = useState<BatchSize>('100');
  const [switchPercent, setSwitchPercent] = useState(2);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const [method, setMethod] = useState<Method>('ingenuo');
  const n = Number(nOption);
  const batchSize = Number(batchOption);
  const a = switchPercent / 100;
  const rho = 1 - 2 * a;
  const results = useMemo(() => experiment(n, batchSize, a, seed), [n, batchSize, a, seed]);
  const count = (key: Method) => results.reduce((acc, replica) => acc + Number(replica[key].covered), 0);
  const displayed = results.slice(0, SHOWN).map((replica) => replica[method]);
  const xMin = Math.min(-0.03, ...displayed.map((r) => r.lo - 0.03));
  const xMax = Math.max(1.03, ...displayed.map((r) => r.hi + 0.03));

  return (
    <Widget locale={locale}
      layout="bottom"
      hint={tr("Compara los dos intervalos, cambia la persistencia y el tamaño de lote. Una nueva semilla genera otras 200 réplicas.")}
      onReset={() => { setNOption('2000'); setBatchOption('100'); setSwitchPercent(2); setSeed(INITIAL_SEED); setMethod('ingenuo'); }}
      controls={
        <>
          <Slider label={tr("Probabilidad de cambiar de estado")} value={switchPercent} min={1} max={25} step={1} onChange={setSwitchPercent} format={(v) => `${v} %`} />
          <Segmented label={tr("Observaciones por réplica")} value={nOption} onChange={setNOption} options={[
            { value: '1000', label: '1 000' }, { value: '2000', label: '2 000' }, { value: '4000', label: '4 000' },
          ]} />
          <Segmented label={tr("Observaciones por lote")} value={batchOption} onChange={setBatchOption} options={[
            { value: '25', label: '25' }, { value: '50', label: '50' }, { value: '100', label: '100' },
          ]} />
          <Segmented label={tr("Intervalos dibujados")} value={method} onChange={setMethod} options={[
            { value: 'ingenuo', label: tr("Ingenuo") }, { value: 'lotes', label: tr("Por lotes") },
          ]} />
          <Button onClick={() => setSeed((current) => current + 1)}>{""}{tr("Nueva semilla")}{""}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Cobertura ingenua")} value={`${count('ingenuo')} / ${REPLICATES} (${pct(count('ingenuo') / REPLICATES, 1)})`} />
          <Readout label={tr("Cobertura por lotes")} value={`${count('lotes')} / ${REPLICATES} (${pct(count('lotes') / REPLICATES, 1)})`} />
          <Readout label={tr("Lotes por réplica")} value={String(n / batchSize)} />
          <Readout label={tr("Semilla inicial")} value={String(seed)} />
          <Readout label={tr("Autocorrelación de retardo 1")} value={num(rho, 2)} />
        </>
      }
    >
      <Plot x={[xMin, xMax]} y={[0, SHOWN + 1]} equal={false} height={310} margin={{ left: 38, right: 15, top: 10, bottom: 25 }} grid={false} yLabel={tr("réplica")} ariaLabel={tr("Primeros veinte intervalos y valor estacionario verdadero")}>
        <Segment from={[TRUTH, 0.4]} to={[TRUTH, SHOWN + 0.6]} color="var(--ink-2)" width={2} dashed />
        {displayed.map((item, i) => (
          <g key={i}>
            <Segment from={[item.lo, SHOWN - i]} to={[item.hi, SHOWN - i]} color={item.covered ? 'var(--viz-1)' : 'var(--viz-8)'} width={3} />
            <PointMark at={[item.mean, SHOWN - i]} color={item.covered ? 'var(--viz-1)' : 'var(--viz-8)'} r={2.5} />
          </g>
        ))}
      </Plot>
      <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Intervalo para la media")}{""}</div>
      <Legend items={[
        { label: tr("Cubre la verdad"), color: 'var(--viz-1)', kind: 'line' },
        { label: tr("No cubre la verdad"), color: 'var(--viz-8)', kind: 'line' },
        { label: tr("Media verdadera = 0.5"), color: 'var(--ink-2)', kind: 'dash' },
      ]} />
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0.5rem 0' }}>
        {"\n        "}{tr("Se dibujan las primeras 20 de las 200 réplicas; la cobertura cuenta todas. Cada réplica comienza en la ley estacionaria uniforme de una cadena simétrica de dos estados. La función observada es el propio estado, por lo que su media verdadera es 0.5.")}{"\n      "}</p>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem 0.5rem 0' }}>
        {"\n        "}{tr("Ambos intervalos usan el cuantil normal 1.96. El ingenuo trata los valores como independientes; el otro estima el error con la varianza muestral de las medias de lotes consecutivos. Su cobertura es una frecuencia simulada, no una garantía: lotes cortos conservan dependencia y pocos lotes estiman mal la varianza.")}{"\n      "}</p>
    </Widget>
  );
}
