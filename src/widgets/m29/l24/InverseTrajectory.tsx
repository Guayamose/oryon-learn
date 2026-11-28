import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Segmented, Readout, LineChart, num } from '@/widgets/kit';
import data from './inverse_training.json';

/** Trayectorias de cuatro entrenamientos inversos documentados, no una garantía estadística. */
export default function InverseTrajectory({ locale = 'es' }: { locale?: Locale }) {
  const t = (es: string, en: string) => locale === 'en' ? en : es;
  const [count, setCount] = useState('3');
  const [noise, setNoise] = useState('0');
  const run = data.runs.find(r => r.sensors === Number(count) && r.noise === Number(noise))!;
  return <Widget locale={locale} layout="bottom" hint={t("Cambia sensores y ruido para comparar estas cuatro ejecuciones. La variación de una sola semilla no mide incertidumbre.", "Change sensors and noise to compare these four runs. Variation from one seed does not measure uncertainty.")}
    onReset={() => { setCount('3'); setNoise('0'); }}
    controls={<><Segmented label={t("Sensores", "Sensors")} value={count} onChange={setCount} options={[{ value: '3', label: '3' }, { value: '10', label: '10' }]} />
      <Segmented label={t("Desviación típica del ruido", "Noise standard deviation")} value={noise} onChange={setNoise} options={[{ value: '0', label: '0' }, { value: '0.03', label: '0.03' }]} /></>}
    readouts={<><Readout label={t("Viscosidad estimada al final", "Final estimated viscosity")} value={num(run.history[run.history.length - 1][1], 4)} /><Readout label={t("Viscosidad verdadera", "True viscosity")} value={num(data.nu_true, 2)} /></>}>
    <LineChart x={{ label: t("Paso", "Step") }} y={{ label: t("Viscosidad", "Viscosity") }} height={240} series={[
      { name: t("Estimación", "Estimate"), color: 'var(--viz-1)', points: run.history.map(p => [p[0], p[1]] as [number, number]) },
      { name: t("Valor verdadero", "True value"), color: 'var(--ink-2)', dashed: true, points: [[0, data.nu_true], [1000, data.nu_true]] },
    ]} />
  </Widget>;
}
