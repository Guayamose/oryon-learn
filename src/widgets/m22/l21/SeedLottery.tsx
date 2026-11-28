import { useState } from 'react';
import { Widget, Slider, Readout, LineChart, num } from '@/widgets/kit';

// Medias de 10 episodios de evaluación por checkpoint de la ejecución documentada en la lección.
const RUNS = [
  [114.1, 91.2, 68.8, 85.0], [37.0, 98.5, 63.2, 72.4],
  [42.4, 77.3, 61.6, 66.2], [45.1, 74.7, 80.3, 85.5],
  [36.1, 56.3, 52.8, 44.5], [53.2, 72.0, 242.5, 146.8],
  [62.0, 51.0, 127.0, 134.7], [62.0, 71.8, 78.8, 81.9],
  [68.0, 49.1, 60.3, 52.8], [129.0, 93.0, 84.6, 94.6],
];
const STEPS = [2560, 5120, 7680, 10240];

/** Dos grupos de cinco ejecuciones de la misma configuración, no dos algoritmos. */
export default function SeedLottery({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [offset, setOffset] = useState(0);
  const a = Array.from({ length: 5 }, (_, i) => (i + offset) % 10);
  const b = Array.from({ length: 5 }, (_, i) => (i + offset + 5) % 10);
  const mean = (group: number[], k: number) => group.reduce((sum, i) => sum + RUNS[i][k], 0) / group.length;
  const series = [
    { name: english ? 'Group A' : 'Grupo A', color: 'var(--viz-1)', points: STEPS.map((x, k): [number, number] => [x, mean(a, k)]) },
    { name: english ? 'Group B' : 'Grupo B', color: 'var(--viz-2)', points: STEPS.map((x, k): [number, number] => [x, mean(b, k)]) },
  ];
  return (
    <Widget locale={locale} hint={english ? 'Shift the split: all agents use the same PPO configuration.' : 'Desplaza el reparto: todos los agentes usan la misma configuración de PPO.'} onReset={() => setOffset(0)}
      controls={<Slider label={english ? 'Split offset' : 'Desplazamiento del reparto'} value={offset} min={0} max={9} step={1} onChange={setOffset} />}
      readouts={<><Readout label={english ? 'Seeds A' : 'Semillas A'} value={a.join(', ')} /><Readout label={english ? 'Seeds B' : 'Semillas B'} value={b.join(', ')} />
        <Readout label={english ? 'Final difference A − B' : 'Diferencia final A − B'} value={num(mean(a, 3) - mean(b, 3), 1)} /></>}>
      <LineChart series={series} x={{ label: english ? 'transitions' : 'transiciones', domain: [2560, 10240] }} y={{ label: english ? 'mean return' : 'retorno medio', domain: [0, 160] }} height={260} />
    </Widget>
  );
}
