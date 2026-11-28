import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, LineChart, num, rng } from '@/widgets/kit';
import iris from './IRIS.json';
import twm from './TWM.json';
import random from './RANDOM.json';
import human from './HUMAN.json';

type Data = Record<string, number[]>;
type Metric = 'media' | 'mediana' | 'iqm';
const datasets = [iris, twm] as Data[];
const base = random as Data;
const reference = human as Data;
const tasks = Object.keys(iris).filter(k => datasets.every(d => d[k]?.length >= 5) && reference[k]?.[0] !== base[k]?.[0]);
const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;
const median = (x: number[]) => {
  const a = [...x].sort((u, v) => u - v); const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};
const stat = (matrix: number[][], metric: Metric) => {
  if (metric === 'mediana') return median(matrix.map(mean));
  const flat = matrix.flat().sort((a, b) => a - b);
  if (metric === 'media') return mean(flat);
  const cut = Math.floor(flat.length / 4);
  return mean(flat.slice(cut, flat.length - cut));
};
const quantile = (a: number[], p: number) => {
  const k = (a.length - 1) * p, lo = Math.floor(k), hi = Math.ceil(k);
  return a[lo] + (k - lo) * (a[hi] - a[lo]);
};
function summarize(matrix: number[][], metric: Metric) {
  const gen = rng(2026);
  const values = Array.from({ length: 500 }, () => stat(matrix.map(row => row.map(() => row[gen.int(0, row.length - 1)])), metric)).sort((a, b) => a - b);
  return { estimate: stat(matrix, metric), low: quantile(values, .025), high: quantile(values, .975) };
}

/** Perfiles y bootstrap estratificado de puntuaciones publicadas por ejecución. */
export default function RliableExplorer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [runs, setRuns] = useState(5);
  const [metric, setMetric] = useState<Metric>('iqm');
  const matrices = useMemo(() => datasets.map(d => tasks.map(k => d[k].slice(0, runs).map(x => (x - base[k][0]) / (reference[k][0] - base[k][0])))), [runs]);
  const summaries = useMemo(() => matrices.map(m => summarize(m, metric)), [matrices, metric]);
  const thresholds = Array.from({ length: 61 }, (_, i) => i / 20);
  const profiles = matrices.map((matrix, i) => {
    const values = matrix.flat();
    return { name: i === 0 ? 'IRIS' : 'TWM', color: i === 0 ? 'var(--viz-1)' : 'var(--viz-2)',
      points: thresholds.map((x): [number, number] => [x, values.filter(v => v > x).length / values.length]) };
  });
  const fmt = (s: typeof summaries[number]) => `${num(s.estimate, 3)} [${num(s.low, 3)}, ${num(s.high, 3)}]`;
  return (
    <Widget locale={locale} hint={english ? 'Reduce the runs and change the summary. Intervals use bootstrap by task; see where the profiles cross.' : 'Reduce las ejecuciones y cambia el resumen. Los intervalos son bootstrap por tarea; observa dónde se cruzan los perfiles.'}
      onReset={() => { setRuns(5); setMetric('iqm'); }}
      controls={<><Slider label={english ? 'Runs per task' : 'Ejecuciones por tarea'} value={runs} min={2} max={5} step={1} onChange={setRuns} />
        <Segmented label={english ? 'Summary' : 'Resumen'} value={metric} onChange={setMetric} options={[
          { value: 'media', label: english ? 'Mean' : 'Media' }, { value: 'mediana', label: english ? 'Median' : 'Mediana' }, { value: 'iqm', label: 'IQM' },
        ]} /></>}
      readouts={<><Readout label={english ? 'IRIS, estimate [95% CI]' : 'IRIS, estimación [IC 95 %]'} value={fmt(summaries[0])} />
        <Readout label={english ? 'TWM, estimate [95% CI]' : 'TWM, estimación [IC 95 %]'} value={fmt(summaries[1])} />
        <Readout label={english ? 'Tasks' : 'Tareas'} value={String(tasks.length)} /></>}>
      <LineChart series={profiles} x={{ label: english ? 'normalized threshold' : 'umbral normalizado', domain: [0, 3] }} y={{ label: english ? 'fraction above' : 'fracción superior', domain: [0, 1] }} height={260} />
    </Widget>
  );
}
